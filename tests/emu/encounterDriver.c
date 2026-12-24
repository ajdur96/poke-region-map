/*
 * Headless mGBA driver for tests/emu/encounterTest.py: boots a ROM with the cartridge clock fixed at a
 * given hour (UTC; run with TZ=UTC), presses A until the player stands on Route 101 at the start tile,
 * walks west into the tall grass and paces back and forth until the test build has logged enough wild
 * encounters (or the step budget runs out).
 *
 * The test build (encounterTest.py's ENCOUNTER_PATCH) logs every land encounter the game rolls as
 * (species | timeOfDay << 16 | level << 24) in gEncounterTestLog and counts them in gEncounterTestCount, then skips
 * the battle, so pacing goes on.
 *
 * Usage: encounterDriver ROM OUT_JSON SAVEBLOCK1_PTR R101_GROUP R101_NUM START_X START_Y
 *                        LOG_ADDR COUNT_ADDR LOG_MAX HOUR WANT [PATH GRASS_WEST GRASS_EAST [FLAGS]]
 * PATH (U D L R, one letter a step) leads from the start tile to other grass, on any map, which is then paced from
 * x = GRASS_WEST to GRASS_EAST; encounters logged on the way are dropped. "arrived" is where the path ended.
 * FLAGS (OFFSET:MASK, comma separated) sets bits in SaveBlock1 there, such as badges; a negative MASK clears them.
 * Built against libmgba 0.10 (Ubuntu 24.04 libmgba-dev); uses only the mCore interface.
 */
#include <mgba/core/core.h>
#include <mgba/core/config.h>
#include <mgba/core/interface.h>
#include <mgba/core/log.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

enum { KEY_A = 0, KEY_B, KEY_SELECT, KEY_START, KEY_RIGHT, KEY_LEFT, KEY_UP, KEY_DOWN };

#define HOLD_MAX 40
#define SETTLE 8
#define BOOT_MAX 7200
#define STEP_BUDGET 3000
#define GRASS_WEST 2 /* Route 101 row 3: tall grass from x = 2 to x = 5 */
#define GRASS_EAST 5

struct State { int valid, x, y, group, num; };

static struct mCore* core;
static unsigned saveBlockPtr;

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

/* one step; returns 1 if the player moved */
static int step(int key) {
    struct State before = readState(), now = before;
    for (int h = 0; h < HOLD_MAX; h++) {
        frames(1, 1u << key);
        now = readState();
        if (now.x != before.x || now.y != before.y)
            break;
    }
    frames(SETTLE, 0);
    now = readState();
    return now.x != before.x || now.y != before.y;
}

