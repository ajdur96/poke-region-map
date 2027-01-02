@ What a region's Pokémon Centers and Marts share (tools/export/solvedRegion.py, townRooms). Nurse, clerk and people are Emerald's own.

@ A Mart sells more with every few badges, in whichever town it stands: the region is open from the start, so no town comes before another.
@ The steps are Emerald's, by the badges a player has on reaching the town that first sells each item.
TownMart_EventScript_Clerk::
	lock
	faceplayer
	setvar VAR_0x8004, 0
	call_if_set FLAG_BADGE01_GET, TownMart_EventScript_CountBadge
	call_if_set FLAG_BADGE02_GET, TownMart_EventScript_CountBadge
	call_if_set FLAG_BADGE03_GET, TownMart_EventScript_CountBadge
	call_if_set FLAG_BADGE04_GET, TownMart_EventScript_CountBadge
	call_if_set FLAG_BADGE05_GET, TownMart_EventScript_CountBadge
	call_if_set FLAG_BADGE06_GET, TownMart_EventScript_CountBadge
	call_if_set FLAG_BADGE07_GET, TownMart_EventScript_CountBadge
	call_if_set FLAG_BADGE08_GET, TownMart_EventScript_CountBadge
	message gText_HowMayIServeYou
	waitmessage
	goto_if_ge VAR_0x8004, 8, TownMart_EventScript_Sell8
	goto_if_ge VAR_0x8004, 6, TownMart_EventScript_Sell6
	goto_if_ge VAR_0x8004, 5, TownMart_EventScript_Sell5
	goto_if_ge VAR_0x8004, 4, TownMart_EventScript_Sell4
	goto_if_ge VAR_0x8004, 2, TownMart_EventScript_Sell2
	goto_if_ge VAR_0x8004, 1, TownMart_EventScript_Sell1
	pokemart TownMart_Pokemart_0
	goto TownMart_EventScript_Goodbye

TownMart_EventScript_Sell1::
	pokemart TownMart_Pokemart_1
	goto TownMart_EventScript_Goodbye

TownMart_EventScript_Sell2::
	pokemart TownMart_Pokemart_2
	goto TownMart_EventScript_Goodbye

TownMart_EventScript_Sell4::
	pokemart TownMart_Pokemart_4
	goto TownMart_EventScript_Goodbye

TownMart_EventScript_Sell5::
	pokemart TownMart_Pokemart_5
	goto TownMart_EventScript_Goodbye

TownMart_EventScript_Sell6::
	pokemart TownMart_Pokemart_6
	goto TownMart_EventScript_Goodbye

TownMart_EventScript_Sell8::
	pokemart TownMart_Pokemart_8
	goto TownMart_EventScript_Goodbye

TownMart_EventScript_Goodbye::
	msgbox gText_PleaseComeAgain, MSGBOX_DEFAULT
	release
	end

TownMart_EventScript_CountBadge::
	addvar VAR_0x8004, 1
	return

	.align 2
TownMart_Pokemart_0:
	.2byte ITEM_POKE_BALL
	.2byte ITEM_POTION
	.2byte ITEM_ANTIDOTE
	.2byte ITEM_PARALYZE_HEAL
	.2byte ITEM_AWAKENING
	.2byte ITEM_REPEL
	.2byte ITEM_ESCAPE_ROPE
	.2byte ITEM_NONE

	.align 2
TownMart_Pokemart_1:
	.2byte ITEM_POKE_BALL
	.2byte ITEM_POTION
	.2byte ITEM_SUPER_POTION
	.2byte ITEM_ANTIDOTE
	.2byte ITEM_PARALYZE_HEAL
	.2byte ITEM_AWAKENING
	.2byte ITEM_REPEL
	.2byte ITEM_ESCAPE_ROPE
	.2byte ITEM_NONE

	.align 2
TownMart_Pokemart_2:
	.2byte ITEM_POKE_BALL
	.2byte ITEM_GREAT_BALL
	.2byte ITEM_POTION
	.2byte ITEM_SUPER_POTION
	.2byte ITEM_ANTIDOTE
	.2byte ITEM_PARALYZE_HEAL
	.2byte ITEM_AWAKENING
	.2byte ITEM_BURN_HEAL
	.2byte ITEM_ICE_HEAL
	.2byte ITEM_REPEL
	.2byte ITEM_ESCAPE_ROPE
	.2byte ITEM_NONE

	.align 2
TownMart_Pokemart_4:
	.2byte ITEM_POKE_BALL
	.2byte ITEM_GREAT_BALL
	.2byte ITEM_SUPER_POTION
	.2byte ITEM_ANTIDOTE
	.2byte ITEM_PARALYZE_HEAL
	.2byte ITEM_AWAKENING
	.2byte ITEM_BURN_HEAL
	.2byte ITEM_ICE_HEAL
	.2byte ITEM_REVIVE
	.2byte ITEM_SUPER_REPEL
	.2byte ITEM_ESCAPE_ROPE
	.2byte ITEM_NONE

	.align 2
TownMart_Pokemart_5:
	.2byte ITEM_POKE_BALL
	.2byte ITEM_GREAT_BALL
	.2byte ITEM_ULTRA_BALL
	.2byte ITEM_SUPER_POTION
	.2byte ITEM_HYPER_POTION
	.2byte ITEM_ANTIDOTE
	.2byte ITEM_PARALYZE_HEAL
	.2byte ITEM_AWAKENING
	.2byte ITEM_BURN_HEAL
	.2byte ITEM_ICE_HEAL
	.2byte ITEM_REVIVE
	.2byte ITEM_SUPER_REPEL
	.2byte ITEM_ESCAPE_ROPE
	.2byte ITEM_NONE

	.align 2
TownMart_Pokemart_6:
	.2byte ITEM_POKE_BALL
	.2byte ITEM_GREAT_BALL
	.2byte ITEM_ULTRA_BALL
	.2byte ITEM_SUPER_POTION
	.2byte ITEM_HYPER_POTION
	.2byte ITEM_FULL_HEAL
	.2byte ITEM_REVIVE
	.2byte ITEM_MAX_REPEL
	.2byte ITEM_ESCAPE_ROPE
	.2byte ITEM_NONE

	.align 2
TownMart_Pokemart_8:
	.2byte ITEM_POKE_BALL
	.2byte ITEM_GREAT_BALL
	.2byte ITEM_ULTRA_BALL
	.2byte ITEM_SUPER_POTION
	.2byte ITEM_HYPER_POTION
	.2byte ITEM_MAX_POTION
	.2byte ITEM_FULL_RESTORE
	.2byte ITEM_FULL_HEAL
	.2byte ITEM_REVIVE
	.2byte ITEM_MAX_REPEL
	.2byte ITEM_ESCAPE_ROPE
	.2byte ITEM_NONE
