/*
 * Headless mGBA driver for tests/emu/walkTest.py: boots a ROM with libmgba (no window, no sound),
 * presses A until the player stands on Route 101 at the start tile, then walks a fixed route and
 * checks the player's map and position after every step.
 *
 * Usage: walkDriver ROM OUT_DIR SAVEBLOCK1_PTR R101_GROUP R101_NUM OLDALE_GROUP OLDALE_NUM START_X START_Y [STEPS_FILE]
 * STEPS_FILE (optional) replaces the built-in steps: one step per line, "name|KEY|x|y|toOldale" with KEY one of
 * UP, DOWN, LEFT, RIGHT (tests/emu/regionBlockTest.py uses it for an edited Route 101).
 * Writes OUT_DIR/walkResult.json and OUT_DIR/start.ppm, OUT_DIR/end.ppm. Exit 0 when every step matches.
 *
 * gSaveBlock1Ptr->pos (s16 x, y) is at +0 and location.mapGroup / mapNum (s8) at +4 / +5 (include/global.h).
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

struct Step { const char* name; int key; int x, y; int toOldale; };

/* x, y are Route 101 coordinates; toOldale steps check only the map */
static const struct Step DEFAULT_STEPS[] = {
    {"path east 1", KEY_RIGHT, 9, 3, 0},
    {"path east 2", KEY_RIGHT, 10, 3, 0},
    {"path east 3", KEY_RIGHT, 11, 3, 0},
    {"path north 1", KEY_UP, 11, 2, 0},
    {"path north 2", KEY_UP, 11, 1, 0},
    {"fence blocks east", KEY_RIGHT, 11, 1, 0},
    {"path north 3", KEY_UP, 11, 0, 0},
    {"connection into Oldale", KEY_UP, 0, 0, 1},
    {"connection back to 101", KEY_DOWN, 11, 0, 0},
    {"south 1", KEY_DOWN, 11, 1, 0},
    {"south 2", KEY_DOWN, 11, 2, 0},
    {"south 3", KEY_DOWN, 11, 3, 0},
    {"south 4", KEY_DOWN, 11, 4, 0},
    {"south 5", KEY_DOWN, 11, 5, 0},
    {"west 1", KEY_LEFT, 10, 5, 0},
    {"west 2", KEY_LEFT, 9, 5, 0},
    {"west 3", KEY_LEFT, 8, 5, 0},
    {"ledge hop down", KEY_DOWN, 8, 7, 0},
    {"ledge blocks climbing up", KEY_UP, 8, 7, 0},
};
#define MAX_STEPS 64
static struct Step fileSteps[MAX_STEPS];
static char fileNames[MAX_STEPS][64];
static const struct Step* STEPS = DEFAULT_STEPS;
static size_t NUM_STEPS = sizeof(DEFAULT_STEPS) / sizeof(DEFAULT_STEPS[0]);
#define HOLD_MAX 40
#define SETTLE 48
#define BOOT_MAX 7200

struct State { int valid, x, y, group, num; };

static struct mCore* core;
static color_t* video;
static unsigned width, height;
static unsigned saveBlockPtr;

static int loadSteps(const char* path) {
    static const char* keys[] = {"A", "B", "SELECT", "START", "RIGHT", "LEFT", "UP", "DOWN"};
    FILE* f = fopen(path, "r");
    char line[256], key[16];
    size_t n = 0;
    if (!f)
        return 0;
    while (n < MAX_STEPS && fgets(line, sizeof(line), f)) {
        struct Step* st = &fileSteps[n];
        if (sscanf(line, "%63[^|]|%15[^|]|%d|%d|%d", fileNames[n], key, &st->x, &st->y, &st->toOldale) != 5)
            continue;
        st->key = -1;
        for (int k = 0; k < 8; k++)
            if (!strcmp(key, keys[k]))
                st->key = k;
        if (st->key < 0) {
            fclose(f);
            return 0;
        }
        st->name = fileNames[n++];
    }
    fclose(f);
    if (!n)
        return 0;
    STEPS = fileSteps;
    NUM_STEPS = n;
    return 1;
}

static void quietLog(struct mLogger* logger, int category, enum mLogLevel level, const char* format, va_list args) {
    (void) logger; (void) category; (void) level; (void) format; (void) args;
}

static struct State readState(void) {
    struct State s = {0};
    unsigned p = core->busRead32(core, saveBlockPtr);
    if (p < 0x02000000 || p >= 0x04000000)
        return s;
    s.valid = 1;
    s.x = (int16_t) core->busRead16(core, p);
    s.y = (int16_t) core->busRead16(core, p + 2);
    s.group = (int8_t) core->busRead8(core, p + 4);
    s.num = (int8_t) core->busRead8(core, p + 5);
    return s;
}