int main(int argc, char** argv) {
    if (argc != 13 && argc != 16 && argc != 17) {
        fprintf(stderr, "usage: %s ROM OUT_JSON SAVEBLOCK1_PTR R101_GROUP R101_NUM START_X START_Y "
                        "LOG_ADDR COUNT_ADDR LOG_MAX HOUR WANT [PATH GRASS_WEST GRASS_EAST [FLAGS]]\n", argv[0]);
        return 2;
    }
    const char* rom = argv[1];
    const char* outPath = argv[2];
    saveBlockPtr = (unsigned) strtoul(argv[3], NULL, 0);
    int rGroup = atoi(argv[4]), rNum = atoi(argv[5]), startX = atoi(argv[6]), startY = atoi(argv[7]);
    unsigned logAddr = (unsigned) strtoul(argv[8], NULL, 0), countAddr = (unsigned) strtoul(argv[9], NULL, 0);
    int logMax = atoi(argv[10]), hour = atoi(argv[11]), want = atoi(argv[12]);
    const char* path = argc >= 16 ? argv[13] : NULL;
    int west = path ? atoi(argv[14]) : GRASS_WEST, east = path ? atoi(argv[15]) : GRASS_EAST;
    if (want > logMax)
        want = logMax;

    static struct mLogger logger = { .log = quietLog };
    mLogSetDefaultLogger(&logger);

    core = mCoreFind(rom);
    if (!core || !core->init(core)) {
        fprintf(stderr, "mGBA could not open %s\n", rom);
        return 1;
    }
    mCoreInitConfig(core, NULL);
    unsigned width, height;
    core->desiredVideoDimensions(core, &width, &height);
    color_t* video = calloc((size_t) width * height, BYTES_PER_PIXEL);
    core->setVideoBuffer(core, video, width);
    if (!mCoreLoadFile(core, rom)) {
        fprintf(stderr, "mGBA could not load %s\n", rom);
        return 1;
    }
    /* cartridge clock fixed at 2026-06-15 HOUR:30:00 (unix ms; the emulator converts with localtime) */
    core->rtc.override = RTC_FIXED;
    core->rtc.value = (1781481600LL + hour * 3600LL + 30 * 60LL) * 1000LL;
    core->reset(core);

    FILE* out = fopen(outPath, "w");
    if (!out) {
        fprintf(stderr, "cannot write %s\n", outPath);
        return 1;
    }

    int frame = 0, arrived = 0;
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
        fprintf(out, "{\"hour\": %d, \"ok\": false, \"error\": \"never reached Route 101 at the start tile\", \"encounters\": []}\n", hour);
        fclose(out);
        return 1;
    }
    frames(180, 0);

    int steps = 0, dir = KEY_LEFT;
    if (path) {
        for (const char* p = path; *p; p++) {
            int key = *p == 'U' ? KEY_UP : *p == 'D' ? KEY_DOWN : *p == 'L' ? KEY_LEFT : KEY_RIGHT;
            for (int tries = 0; tries < 3 && !step(key); tries++) {}
        }
        core->busWrite32(core, countAddr, 0);
        for (char* p = argc == 17 ? argv[16] : ""; *p; p += *p == ',') {
            unsigned at = core->busRead32(core, saveBlockPtr) + (unsigned) strtoul(p, &p, 0);
            int mask = (int) strtol(p + 1, &p, 0), old = core->busRead8(core, at);
            core->busWrite8(core, at, (uint8_t) (mask < 0 ? old & ~-mask : old | mask));
        }
    } else {
        while (readState().x > GRASS_EAST && steps < 20) {
            step(KEY_LEFT);
            steps++;
        }
    }
    struct State arrivedAt = readState();
    unsigned count = 0;
    while (steps < STEP_BUDGET) {
        count = core->busRead32(core, countAddr);
        if ((int) count >= want)
            break;
        int x = readState().x;
        if (x <= west)
            dir = KEY_RIGHT;
        else if (x >= east)
            dir = KEY_LEFT;
        if (!step(dir))
            dir = dir == KEY_LEFT ? KEY_RIGHT : KEY_LEFT;
        steps++;
    }
    count = core->busRead32(core, countAddr);
    if ((int) count > logMax)
        count = (unsigned) logMax;
    struct State end = readState();
    fprintf(out, "{\"hour\": %d, \"steps\": %d, \"arrived\": [%d, %d, %d, %d], \"end\": [%d, %d, %d, %d], \"encounters\": [", hour, steps,
            arrivedAt.group, arrivedAt.num, arrivedAt.x, arrivedAt.y,
            end.group, end.num, end.x, end.y);
    for (unsigned i = 0; i < count; i++) {
        unsigned v = core->busRead32(core, logAddr + 4 * i);
        fprintf(out, "%s{\"species\": %u, \"time\": %u, \"level\": %u}", i ? ", " : "", v & 0xFFFF, (v >> 16) & 0xFF, v >> 24);
    }
    fprintf(out, "], \"ok\": %s, \"error\": null}\n", (int) count >= want ? "true" : "false");
    fclose(out);
    printf("hour %02d: %u encounters in %d steps\n", hour, count, steps);
    core->deinit(core);
    return (int) count >= want ? 0 : 1;
}
