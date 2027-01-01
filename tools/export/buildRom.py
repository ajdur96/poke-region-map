#!/usr/bin/env python3
"""Build harness (X1): pinned engine + package -> budget report -> ROM.

Usage:
    python tools/export/buildRom.py PACKAGE_DIR [--engine DIR] [--jobs N] [--no-build] [--report FILE]
                                    [--quick-start [--starter SPECIES_X]] [--surf-art FOLDER|none]

Steps:
  1. Engine. Uses --engine DIR (default ~/.cache/poke-region-map/pokeemerald-expansion). If the folder is
     missing it is cloned at the pinned tag (expansion/1.17.2, 79dd436, EN-01). The harness refuses any
     checkout at another commit, and only resets checkouts it cloned itself, so it never wipes your own
     working copy.
  2. Reset. Tracked files go back to the pinned commit and untracked files are removed (ignored build
     output stays, so rebuilds are incremental).
  3. Apply PACKAGE_DIR/forge_package.json:
       "townMap": folder of a Forge Town Map export (region_export.json + graphics/), applied with
                  tools/apply_to_pokeemerald.py
       "maps":    package maps (tools/export/mapFormat.py); each entry {"file": ..., "group": ...},
                  where "group" is needed only for a map the engine doesn't have yet; a new map also
                  gets an empty scripts.inc and its line in data/event_scripts.s (X4), and the name
                  banner then shows only when the name changes (OW_HIDE_REPEAT_MAP_POPUP)
       "healLocations": where Fly lands and a blackout ends, in place of the engine's entries of the same
                  name (tools/export/townRooms.py; fields as in tools/export/regionHealing.py)
       "encounters": a Forge wild-encounter export (tools/export/encounters.py): installs the tables,
                  switches on time-of-day encounters, and writes encounters_manifest.json next to
                  the report
       "enginePatches": names of engine patch sets under engine/ (engine/enginePatches.py), such as
                  "regionBlock" (X7: map layouts read from a data block written after the build by
                  tools/export/regionBlock.py). "surfMons" draws the Pokemon you surf on, with art
                  downloaded from Team Aqua's Asset Repo (engine/teamAqua.py; credits in NOTICE);
                  --surf-art (or $SURF_ART) is your own copy of that repo, or "none" to make every one from
                  the engine's follower sprites
  4. Budget check (tools/export/budget.py); new problems stop the run.
     --quick-start then patches the engine so New Game starts on Route 101 with one Pokemon (default
     Mudkip, Lv 10), for trying a build by hand (tools/export/quickStart.py). Not for release ROMs.
     A package's "quickStart": {"map": "MAP_...", "x": .., "y": ..} starts there instead (X4 regions).
  5. make -jN, unless --no-build. Needs arm-none-eabi-gcc on PATH or devkitARM ($DEVKITARM).
  6. Report: printed, and written as JSON to --report (default PACKAGE_DIR/build_report.json).

Exit code 0 when every step that ran passed.
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'engine'))
import budget  # noqa: E402
import encounters  # noqa: E402
import enginePatches  # noqa: E402
import mapFormat as mf  # noqa: E402
import quickStart  # noqa: E402
import townRooms  # noqa: E402
from exportMap import ENGINE_PIN, PACKAGE_FORMAT  # noqa: E402

DEFAULT_ENGINE = os.path.join(os.path.expanduser('~'), '.cache', 'poke-region-map', 'pokeemerald-expansion')
OWNED_MARK = 'poke-region-map-harness'  # file inside .git/ marking a checkout this harness cloned
ROM_NAME = 'pokeemerald.gba'
TESTED_GCC = 13  # Ubuntu 24.04's arm-none-eabi-gcc: CI's export runner and the owner's WSL build


class HarnessError(Exception):
    pass


def git(engine, *args, check=True):
    r = subprocess.run(['git', '-C', engine, *args], capture_output=True, text=True)
    if check and r.returncode:
        raise HarnessError(f'git {" ".join(args)} failed:\n{r.stderr.strip()}')
    return r.stdout.strip()


def prepareEngine(engine, log):
    gitDir = os.path.join(engine, '.git')
    if not os.path.exists(engine):
        log(f'cloning {ENGINE_PIN["repo"]} at {ENGINE_PIN["tag"]} into {engine}')
        os.makedirs(os.path.dirname(engine), exist_ok=True)
        r = subprocess.run(['git', 'clone', '--depth', '1', '--branch', ENGINE_PIN['tag'], ENGINE_PIN['repo'], engine])
        if r.returncode:
            raise HarnessError('clone failed')
        open(os.path.join(gitDir, OWNED_MARK), 'w').write('cloned by tools/export/buildRom.py\n')
    if not os.path.isdir(gitDir):
        raise HarnessError(f'{engine} is not a git checkout')
    head = git(engine, 'rev-parse', 'HEAD')
    if head != ENGINE_PIN['commit']:
        raise HarnessError(f'{engine} is at {head[:7]}, not the pinned {ENGINE_PIN["commit"][:7]} (EN-01)')
    if not os.path.exists(os.path.join(gitDir, OWNED_MARK)):
        raise HarnessError(f'{engine} was not cloned by this harness, so it will not reset it. '
                           f'Point --engine at an empty path to get a harness checkout.')
    git(engine, 'reset', '-q', '--hard', 'HEAD')
    git(engine, 'clean', '-q', '-fd')
    return head


def loadPackage(packageDir):
    path = os.path.join(packageDir, 'forge_package.json')
    if not os.path.exists(path):
        raise HarnessError(f'{path} not found')
    pkg = mf.readJson(path)
    if pkg.get('format') != PACKAGE_FORMAT:
        raise HarnessError(f'{path}: format is {pkg.get("format")!r}, expected {PACKAGE_FORMAT!r}')
    want = (pkg.get('engine') or {}).get('commit')
    if want and want != ENGINE_PIN['commit']:
        raise HarnessError(f'package is for engine {want[:7]}; this harness builds {ENGINE_PIN["commit"][:7]}')
    return pkg


def applyTownMap(engine, packageDir, rel, log):
    src = os.path.join(packageDir, rel)
    if not os.path.exists(os.path.join(src, 'region_export.json')):
        raise HarnessError(f'townMap: {src}/region_export.json not found')
    with tempfile.TemporaryDirectory() as tmp:  # the apply script reads files next to itself
        work = os.path.join(tmp, 'townMap')
        shutil.copytree(src, work)
        shutil.copy2(os.path.join(REPO, 'tools', 'apply_to_pokeemerald.py'), work)
        r = subprocess.run([sys.executable, os.path.join(work, 'apply_to_pokeemerald.py'), engine],
                           capture_output=True, text=True)
    log(r.stdout.strip())
    if r.returncode:
        raise HarnessError('townMap apply failed:\n' + (r.stderr or r.stdout).strip())
    for dirpath, _, files in os.walk(engine):  # backups are for hand use; the harness resets instead
        for f in files:
            if f.endswith('.forge-backup'):
                os.remove(os.path.join(dirpath, f))


def applyMaps(engine, packageDir, entries, log):
    layoutsPath = os.path.join(engine, 'data', 'layouts', 'layouts.json')
    groupsPath = os.path.join(engine, 'data', 'maps', 'map_groups.json')
    layouts, groups = mf.readJson(layoutsPath), mf.readJson(groupsPath)
    newMaps, scripts = [], {}
    for e in entries:
        pkgMap = mf.readJson(os.path.join(packageDir, e['file']))
        isNew = not os.path.exists(mf.mapJsonPath(engine, pkgMap['map']['name']))
        try:
            mf.writeEngineMap(engine, pkgMap, layouts, groups, e.get('group'))
        except mf.MapFormatError as err:
            raise HarnessError(f'{e["file"]}: {err}')
        if isNew:
            newMaps.append(pkgMap['map'])
            if 'scripts' in pkgMap:
                scripts[pkgMap['map']['name']] = pkgMap['scripts']
        log(f'map {pkgMap["map"]["name"]} written{" (new)" if isNew else ""}')
    mf.writeJson(layoutsPath, layouts)
    mf.writeJson(groupsPath, groups)
    if newMaps:
        try:
            mf.wireNewMaps(engine, newMaps, scripts)
            mf.hideRepeatPopup(engine)
        except mf.MapFormatError as err:
            raise HarnessError(str(err))
        log(f'{len(newMaps)} new maps wired into the build (scripts.inc, data/event_scripts.s); '
            f'the name banner shows only when the name changes')


def applyHeals(engine, entries, log):
    try:
        townRooms.writeHeals(engine, entries)
    except townRooms.TownRoomError as err:
        raise HarnessError(f'healLocations: {err}')
    log(f'{len(entries)} heal locations: where Fly lands and a blackout ends')


def applyEncounters(engine, packageDir, spec, log):
    """Install the tables, then build the manifest (EN-03) from the package's Forge log."""
    try:
        return encounters.manifest(packageDir, spec, encounters.install(engine, packageDir, spec, log))
    except (encounters.EncounterError, OSError, ValueError) as err:
        raise HarnessError(f'encounters: {err}')


