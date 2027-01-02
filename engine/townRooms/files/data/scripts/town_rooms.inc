@ What a region's Pokémon Centers and Marts share (tools/export/solvedRegion.py, townRooms). Nurse, clerk and people are Emerald's own.

@ VAR_0x8004: the town's local shelf. What a Mart sells, by shelf and badges, is in src/town_mart.c.
TownMart_EventScript_Clerk::
	lock
	faceplayer
	callnative TownMart_Greet
	goto_if_eq VAR_RESULT, TRUE, TownMart_EventScript_Buyer
	message gText_HowMayIServeYou
	goto TownMart_EventScript_Trade

TownMart_EventScript_Buyer::
	message TownMart_Text_PayDouble
	goto TownMart_EventScript_Trade

TownMart_EventScript_Trade::
	waitmessage
	callnative TownMart_Open, waitstate=1
	callnative TownMart_Close
	msgbox gText_PleaseComeAgain, MSGBOX_DEFAULT
	release
	end

TownMart_Text_PayDouble:
	.string "Welcome! We pay double here for\n"
	.string "{STR_VAR_1}.\p"
	.string "How may I serve you?$"
