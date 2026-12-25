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

@ Floor buttons, as New Mauville's: stepping on one that is already down does nothing
StatueSwitch_EventScript_BlueButton::
	goto_if_set FLAG_STATUE_SWITCH, StatueSwitch_EventScript_AlreadyDown
	goto StatueSwitch_EventScript_ButtonDown

StatueSwitch_EventScript_GreenButton::
	goto_if_unset FLAG_STATUE_SWITCH, StatueSwitch_EventScript_AlreadyDown
StatueSwitch_EventScript_ButtonDown:
	lockall
	playse SE_PIN
	callnative PressStatueSwitch
	releaseall
StatueSwitch_EventScript_AlreadyDown:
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
