/*
 * Headless mGBA driver for tests/emu/townMapTest.py: boots a quick-start ROM, opens the region map from the
 * PokeNav (Start menu > PokeNav > map) and moves its cursor to given squares.
 *
 * Usage: townMapDriver ROM OUT_DIR SAVEBLOCK1_PTR R101_GROUP R101_NUM START_X START_Y REGION_MAP_PTR MENU_DOWNS [@ADDR=ID] [+OFFSET=BITS ...] [X,Y ...] [zoom]
 *        townMapDriver ... MENU_DOWNS dex=ROW
 * @ADDR=ID writes the byte ID to ADDR once the player stands on Route 101, before any menu opens: the test puts the
 * player "in" another map section by changing gMapHeader's.
 * REGION_MAP_PTR is the address of region_map.c's sRegionMap; MENU_DOWNS is PokeNav's row in the Start menu;
 * X,Y are region map cursor squares (the grid starts at 1,2: MAPCURSOR_X_MIN / Y_MIN).
 * Writes OUT_DIR/startMenu.ppm, map.ppm (as opened), cursor<N>.ppm per square and townMapDriver.json. Exit 0 when
 * the map opened and the cursor reached every square; the Python side judges the picture and the names.
 *
 * +OFFSET=BITS sets those bits of the byte OFFSET into SaveBlock1 at the same moment: flags, such as a town visited.
 * zoom as the last argument, after the squares, zooms in on the last one and writes zoom.ppm.
 * dex=ROW as the only extra argument opens a Pokemon's area page in the Pokedex instead (MENU_DOWNS is then the
 * Pokedex's row): down ROW rows in its list, the Pokemon's page, AREA. Writes dex.ppm.
 *
 * struct RegionMap (include/region_map.h): mapSecId u16 +0, mapSecType u8 +2, mapSecName u8[20] +4,
 * cursorPosX / Y u16 +0x54 / +0x56, zoomed u8 +0x78.
 * Built against libmgba 0.10 (Ubuntu 24.04 libmgba-dev); uses only the mCore interface.
 */
#include <mgba/core/core.h>
#include <mgba/core/config.h>
#include <mgba/core/log.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { KEY_A = 0, KEY_B, KEY_SELECT, KEY_START, KEY_RIGHT, KEY_LEFT, KEY_UP, KEY_DOWN };
#define BOOT_MAX 7200
#define OPEN_MAX 1200
#define MOVE_MAX 60

static struct mCore* core;
static color_t* video;
static unsigned width, height;
static unsigned saveBlockPtr, regionMapPtr;
static const char* outDir;

static void quietLog(struct mLogger* logger, int category, enum mLogLevel level, const char* format, va_list args) {
    (void) logger; (void) category; (void) level; (void) format; (void) args;
}

static void frames(int n, unsigned keys) {
    core->setKeys(core, keys);
    for (int i = 0; i < n; i++)
        core->runFrame(core);
}

static void tap(int key, int settle) {
    frames(4, 1u << key);
    frames(settle, 0);
}

static void savePpm(const char* name) {
    char path[4096];
    snprintf(path, sizeof(path), "%s/%s", outDir, name);
    FILE* f = fopen(path, "wb");
    if (!f)
        return;
    fprintf(f, "P6\n%u %u\n255\n", width, height);
    for (unsigned i = 0; i < width * height; i++) {
        uint32_t c = (uint32_t) video[i]; /* 32-bit color: R in the low byte */
        unsigned char rgb[3] = { c & 0xFF, (c >> 8) & 0xFF, (c >> 16) & 0xFF };
        fwrite(rgb, 1, 3, f);
    }
    fclose(f);
}

static int inRam(unsigned p) {
    return p >= 0x02000000 && p < 0x04000000;
}

static int onStart(int group, int num, int x, int y) {
    unsigned p = core->busRead32(core, saveBlockPtr);
    return inRam(p) && (int16_t) core->busRead16(core, p) == x && (int16_t) core->busRead16(core, p + 2) == y
        && (int8_t) core->busRead8(core, p + 4) == group && (int8_t) core->busRead8(core, p + 5) == num;
}

static void writeState(FILE* json, const char* shot) {
    unsigned p = core->busRead32(core, regionMapPtr);
    fprintf(json, "{\"shot\": \"%s\", \"mapSecId\": %u, \"mapSecType\": %u, \"x\": %u, \"y\": %u, \"zoomed\": %u, \"name\": [",
            shot, core->busRead16(core, p), core->busRead8(core, p + 2), core->busRead16(core, p + 0x54),
            core->busRead16(core, p + 0x56), core->busRead8(core, p + 0x78));
    for (int i = 0; i < 20; i++)
        fprintf(json, "%s%u", i ? ", " : "", core->busRead8(core, p + 4 + i));
    fprintf(json, "]}");
}

static int moveCursor(int x, int y) {
    unsigned p = core->busRead32(core, regionMapPtr);
    for (int i = 0; i < MOVE_MAX; i++) {
        int cx = core->busRead16(core, p + 0x54), cy = core->busRead16(core, p + 0x56);
        if (cx == x && cy == y)
            return 1;
        tap(cx < x ? KEY_RIGHT : cx > x ? KEY_LEFT : cy < y ? KEY_DOWN : KEY_UP, 16);
    }
    return 0;
}

