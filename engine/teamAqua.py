"""Art from Team Aqua's Asset Repo, at one fixed commit: fetch(paths) downloads what a patch set needs and returns its folder.

The repo's readme makes everything in it free to use and edit, with credit. It has no licence file, so its art isn't kept in
this repo: list the artists in NOTICE for whatever you fetch. Downloads stay in ~/.cache/poke-region-map. Needs git.
"""
import hashlib
import os
import shutil
import subprocess
import tempfile

REPO = 'https://github.com/TeamAquasHideout/Team-Aquas-Asset-Repo'
COMMIT = '4c859ae0ce6acab0bcb213858c5d3414f2c10f89'
CACHE = os.path.join(os.path.expanduser('~'), '.cache', 'poke-region-map')


class DownloadError(Exception):
    pass


def fetch(paths, cache=CACHE):
    """A folder with these files and folders of the repo in it, each at its own path. Folders end in "/"."""
    paths = sorted(set(paths))
    key = hashlib.sha1('\n'.join([COMMIT] + paths).encode('utf-8')).hexdigest()[:12]
    kept = os.path.join(cache, f'team-aqua-{key}')
    if os.path.isdir(kept):
        return kept
    os.makedirs(cache, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='team-aqua-', dir=cache)
    try:
        for args in (['init', '-q'], ['remote', 'add', 'origin', REPO],
                     ['fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', COMMIT],
                     ['sparse-checkout', 'set', '--no-cone'] + ['/' + p for p in paths], ['checkout', '-q', 'FETCH_HEAD']):
            r = subprocess.run(['git', '-C', tmp] + args, capture_output=True, text=True, encoding='utf-8')
            if r.returncode:
                raise DownloadError(f'could not download from {REPO} (git {args[0]}: {r.stderr.strip()})')
        missing = [p for p in paths if not os.path.exists(os.path.join(tmp, *p.rstrip('/').split('/')))]
        if missing:
            raise DownloadError(f'{REPO} at {COMMIT[:12]} has no {", ".join(missing)}')
        shutil.rmtree(os.path.join(tmp, '.git'), ignore_errors=True)
        os.rename(tmp, kept)
    except FileNotFoundError:
        raise DownloadError(f'downloading from {REPO} needs git')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return kept
