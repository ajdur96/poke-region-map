@ Statues with a switch in them (src/statue_switches.c). The words are FireRed's.
StatueSwitch_EventScript_Statue::
	lockall
	msgbox StatueSwitch_Text_PressSecretSwitch, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, StatueSwitch_EventScript_DontPress
	msgbox StatueSwitch_Text_WhoWouldnt, MSGBOX_DEFAULT
	playse SE_UNLOCK
	callnative PressStatueSwitch
	waitse
	releaseall
	end

StatueSwitch_EventScript_DontPress::
	msgbox StatueSwitch_Text_NotQuiteYet, MSGBOX_DEFAULT
	releaseall
	end

StatueSwitch_OnLoad::
	callnative SetStatueSwitchTiles
	end

StatueSwitch_Text_PressSecretSwitch:
	.string "A secret switch!\p"
	.string "Press it?$"

StatueSwitch_Text_WhoWouldnt:
	.string "Who wouldn't?$"

StatueSwitch_Text_NotQuiteYet:
	.string "Not quite yet!$"
