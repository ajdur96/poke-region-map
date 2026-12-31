"""The drawn surf sprites, from Team Aqua's Asset Repo (engine/teamAqua.py). NOTICE credits the artists.

$SURF_ART (buildRom.py --surf-art) is a copy of that repo to use instead of the download, or "none" for no drawn art.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import teamAqua  # noqa: E402

FOLDER = 'Overworld Trainer Sprites/SurfingPokemon'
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


def find(choice=None):
    """What to build from: None for "none", the named copy, or the download."""
    if choice:
        return None if choice == 'none' else choice
    try:
        return teamAqua.fetch([FOLDER + '/'])
    except teamAqua.DownloadError as err:
        raise SurfArtError(f'{err}. --surf-art none builds without the drawn surf sprites, --surf-art FOLDER uses your own copy of that repo')


def sheets(copy):
    """name -> (normal sheet, shiny sheet or None), for every Pokémon in a copy of the repo."""
    top = os.path.join(copy, *FOLDER.split('/'))
    if not os.path.isdir(top):
        raise SurfArtError(f'surf art {copy}: no {FOLDER} in it; it should be a copy of {teamAqua.REPO}')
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
