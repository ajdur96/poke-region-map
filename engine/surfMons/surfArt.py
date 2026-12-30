"""The drawn surf sprites: Team Aqua's Asset Repo, at one fixed commit, downloaded once and kept in ~/.cache/poke-region-map.

Its readme makes everything in it free to use and edit, with credit; NOTICE credits the artists. The art isn't kept in this repo.
Needs git. $SURF_ART (buildRom.py --surf-art) is a copy of that repo to use instead, or "none" for no drawn art.
"""
import os
import shutil
import subprocess
import tempfile

REPO = 'https://github.com/TeamAquasHideout/Team-Aquas-Asset-Repo'
COMMIT = '4c859ae0ce6acab0bcb213858c5d3414f2c10f89'
FOLDER = 'Overworld Trainer Sprites/SurfingPokemon'
CACHE = os.path.join(os.path.expanduser('~'), '.cache', 'poke-region-map')
# Its folders, one per artist. A Pokémon in two of them comes from the first, which names its artist.
ARTISTS = ['Avara', 'EduarPokeN', 'Hestia', 'Nolo33LP', 'Surskitty', 'ansh746', 'emme97', 'michelle soto', 'pokets', 'wally-217',
           'Various Artists (HGSS Edits)']

# Which frames of a sheet are south, north and west, two each, where that isn't 0 to 5: many are drawn with the lower
# frame of each pair first, Kyogre north before south. The overlay's frames follow in the same order.
LOW_FIRST = [1, 0, 3, 2, 5, 4]
ORDER = {name: LOW_FIRST for name in (
    'barboach', 'blastoise', 'carvanha', 'clamperl', 'corphish', 'crawdaunt', 'feebas', 'furret', 'gorebyss', 'huntail', 'latias',
    'latios', 'luvdisc', 'masquerain', 'pichu', 'pikachu', 'raichu', 'rayquaza', 'relicanth', 'sharpedo', 'squirtle', 'surskit',
    'vaporeon', 'wailord', 'wartortle', 'whiscash', 'zangoose')}
ORDER.update(aggron=[0, 1, 2, 3, 5, 4], kyogre=[3, 2, 1, 0, 5, 4], tentacruel=[1, 0, 3, 2, 4, 5])

# Shiny sheets not to use: drawn over another version of the normal one, so their palettes don't fit it, or, for the last
# two, in colours that aren't the Pokémon's shiny ones (cream and white, where they should be green and purple).
OTHER_SHINY = {'azumarill', 'starmie', 'staryu', 'swampert', 'marill', 'lanturn'}


class SurfArtError(Exception):
    pass


def download(cache=CACHE):
    """The folder of the sprites' copy; downloads it when it isn't there yet."""
    kept = os.path.join(cache, f'surf-art-{COMMIT[:12]}')
    if os.path.isdir(kept):
        return kept
    os.makedirs(cache, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='surf-art-', dir=cache)
    try:
        for args in (['init', '-q'], ['remote', 'add', 'origin', REPO],
                     ['fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', COMMIT],
                     ['sparse-checkout', 'set', '--no-cone', f'/{FOLDER}/'], ['checkout', '-q', 'FETCH_HEAD']):
            r = subprocess.run(['git', '-C', tmp] + args, capture_output=True, text=True, encoding='utf-8')
            if r.returncode:
                raise SurfArtError(f'the surf sprites could not be downloaded from {REPO} (git {args[0]}: {r.stderr.strip()}). '
                                   '--surf-art none builds without them, --surf-art FOLDER uses your own copy of that repo')
        shutil.rmtree(os.path.join(tmp, '.git'), ignore_errors=True)
        os.rename(tmp, kept)
    except FileNotFoundError:
        raise SurfArtError('downloading the surf sprites needs git')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return kept


def find(choice=None):
    """What to build from: None for "none", the named copy, or the download."""
    return None if choice == 'none' else choice or download()


def sheets(copy):
    """name -> (normal sheet, shiny sheet or None), for every Pokémon in a copy of the repo."""
    top = os.path.join(copy, *FOLDER.split('/'))
    if not os.path.isdir(top):
        raise SurfArtError(f'surf art {copy}: no {FOLDER} in it; it should be a copy of {REPO}')
    found = {}
    for artist in ARTISTS:
        folder = os.path.join(top, artist)
        for file in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
            name, ext = os.path.splitext(file)
            if ext == '.png' and not name.endswith('Shiny') and name.lower() not in found:
                shiny = os.path.join(folder, f'{name}Shiny.png')
                found[name.lower()] = (os.path.join(folder, file), shiny if os.path.exists(shiny) else None)
    if not found:
        raise SurfArtError(f'surf art {copy}: no sprites in {FOLDER}')
    return found
