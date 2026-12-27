#ifndef GUARD_SURF_MONS_H
#define GUARD_SURF_MONS_H

void SetSurfMon(u32 partyId);
u32 CreateSurfMonSprite(s16 x, s16 y, u32 objectEventId);
void SyncSurfMonOverlay(struct Sprite *surfSprite, struct Sprite *playerSprite);
void FreeSurfMonGraphics(void);

#endif // GUARD_SURF_MONS_H