def applyEnginePatches(engine, names, log):
    try:
        for name in names:
            enginePatches.apply(engine, name, log)
    except enginePatches.EnginePatchError as err:
        raise HarnessError(str(err))


def findCompiler():
    if shutil.which('arm-none-eabi-gcc'):
        return shutil.which('arm-none-eabi-gcc')
    dk = os.environ.get('DEVKITARM')
    if dk and os.path.exists(os.path.join(dk, 'bin', 'arm-none-eabi-gcc')):
        return os.path.join(dk, 'bin', 'arm-none-eabi-gcc')
    return None


def build(engine, jobs, log):
    cc = findCompiler()
    if not cc:
        raise HarnessError('arm-none-eabi-gcc not found. Install it (Ubuntu: gcc-arm-none-eabi; or devkitARM '
                           'with $DEVKITARM set) and see the engine\'s INSTALL.md.')
    if not shutil.which('pkg-config'):
        raise HarnessError('pkg-config not found; the engine\'s tools need it (Ubuntu: sudo apt install pkg-config).')
    version = subprocess.run([cc, '-dumpversion'], capture_output=True, text=True).stdout.strip()
    major = int(version.split('.')[0]) if version.split('.')[0].isdigit() else None
    if major is not None and major < TESTED_GCC:
        log(f'WARNING: arm-none-eabi-gcc {version} is older than the GCC {TESTED_GCC} this harness is tested with '
            f'(Ubuntu 24.04). Older compilers can fail on the engine\'s newer C.')
    log(f'make -j{jobs} (compiler {cc}, version {version or "unknown"})')
    t0 = time.time()
    r = subprocess.run(['make', f'-j{jobs}'], cwd=engine, capture_output=True, text=True)
    seconds = round(time.time() - t0)
    tail = '\n'.join((r.stdout + r.stderr).strip().splitlines()[-40:])
    rom = os.path.join(engine, ROM_NAME)
    if r.returncode or not os.path.exists(rom):
        hint = ''
        if 'a label can only be part of a statement' in r.stdout + r.stderr:
            hint = (f'\nHINT: this error means the compiler ({version}) is too old for the engine\'s C. '
                    f'Use GCC {TESTED_GCC} or newer, e.g. Ubuntu 24.04\'s gcc-arm-none-eabi.')
        raise HarnessError(f'make failed after {seconds}s:\n{tail}{hint}')
    data = open(rom, 'rb').read()
    return {'rom': rom, 'bytes': len(data), 'sha1': hashlib.sha1(data).hexdigest(), 'seconds': seconds}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('package')
    ap.add_argument('--engine', default=DEFAULT_ENGINE)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    ap.add_argument('--no-build', action='store_true', help='apply and check the budget, skip make')
    ap.add_argument('--report')
    ap.add_argument('--quick-start', action='store_true',
                    help='New Game starts on Route 101 with one Pokemon (for trying a build by hand)')
    ap.add_argument('--starter', default=quickStart.STARTER, help='quick start Pokemon (default %(default)s)')
    ap.add_argument('--surf-art', help='copy of Team Aqua\'s Asset Repo, or none (engine/surfMons); default $SURF_ART, else downloaded')
    a = ap.parse_args()
    if a.surf_art:
        os.environ['SURF_ART'] = a.surf_art if a.surf_art == 'none' else os.path.abspath(a.surf_art)
    packageDir, engine = os.path.abspath(a.package), os.path.abspath(a.engine)
    reportPath = a.report or os.path.join(packageDir, 'build_report.json')
    report = {'package': packageDir, 'engine': engine, 'steps': []}

    def log(msg):
        if msg:
            print(msg, flush=True)

    def step(name, fn):
        log(f'== {name}')
        try:
            out = fn()
            report['steps'].append({'step': name, 'ok': True})
            return out
        except HarnessError as e:
            report['steps'].append({'step': name, 'ok': False, 'error': str(e)})
            log(f'ERROR: {e}')
            raise

    try:
        report['engineCommit'] = step('engine', lambda: prepareEngine(engine, log))
        pkg = step('package', lambda: loadPackage(packageDir))
        if pkg.get('enginePatches'):
            step('enginePatches', lambda: applyEnginePatches(engine, pkg['enginePatches'], log))
        if pkg.get('townMap'):
            step('townMap', lambda: applyTownMap(engine, packageDir, pkg['townMap'], log))
        if pkg.get('maps'):
            step('maps', lambda: applyMaps(engine, packageDir, pkg['maps'], log))
        if pkg.get('healLocations'):
            step('healLocations', lambda: applyHeals(engine, pkg['healLocations'], log))
        if pkg.get('encounters'):
            report['encounters'] = step('encounters', lambda: applyEncounters(engine, packageDir, pkg['encounters'], log))
            manifestPath = os.path.join(os.path.dirname(os.path.abspath(reportPath)), 'encounters_manifest.json')
            mf.writeJson(manifestPath, report['encounters'])
            log(f'manifest: {manifestPath}')
        report['changedFiles'] = git(engine, 'status', '--porcelain').splitlines()
        log(f'{len(report["changedFiles"])} engine files changed by the package')

        def runBudget():
            results = budget.applyBaseline(budget.check(engine))
            report['budget'] = results
            log(budget.formatReport(results))
            if not all(r['ok'] for r in results):
                raise HarnessError('budget check found new problems')
        step('budget', runBudget)
        if a.quick_start:
            def runQuickStart():
                species = encounters.engineSpecies(engine)
                if a.starter not in species or species[a.starter] == 0:
                    raise HarnessError(f'--starter {a.starter} is not a species in this engine')
                start = pkg.get('quickStart') or {'map': quickStart.START_MAP, 'x': quickStart.START[0], 'y': quickStart.START[1]}
                try:
                    quickStart.apply(engine, starter=a.starter, start=start, log=log)
                except quickStart.QuickStartError as e:
                    raise HarnessError(str(e))
                report['quickStart'] = {'starter': a.starter, 'level': quickStart.STARTER_LEVEL, 'start': start}
            step('quickStart', runQuickStart)
        if not a.no_build:
            report['build'] = step('build', lambda: build(engine, a.jobs, log))
            b = report['build']
            log(f'ROM {b["rom"]} ({b["bytes"]:,} bytes, sha1 {b["sha1"]}) in {b["seconds"]}s')
        ok = True
    except HarnessError:
        ok = False
    report['ok'] = ok
    mf.writeJson(reportPath, report)
    log(f'report: {reportPath}')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
