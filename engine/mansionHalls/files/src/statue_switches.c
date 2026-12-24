// Statues that open some barriers and shut others, as in FireRed's Pokemon Mansion. A tileset with such barriers holds every tile a switch
// changes in two runs of the same length and order: as it is before the switch is pressed, and as it is after. So a floor needs no script of its
// own that names its barriers: pressing a statue turns the one run into the other all over the map, and a floor is set right when it is loaded.
#include "global.h"
#include "event_data.h"
#include "field_camera.h"
#include "fieldmap.h"
#include "tilesets.h"
#include "constants/flags.h"
#include "constants/statue_switches.h"

extern const struct Tileset gTileset_MansionHalls;

struct SwitchTiles
{
    const struct Tileset *tileset;
    u16 first;
    u8 bars;            // tiles of a barrier. A run holds those of the barriers shut before the switch is pressed, those of the barriers shut after it, and the statue
    u32 alwaysSolid;    // the ones that stay solid when their barrier opens: a bit each
};

static const struct SwitchTiles sSwitchTiles[] =
{
    {&gTileset_MansionHalls, MANSION_SWITCH_FIRST, MANSION_SWITCH_BARS, (1 << 6) | (1 << 7)},      // a wall's end, between the poles
};

static bool32 IsSolid(const struct SwitchTiles *tiles, u32 pressed, u32 k)
{
    if (k == 2 * tiles->bars)
        return FALSE;
    return k / tiles->bars == pressed || (tiles->alwaysSolid >> (k % tiles->bars)) & 1;
}

void SetStatueSwitchTiles(void)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    u32 pressed = FlagGet(FLAG_STATUE_SWITCH) ? 1 : 0;
    u32 i;
    s32 x, y;

    for (i = 0; i < ARRAY_COUNT(sSwitchTiles); i++)
    {
        const struct SwitchTiles *tiles = &sSwitchTiles[i];
        u32 run = 2 * tiles->bars + 1;

        if (layout->secondaryTileset != tiles->tileset)
            continue;
        for (y = MAP_OFFSET; y < layout->height + MAP_OFFSET; y++)
        {
            for (x = MAP_OFFSET; x < layout->width + MAP_OFFSET; x++)
            {
                u32 n = MapGridGetMetatileIdAt(x, y) - tiles->first;

                if (n < 2 * run)
                    MapGridSetMetatileIdAt(x, y, (tiles->first + pressed * run + n % run) | (IsSolid(tiles, pressed, n % run) ? MAPGRID_IMPASSABLE : 0));
            }
        }
    }
}

void PressStatueSwitch(void)
{
    FlagToggle(FLAG_STATUE_SWITCH);
    SetStatueSwitchTiles();
    DrawWholeMapView();
}
