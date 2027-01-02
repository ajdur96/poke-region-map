#ifndef GUARD_TOWN_MART_H
#define GUARD_TOWN_MART_H

#include "constants/items.h"

void TownMart_Greet(void);
void TownMart_Open(void);
void TownMart_Close(void);
u32 TownMart_BuyerFactor(enum Item itemId);

#endif // GUARD_TOWN_MART_H
