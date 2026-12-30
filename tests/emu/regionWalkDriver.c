/*
 * Headless mGBA driver for tests/emu/regionWalkTest.py (X4): boots a quick-start ROM with libmgba (no window,
 * no sound), presses A until the player stands at the start tile, then walks the steps in STEPS_FILE and checks
 * the player's map and position after every step. A step that changes map (a seam crossed) also saves a screen
 * grab, seam_<n>.ppm, a few frames after the crossing, so the seam can be checked by eye.
 *
 * A step whose NAME starts with "shot" saves NAME.ppm once the player has settled (regionViewTest.py).
 *
 * A step whose NAME starts with "slide" ends where slick ice lets the player go.
 * A step whose NAME starts with "push" or "smash" goes where a boulder or a breakable rock stands, or (smash) an item ball lies.
 *
 * A step whose NAME starts with "climb" goes up or down a wall by Rock Climb, over all its holds at once.
 *
 * A step whose NAME starts with "press" stays where it is: it turns to a statue and works the switch in it (engine/statueSwitches).
 *
 * A step whose NAME starts with "bike" presses Select: gets on the bike or off it, or is told that it can't be put away here.
 * A step whose NAME starts with "turned" goes where a trigger speaks and sends the player back, so it ends where it began.
 *
 * A step whose NAME starts with "warp" ends on another map, through a door or by a ladder: it waits for the fades.
 *
 * A step whose NAME starts with "dive" or "rise" goes under water or comes up from there, on the spot: A asks (B under water), A says yes.
 *
 * The squares share one name, so a crossing that opens the map name banner fails too: the banner's task
 * (Task_MapNamePopUpWindow, include/task.h: 16 tasks of 40 bytes, func at +0, isActive at +4) must not be running.
 *
 * Usage: regionWalkDriver ROM OUT_DIR SAVEBLOCK1_PTR START_GROUP START_NUM START_X START_Y STEPS_FILE GTASKS BANNER_TASK
 * STEPS_FILE: one step per line, "NAME KEY GROUP NUM X Y" (KEY: U D L R; NAME without spaces).
 * Writes OUT_DIR/walkResult.json, start.ppm, end.ppm, seam_<n>.ppm. Exit 0 when every step matches.
 *
 * gSaveBlock1Ptr->pos (s16 x, y) is at +0 and location.mapGroup / mapNum (s8) at +4 / +5 (include/global.h).
 * Built against libmgba 0.10 (Ubuntu 24.04 libmgba-dev); uses only the mCore interface. Shares its frame and
 * state helpers with walkDriver.c (copied, so each driver stays one file).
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

struct Step { char name[64]; int key; int surf; int group, num, x, y; };
#define MAX_STEPS 80000
static struct Step STEPS[MAX_STEPS];
static size_t NUM_STEPS;

#define HOLD_MAX 40
#define PUSH_MAX 160         /* a boulder rolls on first, then the player steps after it */
#define SETTLE 48
#define SURF_MAX 3600
#define TALK 400             /* a field move's questions and pictures, before the direction is tried again */
#define WARP_MAX 600
#define READ 150             /* a line of text, before A goes on */
#define DIVE_FADE 240
#define BOOT_MAX 7200

struct State { int valid, x, y, group, num; };

static struct mCore* core;
static color_t* video;
static unsigned width, height;
static unsigned saveBlockPtr, tasksPtr, bannerFunc;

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