static void frames(int n, unsigned keys) {
    core->setKeys(core, keys);
    for (int i = 0; i < n; i++)
        core->runFrame(core);
}

static void savePpm(const char* dir, const char* name) {
    char path[4096];
    snprintf(path, sizeof(path), "%s/%s", dir, name);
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

static void fmtState(char* buf, size_t n, struct State s) {
    if (!s.valid)
        snprintf(buf, n, "no save block");
    else
        snprintf(buf, n, "map %d.%d (%d, %d)", s.group, s.num, s.x, s.y);
}

int main(int argc, char** argv) {
    if (argc != 10 && argc != 11) {
        fprintf(stderr, "usage: %s ROM OUT_DIR SAVEBLOCK1_PTR R101_GROUP R101_NUM OLDALE_GROUP OLDALE_NUM START_X START_Y [STEPS_FILE]\n", argv[0]);
        return 2;
    }
    if (argc == 11 && !loadSteps(argv[10])) {
        fprintf(stderr, "cannot read steps from %s\n", argv[10]);
        return 2;
    }
    const char* rom = argv[1];
    const char* out = argv[2];
    saveBlockPtr = (unsigned) strtoul(argv[3], NULL, 0);
    int rGroup = atoi(argv[4]), rNum = atoi(argv[5]), oGroup = atoi(argv[6]), oNum = atoi(argv[7]);
    int startX = atoi(argv[8]), startY = atoi(argv[9]);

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

    char jsonPath[4096];
    snprintf(jsonPath, sizeof(jsonPath), "%s/walkResult.json", out);
    FILE* json = fopen(jsonPath, "w");
    if (!json) {
        fprintf(stderr, "cannot write %s\n", jsonPath);
        return 1;
    }

    /* boot: tap A every 20 frames until standing on Route 101 at the start tile */
    int frame = 0, arrived = 0;
    char got[128];
    while (frame < BOOT_MAX) {
        struct State s = readState();
        if (s.valid && s.group == rGroup && s.num == rNum && s.x == startX && s.y == startY) {
            arrived = 1;
            break;
        }
        frames(2, 1 << KEY_A);
        frames(18, 0);
        frame += 20;
    }
    if (!arrived) {
        fmtState(got, sizeof(got), readState());
        fprintf(json, "{\"ok\": false, \"error\": \"never reached Route 101 at the start tile after %d frames; last %s\", \"steps\": []}\n", frame, got);
        fclose(json);
        savePpm(out, "end.ppm");
        printf("boot failed: %s\n", got);
        return 1;
    }
    frames(180, 0); /* fade-in and map load */
    savePpm(out, "start.ppm");
    printf("on Route 101 after %d frames\n", frame);

    int allOk = 1;
    fprintf(json, "{\"steps\": [");
    for (size_t i = 0; i < NUM_STEPS; i++) {
        const struct Step* st = &STEPS[i];
        struct State before = readState(), now = before;
        for (int h = 0; h < HOLD_MAX; h++) {
            frames(1, 1u << st->key);
            now = readState();
            if (now.x != before.x || now.y != before.y || now.group != before.group || now.num != before.num)
                break;
        }
        frames(SETTLE, 0);
        now = readState();
        int wantGroup = st->toOldale ? oGroup : rGroup, wantNum = st->toOldale ? oNum : rNum;
        int ok = now.valid && now.group == wantGroup && now.num == wantNum
                 && (st->toOldale || (now.x == st->x && now.y == st->y));
        char expected[64];
        if (st->toOldale)
            snprintf(expected, sizeof(expected), "map %d.%d", wantGroup, wantNum);
        else
            snprintf(expected, sizeof(expected), "map %d.%d (%d, %d)", wantGroup, wantNum, st->x, st->y);
        fmtState(got, sizeof(got), now);
        fprintf(json, "%s{\"name\": \"%s\", \"ok\": %s, \"expected\": \"%s\", \"got\": \"%s\"}",
                i ? ", " : "", st->name, ok ? "true" : "false", expected, got);
        printf("%s %s: %s\n", ok ? "PASS" : "FAIL", st->name, got);
        if (!ok) {
            allOk = 0;
            break;
        }
    }
    fprintf(json, "], \"ok\": %s, \"error\": null}\n", allOk ? "true" : "false");
    fclose(json);
    savePpm(out, "end.ppm");
    core->deinit(core);
    return allOk ? 0 : 1;
}
