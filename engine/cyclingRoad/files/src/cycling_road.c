// The timed ride over a region's Cycling Road (docs/decisions/overworld.md > Cycling Road). Emerald's own timed ride (src/field_specials.c) starts and
// ends in the gatehouses of Route 110 and is made for that one road. This one runs from ramp to ramp over a road of any length:
// - the clock counts only while the player is free to move, so a battle, a trainer walking up and a menu cost no time
// - it runs on from one map into the next, where the engine forgets Emerald's own ride
// - the times that score points grow with the road. Route 110 takes as many steps as ROUTE_110_STEPS, and there they are Emerald's own
// Nothing of a ride under way is saved: whoever saves on the road and comes back has to start again. The best time is, in Emerald's own variables.
#include "global.h"
#include "cycling_road.h"
#include "event_data.h"
#include "field_specials.h"
#include "string_util.h"
#include "constants/characters.h"
#include "constants/flags.h"
#include "constants/vars.h"

#define ROUTE_110_STEPS 115
#define FRAMES_PER_SECOND 60
#define MAX_BUMPS 99
#define MAX_SECONDS 999

// Which ramp the ride starts from: 1 the west one, 2 the east one, 0 no ride
static EWRAM_DATA u8 sAskedFrom = 0;    // asked for, and not on the ramp yet
static EWRAM_DATA u8 sRidingFrom = 0;
static EWRAM_DATA u32 sRideFrames = 0;
static EWRAM_DATA u16 sRideBumps = 0;
static EWRAM_DATA u8 sCounted = 0;      // how many of the engine's own count (gBikeCollisions) are in sRideBumps

static void EndRide(void)
{
    sAskedFrom = 0;
    sRidingFrom = 0;
    gBikeCyclingChallenge = FALSE;
}

static void CountBumps(void)
{
    sRideBumps += gBikeCollisions - sCounted;
    sCounted = gBikeCollisions;
}

// Every frame the player is free to move (src/overworld.c)
void TickCyclingRoadRide(void)
{
    if (sRidingFrom == 0)
        return;
    if (!FlagGet(FLAG_SYS_CYCLING_ROAD)) // back down the same ramp, or carried off the road
    {
        EndRide();
        return;
    }
    if (!gBikeCyclingChallenge) // the engine clears it, and its count of bumps, on every new map
    {
        gBikeCyclingChallenge = TRUE;
        gBikeCollisions = 0;
        sCounted = 0;
    }
    CountBumps();
    sRideFrames++;
}

// VAR_0x8005: the ramp whose timekeeper was asked
void AskForCyclingRoadRide(void)
{
    EndRide();
    sAskedFrom = gSpecialVar_0x8005;
}

// VAR_0x8005: the ramp the player rides up
void StartCyclingRoadRide(void)
{
    if (sAskedFrom != 0 && sAskedFrom == gSpecialVar_0x8005)
    {
        EndRide();
        sRidingFrom = gSpecialVar_0x8005;
        sRideFrames = 0;
        sRideBumps = 0;
        sCounted = 0;
        gBikeCollisions = 0;
        gBikeCyclingChallenge = TRUE;
    }
    else if (sRidingFrom == 0)
    {
        EndRide();
    }
}

static void WriteRide(u32 frames, u32 bumps)
{
    u32 seconds = frames / FRAMES_PER_SECOND;
    u8 *end;

    ConvertIntToDecimalStringN(gStringVar1, min(bumps, MAX_BUMPS), STR_CONV_MODE_LEFT_ALIGN, 2);
    if (seconds > MAX_SECONDS)
        seconds = MAX_SECONDS;
    end = ConvertIntToDecimalStringN(gStringVar2, seconds, STR_CONV_MODE_LEFT_ALIGN, 3);
    *end++ = CHAR_DEC_SEPARATOR;
    ConvertIntToDecimalStringN(end, (frames % FRAMES_PER_SECOND) * 10 / FRAMES_PER_SECOND, STR_CONV_MODE_LEFT_ALIGN, 1);
}

// Emerald's points: up to 5 for few bumps and up to 5 for a short time. steps: how long this road is
static u32 ScoreRide(u32 frames, u32 bumps, u32 steps)
{
    static const u8 sBumpPoints[] = {1, 4, 10, 20, 100};   // fewer than this many
    static const u8 sTimePoints[] = {11, 16, 21, 41, 60};  // seconds on Route 110, less than this many
    u32 i, score = 0;

    for (i = 0; i < ARRAY_COUNT(sBumpPoints); i++)
    {
        if (bumps < sBumpPoints[i])
        {
            score += 5 - i;
            break;
        }
    }
    for (i = 0; i < ARRAY_COUNT(sTimePoints); i++)
    {
        if (frames * ROUTE_110_STEPS < sTimePoints[i] * FRAMES_PER_SECOND * steps)
        {
            score += 5 - i;
            break;
        }
    }
    return score;
}

// VAR_0x8004: the road's length in steps, VAR_0x8005: the ramp the player came down. Returns whether a timed ride ends here; then VAR_0x8006 is
// its score out of 10, VAR_0x8007 whether it is the fastest so far, and the string variables hold its bumps and its time
bool32 FinishCyclingRoadRide(void)
{
    u32 best;

    if (sRidingFrom == 0 || sRidingFrom == gSpecialVar_0x8005)
    {
        EndRide();
        return FALSE;
    }
    CountBumps();
    EndRide();
    best = VarGet(VAR_CYCLING_ROAD_RECORD_TIME_L) + (VarGet(VAR_CYCLING_ROAD_RECORD_TIME_H) << 16);
    gSpecialVar_0x8007 = best == 0 || sRideFrames < best;
    if (gSpecialVar_0x8007)
    {
        VarSet(VAR_CYCLING_ROAD_RECORD_TIME_L, sRideFrames);
        VarSet(VAR_CYCLING_ROAD_RECORD_TIME_H, sRideFrames >> 16);
        VarSet(VAR_CYCLING_ROAD_RECORD_COLLISIONS, sRideBumps);
    }
    gSpecialVar_0x8006 = ScoreRide(sRideFrames, sRideBumps, gSpecialVar_0x8004);
    WriteRide(sRideFrames, sRideBumps);
    return TRUE;
}

// The fastest ride so far in the string variables; returns whether there is one
bool32 GetBestCyclingRoadRide(void)
{
    u32 best = VarGet(VAR_CYCLING_ROAD_RECORD_TIME_L) + (VarGet(VAR_CYCLING_ROAD_RECORD_TIME_H) << 16);

    if (best == 0)
        return FALSE;
    WriteRide(best, VarGet(VAR_CYCLING_ROAD_RECORD_COLLISIONS));
    return TRUE;
}
