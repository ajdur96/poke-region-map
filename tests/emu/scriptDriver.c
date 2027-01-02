/*
 * Headless mGBA driver for tests/emu/regionEventTest.py: boots a quick-start ROM, then runs a list of
 * actions (walk, press, wait for bytes in memory, wait for a flag) and records whether each held.
 *
 * Usage: scriptDriver ROM OUT_DIR SAVEBLOCK1_PTR FLAGS_OFFSET GROUP NUM START_X START_Y ACTIONS_FILE
 * ACTIONS_FILE, one action per line:
 *   step|NAME|KEY|X|Y                    hold KEY until the player moves (or 40 frames), then expect X,Y on the current map
 *   dash|NAME|KEY|FRAMES|MIN|MAX         hold KEY and B for FRAMES, then expect to have moved MIN to MAX tiles on the current map
 *   ride|NAME|KEY|X|Y|FRAMES             tap KEY every 20 frames until the player moves, then wait to stand at X,Y on the current map
 *   go|NAME|KEY|X|Y|GROUP|NUM|FRAMES     hold KEY until the map changes, then wait to stand at X,Y on map GROUP.NUM
 *   at|NAME|X|Y|GROUP|NUM|FRAMES         wait to stand at X,Y on map GROUP.NUM, wherever that leads from
 *   tap|NAME|KEY|FRAMES                  press KEY, then let FRAMES pass
 *   mem|NAME|ADDR|SPAN|HEX|KEY|FRAMES    wait until HEX appears within SPAN bytes from ADDR (SPAN 0: exactly at ADDR)
 *   via|NAME|PTR|OFFSET|HEX|KEY|FRAMES   the same at OFFSET from the address stored at PTR (never while that is no address)
 *   reset|NAME                           switch the game off and on; what it saved stays
 *   flag|NAME|ID|VALUE|KEY|FRAMES        wait until save flag ID reads VALUE
 *   shot|NAME|FRAMES                     let FRAMES pass, then grab the screen
 *   setflag|NAME|ID                      set save flag ID
 *   poke|NAME|OFFSET|VALUE               write the u16 VALUE at OFFSET in SaveBlock1
 *   route|NAME|KEYS|X|Y|GROUP|NUM        hold one key after another (U D L R), each until the player moves on, over map edges too; then stand at X,Y on map GROUP.NUM
 *   write|NAME|ADDR|HEX                  write the bytes HEX at ADDR
 *   read|NAME|ADDR|COUNT                 read COUNT bytes from ADDR, for the result file
 * KEY is A, B, SELECT, START, UP, DOWN, LEFT or RIGHT; "-" in a wait presses nothing, otherwise KEY is tapped every 20 frames.
 * Writes OUT_DIR/scriptResult.json and a <N>.ppm screen grab after every go, mem and flag action. Stops at the first
 * failure; exit 0 when every action held.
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

#define BOOT_MAX 7200
#define HOLD_MAX 40
#define SETTLE 48
#define MAX_BYTES 512
#define MAX_FIELDS 8

static struct mCore* core;
static color_t* video;
static unsigned width, height, saveBlockPtr, flagsOffset;
static const char* outDir;

static void quietLog(struct mLogger* logger, int category, enum mLogLevel level, const char* format, va_list args) {
    (void) logger; (void) category; (void) level; (void) format; (void) args;
}

static void frames(int n, unsigned keys) {
    core->setKeys(core, keys);
    for (int i = 0; i < n; i++)
        core->runFrame(core);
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

struct State { int valid, x, y, group, num; };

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

static unsigned keyMask(const char* name) {
    static const char* keys[] = {"A", "B", "SELECT", "START", "RIGHT", "LEFT", "UP", "DOWN"};
    for (int k = 0; k < 8; k++)
        if (!strcmp(name, keys[k]))
            return 1u << k;
    return 0;
}

static int hasBytes(unsigned address, int span, const uint8_t* want, int n) {
    for (int at = 0; at == 0 || at + n <= span; at++) {
        int i = 0;
        while (i < n && core->busRead8(core, address + at + i) == want[i])
            i++;
        if (i == n)
            return 1;
    }
    return 0;
}

static int hasFlag(int id, int value) {
    unsigned p = core->busRead32(core, saveBlockPtr);
    return ((core->busRead8(core, p + flagsOffset + id / 8) >> (id % 8)) & 1) == value;
}

int main(int argc, char** argv) {
    if (argc != 10) {
        fprintf(stderr, "usage: %s ROM OUT_DIR SAVEBLOCK1_PTR FLAGS_OFFSET GROUP NUM START_X START_Y ACTIONS_FILE\n", argv[0]);
        return 2;
    }
    const char* rom = argv[1];
    outDir = argv[2];
    saveBlockPtr = (unsigned) strtoul(argv[3], NULL, 0);
    flagsOffset = (unsigned) strtoul(argv[4], NULL, 0);
    int group = atoi(argv[5]), num = atoi(argv[6]), startX = atoi(argv[7]), startY = atoi(argv[8]);
    FILE* actions = fopen(argv[9], "r");
    char path[4096];
    snprintf(path, sizeof(path), "%s/scriptResult.json", outDir);
    FILE* json = fopen(path, "w");
    if (!actions || !json) {
        fprintf(stderr, "cannot open %s or %s\n", argv[9], path);
        return 2;
    }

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

    /* boot: tap A every 20 frames until standing at the start tile */
    int frame = 0, ok = 0;
    for (; frame < BOOT_MAX && !ok; frame += 20) {
        struct State s = readState();
        ok = s.valid && s.group == group && s.num == num && s.x == startX && s.y == startY;
        if (!ok) {
            frames(2, 1);
            frames(18, 0);
        }
    }
    frames(180, 0); /* fade-in and map load */
    fprintf(json, "{\"booted\": %s, \"actions\": [", ok ? "true" : "false");

    char line[2048];
    for (int n = 0; ok && fgets(line, sizeof(line), actions);) {
        char* f[MAX_FIELDS] = {0};
        int count = 0;
        line[strcspn(line, "\r\n")] = 0;
        for (char* t = strtok(line, "|"); t && count < MAX_FIELDS; t = strtok(NULL, "|"))
            f[count++] = t;
        if (!count)
            continue;
        n++;
        int waited = 0;
        char bytes[64] = "";
        if (!strcmp(f[0], "step") && count == 5) {
            struct State before = readState(), now = before;
            for (int h = 0; h < HOLD_MAX && now.x == before.x && now.y == before.y; h++) {
                frames(1, keyMask(f[2]));
                now = readState();
            }
            frames(SETTLE, 0);
            now = readState();
            ok = now.group == group && now.num == num && now.x == atoi(f[3]) && now.y == atoi(f[4]);
        } else if (!strcmp(f[0], "dash") && count == 6) {
            struct State before = readState();
            frames(atoi(f[3]), keyMask(f[2]) | keyMask("B"));
            frames(SETTLE, 0);
            struct State now = readState();
            int moved = abs(now.x - before.x) + abs(now.y - before.y);
            ok = now.group == group && now.num == num && moved >= atoi(f[4]) && moved <= atoi(f[5]);
        } else if (!strcmp(f[0], "ride") && count == 6) {
            struct State before = readState(), now = before;
            int moved = 0;
            for (ok = 0; !ok && waited <= atoi(f[5]); waited++) {
                frames(1, !moved && waited % 20 < 2 ? keyMask(f[2]) : 0);
                now = readState();
                moved = moved || now.x != before.x || now.y != before.y;
                ok = moved && now.group == group && now.num == num && now.x == atoi(f[3]) && now.y == atoi(f[4]);
            }
            frames(150, 0); /* land, and get control back */
            char shot[32];
            snprintf(shot, sizeof(shot), "%02d.ppm", n);
            savePpm(shot);
        } else if (!strcmp(f[0], "go") && count == 8) {
            struct State before = readState(), now = before;
            int max = atoi(f[7]);
            group = atoi(f[5]);
            num = atoi(f[6]);
            for (ok = 0; !ok && waited <= max; waited++) {
                int left = now.group != before.group || now.num != before.num;
                frames(1, left ? 0 : keyMask(f[2]));
                now = readState();
                ok = left && now.group == group && now.num == num && now.x == atoi(f[3]) && now.y == atoi(f[4]);
            }
            frames(150, 0); /* fade in */
            char shot[32];
            snprintf(shot, sizeof(shot), "%02d.ppm", n);
            savePpm(shot);
        } else if (!strcmp(f[0], "at") && count == 7) {
            group = atoi(f[4]);
            num = atoi(f[5]);
            for (ok = 0; !ok && waited <= atoi(f[6]); waited++) {
                frames(1, 0);
                struct State now = readState();
                ok = now.group == group && now.num == num && now.x == atoi(f[2]) && now.y == atoi(f[3]);
            }
            frames(150, 0); /* fade in */
            char shot[32];
            snprintf(shot, sizeof(shot), "%02d.ppm", n);
            savePpm(shot);
        } else if (!strcmp(f[0], "tap") && count == 4) {
            frames(4, keyMask(f[2]));
            frames(atoi(f[3]), 0);
        } else if (!strcmp(f[0], "shot") && count == 3) {
            frames(atoi(f[2]), 0);
            char shot[32];
            snprintf(shot, sizeof(shot), "%02d.ppm", n);
            savePpm(shot);
        } else if (!strcmp(f[0], "setflag") && count == 3) {
            unsigned id = (unsigned) atoi(f[2]), at = core->busRead32(core, saveBlockPtr) + flagsOffset + id / 8;
            core->busWrite8(core, at, core->busRead8(core, at) | (uint8_t) (1u << (id % 8)));
        } else if (!strcmp(f[0], "poke") && count == 4) {
            core->busWrite16(core, core->busRead32(core, saveBlockPtr) + (unsigned) strtoul(f[2], NULL, 0), (uint16_t) atoi(f[3]));
        } else if (!strcmp(f[0], "route") && count == 7) {
            struct State now = readState();
            for (const char* k = f[2]; *k && ok; k++) {
                struct State before = now;
                unsigned key = keyMask(*k == 'U' ? "UP" : *k == 'D' ? "DOWN" : *k == 'L' ? "LEFT" : "RIGHT");
                int held = 0;
                for (; held < HOLD_MAX && now.x == before.x && now.y == before.y && now.group == before.group && now.num == before.num; held++) {
                    frames(1, key);
                    now = readState();
                }
                if (now.group != before.group || now.num != before.num || abs(now.x - before.x) + abs(now.y - before.y) > 1) {
                    frames(2, key);          // over a map edge the place and the map may change a frame apart
                    now = readState();
                }
                waited += held;
                ok = held < HOLD_MAX;
            }
            frames(SETTLE, 0);
            now = readState();
            group = atoi(f[5]);
            num = atoi(f[6]);
            ok = ok && now.group == group && now.num == num && now.x == atoi(f[3]) && now.y == atoi(f[4]);
        } else if (!strcmp(f[0], "write") && count == 4) {
            unsigned address = (unsigned) strtoul(f[2], NULL, 0), b;
            for (const char* h = f[3]; h[0] && h[1]; h += 2) {
                sscanf(h, "%2x", &b);
                core->busWrite8(core, address++, (uint8_t) b);
            }
        } else if (!strcmp(f[0], "read") && count == 4) {
            unsigned address = (unsigned) strtoul(f[2], NULL, 0);
            for (int i = 0; i < atoi(f[3]) && i < 31; i++)
                snprintf(bytes + 2 * i, 3, "%02x", core->busRead8(core, address + i));
        } else if (!strcmp(f[0], "reset") && count == 2) {
            core->reset(core);
            frames(60, 0);
        } else if ((!strcmp(f[0], "mem") && count == 7) || (!strcmp(f[0], "via") && count == 7) || (!strcmp(f[0], "flag") && count == 6)) {
            int isVia = f[0][0] == 'v', isMem = f[0][0] == 'm' || isVia, max = atoi(f[count - 1]), n2 = 0;
            unsigned mask = keyMask(f[count - 2]), address = 0;
            uint8_t want[MAX_BYTES];
            if (isMem) {
                address = (unsigned) strtoul(f[2], NULL, 0);
                for (const char* h = f[4]; h[0] && h[1] && n2 < MAX_BYTES; h += 2) {
                    unsigned b;
                    sscanf(h, "%2x", &b);
                    want[n2++] = (uint8_t) b;
                }
            }
            for (ok = 0; !ok && waited <= max; waited++) {
                unsigned base = isVia ? core->busRead32(core, address) : 0;
                ok = isVia ? base >= 0x02000000 && base < 0x04000000 && hasBytes(base + atoi(f[3]), 0, want, n2)
                    : isMem ? hasBytes(address, atoi(f[3]), want, n2) : hasFlag(atoi(f[2]), atoi(f[3]));
                if (!ok)
                    frames(1, waited % 20 < 2 ? mask : 0);
            }
            if (ok)
                frames(240, 0); /* let the text print before the screen grab */
            char shot[32];
            snprintf(shot, sizeof(shot), "%02d.ppm", n);
            savePpm(shot);
        } else {
            fprintf(stderr, "bad action %d\n", n);
            ok = 0;
        }
        struct State s = readState();
        fprintf(json, "%s{\"name\": \"%s\", \"ok\": %s, \"frames\": %d, \"at\": [%d, %d, %d, %d]%s%s%s}", n > 1 ? ", " : "",
                f[1] ? f[1] : "?", ok ? "true" : "false", waited, s.group, s.num, s.x, s.y,
                *bytes ? ", \"bytes\": \"" : "", bytes, *bytes ? "\"" : "");
    }
    fprintf(json, "], \"ok\": %s}\n", ok ? "true" : "false");
    fclose(json);
    if (!ok)
        savePpm("failed.ppm");
    core->deinit(core);
    return ok ? 0 : 1;
}