int main(int argc, char** argv) {
    if (argc < 10) {
        fprintf(stderr, "usage: %s ROM OUT_DIR SAVEBLOCK1_PTR R101_GROUP R101_NUM START_X START_Y REGION_MAP_PTR MENU_DOWNS [@ADDR=ID] [X,Y ...]\n", argv[0]);
        return 2;
    }
    const char* rom = argv[1];
    outDir = argv[2];
    saveBlockPtr = (unsigned) strtoul(argv[3], NULL, 0);
    int group = atoi(argv[4]), num = atoi(argv[5]), startX = atoi(argv[6]), startY = atoi(argv[7]);
    regionMapPtr = (unsigned) strtoul(argv[8], NULL, 0);
    int menuDowns = atoi(argv[9]), firstSquare = 10;
    int zoom = strcmp(argv[argc - 1], "zoom") == 0;
    argc -= zoom;
    unsigned pokeAddr = 0, pokeValue = 0;
    if (argc > 10 && sscanf(argv[10], "@%x=%u", &pokeAddr, &pokeValue) == 2)
        firstSquare = 11;
    int firstBits = firstSquare;
    unsigned offset, bits;
    while (firstSquare < argc && sscanf(argv[firstSquare], "+%x=%u", &offset, &bits) == 2)
        firstSquare++;

    static struct mLogger logger = { .log = quietLog };
    mLogSetDefaultLogger(&logger);
    core = mCoreFind(rom);
    if (!core || !core->init(core)) {
        fprintf(stderr, "mGBA could not open %s\n", rom);
        return 1;
    }
    mCoreInitConfig(core, NULL);
    core->desiredVideoDimensions(core, &width, &height);
    video = calloc((size_t) width * height, BYTES_PER_PIXEL);
    core->setVideoBuffer(core, video, width);
    if (!mCoreLoadFile(core, rom)) {
        fprintf(stderr, "mGBA could not load %s\n", rom);
        return 1;
    }
    core->reset(core);

    char path[4096];
    snprintf(path, sizeof(path), "%s/townMapDriver.json", outDir);
    FILE* json = fopen(path, "w");
    if (!json) {
        fprintf(stderr, "cannot write %s\n", path);
        return 1;
    }
    const char* error = NULL;

    /* boot: tap A every 20 frames until standing on Route 101 at the start tile */
    int frame = 0;
    while (!onStart(group, num, startX, startY) && frame < BOOT_MAX) {
        frames(2, 1u << KEY_A);
        frames(18, 0);
        frame += 20;
    }
    fprintf(json, "{\"states\": [");
    if (frame >= BOOT_MAX) {
        error = "never reached Route 101 at the start tile";
    } else {
        frames(180, 0); /* fade-in and map load */
        if (pokeAddr)
            core->busWrite8(core, pokeAddr, (uint8_t) pokeValue);
        for (int i = firstBits; i < firstSquare; i++) {
            sscanf(argv[i], "+%x=%u", &offset, &bits);
            unsigned at = core->busRead32(core, saveBlockPtr) + offset;
            core->busWrite8(core, at, core->busRead8(core, at) | (uint8_t) bits);
        }
        tap(KEY_START, 40);
        for (int i = 0; i < menuDowns; i++)
            tap(KEY_DOWN, 12);
        savePpm("startMenu.ppm");
    }
    int dexRow;
    if (!error && argc > 10 && sscanf(argv[10], "dex=%d", &dexRow) == 1) {
        tap(KEY_A, 240); /* the list */
        for (int i = 0; i < dexRow; i++)
            tap(KEY_DOWN, 40);
        tap(KEY_A, 300); /* the Pokemon's page */
        savePpm("dexPage.ppm");
        tap(KEY_A, 300);
        savePpm("dex.ppm");
    } else if (!error) {
        tap(KEY_A, 240); /* fade out, PokeNav opens on its main menu with the map entry selected */
        tap(KEY_A, 0);
        for (frame = 0; !inRam(core->busRead32(core, regionMapPtr)) && frame < OPEN_MAX; frame++)
            frames(1, 0);
        if (frame >= OPEN_MAX) {
            error = "the region map never opened";
            savePpm("map.ppm");
        } else {
            frames(240, 0); /* graphics load, header slides in, fade from black */
            savePpm("map.ppm");
            writeState(json, "map.ppm");
            for (int i = firstSquare; i < argc && !error; i++) {
                int x, y;
                char shot[32];
                if (sscanf(argv[i], "%d,%d", &x, &y) != 2 || !moveCursor(x, y)) {
                    error = "the cursor did not reach a square";
                    break;
                }
                frames(40, 0); /* name window redraw */
                snprintf(shot, sizeof(shot), "cursor%d.ppm", i - firstSquare + 1);
                savePpm(shot);
                fprintf(json, ", ");
                writeState(json, shot);
            }
            if (zoom && !error) {
                tap(KEY_A, 120);
                savePpm("zoom.ppm");
            }
        }
    }
    if (error)
        fprintf(json, "], \"ok\": false, \"error\": \"%s\"}\n", error);
    else
        fprintf(json, "], \"ok\": true, \"error\": null}\n");
    fclose(json);
    if (error)
        printf("%s\n", error);
    core->deinit(core);
    return error ? 1 : 0;
}