static int bannerOpen(void) {
    for (unsigned t = 0; t < 16; t++) {
        unsigned p = tasksPtr + t * 40;
        if (core->busRead8(core, p + 4) && (core->busRead32(core, p) & ~1u) == (bannerFunc & ~1u))
            return 1;
    }
    return 0;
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
    if (argc != 11) {
        fprintf(stderr, "usage: %s ROM OUT_DIR SAVEBLOCK1_PTR START_GROUP START_NUM START_X START_Y STEPS_FILE GTASKS BANNER_TASK\n", argv[0]);
        return 2;
    }
    const char* rom = argv[1];
    const char* out = argv[2];
    saveBlockPtr = (unsigned) strtoul(argv[3], NULL, 0);
    tasksPtr = (unsigned) strtoul(argv[9], NULL, 0);
    bannerFunc = (unsigned) strtoul(argv[10], NULL, 0);
    int sGroup = atoi(argv[4]), sNum = atoi(argv[5]), startX = atoi(argv[6]), startY = atoi(argv[7]);
    FILE* sf = fopen(argv[8], "r");
    if (!sf) {
        fprintf(stderr, "cannot read %s\n", argv[8]);
        return 2;
    }
    char k;
    struct Step st;
    while (NUM_STEPS < MAX_STEPS && fscanf(sf, "%63s %c %d %d %d %d", st.name, &k, &st.group, &st.num, &st.x, &st.y) == 6) {
        st.surf = k >= 'a';            // a lower-case direction: by a field move, from the bank onto the water or against a rock or a boulder
        if (st.surf)
            k -= 'a' - 'A';
        st.key = k == 'U' ? KEY_UP : k == 'D' ? KEY_DOWN : k == 'L' ? KEY_LEFT : KEY_RIGHT;
        STEPS[NUM_STEPS++] = st;
    }
    fclose(sf);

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

    int frame = 0, arrived = 0;
    char got[128];
    while (frame < BOOT_MAX) {
        struct State s = readState();
        if (s.valid && s.group == sGroup && s.num == sNum && s.x == startX && s.y == startY) {
            arrived = 1;
            break;
        }
        frames(2, 1 << KEY_A);
        frames(18, 0);
        frame += 20;
    }
    if (!arrived) {
        fmtState(got, sizeof(got), readState());
        fprintf(json, "{\"ok\": false, \"error\": \"never reached the start tile after %d frames; last %s\", \"steps\": []}\n", frame, got);
        fclose(json);
        savePpm(out, "end.ppm");
        printf("boot failed: %s\n", got);
        return 1;
    }
    frames(180, 0);
    savePpm(out, "start.ppm");
    printf("at the start after %d frames; %zu steps\n", frame, NUM_STEPS);

    int allOk = 1, seams = 0;
    fprintf(json, "{\"steps\": [");
    for (size_t i = 0; i < NUM_STEPS; i++) {
        const struct Step* s = &STEPS[i];
        struct State before = readState(), now = before;
        int dive = !strncmp(s->name, "dive", 4), rise = !strncmp(s->name, "rise", 4);
        for (int t = 0; (dive || rise) && t < SURF_MAX && now.group == before.group && now.num == before.num; t += 20) {
            frames(2, 1u << (rise && t % TALK == 0 ? KEY_B : KEY_A));
            frames(18, 0);
            now = readState();
        }
        if (dive || rise)
            frames(DIVE_FADE, 0);
        for (int h = 0; !dive && !rise && strncmp(s->name, "bike", 4) && h < (strncmp(s->name, "push", 4) ? HOLD_MAX : PUSH_MAX); h++) {
            frames(1, 1u << s->key);
            now = readState();
            if (now.x != before.x || now.y != before.y || now.group != before.group || now.num != before.num)
                break;
        }
        for (int b = 0; !strncmp(s->name, "press", 5) && b < 4; b++) {          // the switch, the question, yes, the answer
            frames(2, 1u << KEY_A);
            frames(READ, 0);
        }
        if (!strncmp(s->name, "read", 4)) {            // a sign to its end: B closes it without reading it again
            frames(2, 1u << KEY_A);
            for (int b = 0; b < 8; b++) {
                frames(READ, 0);
                frames(2, 1u << KEY_B);
            }
        }
        int bike = !strncmp(s->name, "bike", 4), turned = !strncmp(s->name, "turned", 6);
        if (bike)
            frames(2, 1u << KEY_SELECT);
        for (int b = 0; (bike || turned) && b < 4; b++) {          // B closes whatever is said
            frames(READ, 0);
            frames(2, 1u << KEY_B);
        }
        int walkAt = !strncmp(s->name, "push", 4) || !strncmp(s->name, "smash", 5);
        if (s->surf) {                 // facing the water, rock or boulder now: A opens the question, A again says yes; a rock or boulder is then walked at
            for (int t = 20; t < SURF_MAX && now.x == before.x && now.y == before.y; t += 20) {
                frames(2, 1u << KEY_A);
                frames(18, 0);
                now = readState();
                for (int b = 0; walkAt && t % TALK == 0 && b < 10; b++) {          // B closes what A opened again
                    frames(2, 1u << KEY_B);
                    frames(18, 0);
                }
                for (int h = 0; walkAt && t % TALK == 0 && h < PUSH_MAX && now.x == before.x && now.y == before.y; h++) {
                    frames(1, 1u << s->key);
                    now = readState();
                }
            }
            frames(SETTLE, 0);
        }
        if (!strncmp(s->name, "slide", 5) || !strncmp(s->name, "climb", 5)) {          // over slick ice or up a wall, until the player stands
            for (int still = 0, t = 0; still < SETTLE && t < WARP_MAX; t++) {
                struct State last = now;
                frames(1, 0);
                now = readState();
                still = now.x == last.x && now.y == last.y ? still + 1 : 0;
            }
        }
        if (!strncmp(s->name, "warp", 4)) {
            for (int t = 0; t < WARP_MAX && !(now.group == s->group && now.num == s->num && now.x == s->x && now.y == s->y); t++) {
                frames(1, 0);
                now = readState();
            }
            frames(2 * SETTLE, 0);
        }
        frames(SETTLE, 0);
        now = readState();
        int ok = now.valid && now.group == s->group && now.num == s->num && now.x == s->x && now.y == s->y;
        int crossed = now.group != before.group || now.num != before.num;
        int banner = crossed && bannerOpen();
        ok = ok && !banner;
        char expected[64];
        snprintf(expected, sizeof(expected), "map %d.%d (%d, %d)", s->group, s->num, s->x, s->y);
        fmtState(got, sizeof(got), now);
        if (banner)
            strncat(got, ", name banner open", sizeof(got) - strlen(got) - 1);
        fprintf(json, "%s{\"name\": \"%s\", \"ok\": %s, \"expected\": \"%s\", \"got\": \"%s\"}",
                i ? ", " : "", s->name, ok ? "true" : "false", expected, got);
        if (ok && crossed) {
            char shot[32];
            snprintf(shot, sizeof(shot), "seam_%d.ppm", ++seams);
            savePpm(out, shot);
            printf("PASS %s: %s (seam %d)\n", s->name, got, seams);
        }
        if (ok && !strncmp(s->name, "shot", 4)) {
            char shot[80];
            snprintf(shot, sizeof(shot), "%s.ppm", s->name);
            savePpm(out, shot);
        }
        if (!ok) {
            printf("FAIL %s: expected %s, got %s\n", s->name, expected, got);
            allOk = 0;
            break;
        }
    }
    fprintf(json, "], \"ok\": %s, \"seamsCrossed\": %d, \"error\": null}\n", allOk ? "true" : "false", seams);
    fclose(json);
    savePpm(out, "end.ppm");
    core->deinit(core);
    return allOk ? 0 : 1;
}
