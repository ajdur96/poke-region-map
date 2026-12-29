@ T7, depaving (src/restoration_tasks.c). A lot's map runs Depaving_OnLoad when it is loaded and has one person with Depaving_EventScript_Gardener.
@ The words are Claude's draft.
Depaving_OnLoad::
	callnative Depaving_DrawPatches
	end

Depaving_EventScript_Gardener::
	lock
	faceplayer
	goto_if_set FLAG_RESTORED_T7, Depaving_EventScript_GardenerDone
	callnative Depaving_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Depaving_EventScript_GardenerNoHelper
	goto_if_ne VAR_DEPAVING_STARTED, 0, Depaving_EventScript_GardenerStarted
	msgbox Depaving_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Depaving_EventScript_GardenerLater
	msgbox Depaving_Text_HowTo, MSGBOX_DEFAULT
	closemessage
	callnative Depaving_Start
	release
	end

Depaving_EventScript_GardenerNoHelper:
	msgbox Depaving_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Depaving_EventScript_GardenerStarted:
	msgbox Depaving_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Depaving_EventScript_GardenerLater:
	msgbox Depaving_Text_Later, MSGBOX_DEFAULT
	release
	end

Depaving_EventScript_GardenerDone:
	msgbox Depaving_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on cracked pavement: the helper steps up beside the player's place, smashes it and steps back
Depaving_EventScript_Pavement::
	lockall
	callnative Depaving_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Depaving_EventScript_WontBudge
	goto_if_eq VAR_DEPAVING_STARTED, 0, Depaving_EventScript_WontBudge
	setflag FLAG_SAFE_FOLLOWER_MOVEMENT
	call EventScript_FollowerFieldMove
	playse SE_M_ROCK_THROW
	callnative Depaving_SmashPatch
	copyvar VAR_0x8009, VAR_0x8006
	setvar VAR_0x8004, 2
	setvar VAR_0x8005, 0
	setvar VAR_0x8006, 6
	setvar VAR_0x8007, 3
	special ShakeCamera
	waitstate
	getdirectiontoface VAR_0x8005, OBJ_EVENT_ID_FOLLOWER, OBJ_EVENT_ID_PLAYER
	call Depaving_EventScript_SwapBack
	switch VAR_0x8009
	case DIR_NORTH, Depaving_EventScript_FaceUp
	case DIR_SOUTH, Depaving_EventScript_FaceDown
	case DIR_WEST, Depaving_EventScript_FaceLeft
	case DIR_EAST, Depaving_EventScript_FaceRight
Depaving_EventScript_PavementEnd:
	releaseall
	end

@ The helper's jump leaves it held by the script, so it doesn't follow the player's step by itself
Depaving_EventScript_SwapBack:
	switch VAR_0x8005
	case DIR_NORTH, Depaving_EventScript_HelperUp
	case DIR_SOUTH, Depaving_EventScript_HelperDown
	case DIR_WEST, Depaving_EventScript_HelperLeft
	case DIR_EAST, Depaving_EventScript_HelperRight
	return

Depaving_EventScript_HelperUp:
	applymovement OBJ_EVENT_ID_FOLLOWER, Movement_WalkUp
	applymovement OBJ_EVENT_ID_PLAYER, Movement_WalkDown
	waitmovement 0
	return

Depaving_EventScript_HelperDown:
	applymovement OBJ_EVENT_ID_FOLLOWER, Movement_WalkDown
	applymovement OBJ_EVENT_ID_PLAYER, Movement_WalkUp
	waitmovement 0
	return

Depaving_EventScript_HelperLeft:
	applymovement OBJ_EVENT_ID_FOLLOWER, Movement_WalkLeft
	applymovement OBJ_EVENT_ID_PLAYER, Movement_WalkRight
	waitmovement 0
	return

Depaving_EventScript_HelperRight:
	applymovement OBJ_EVENT_ID_FOLLOWER, Movement_WalkRight
	applymovement OBJ_EVENT_ID_PLAYER, Movement_WalkLeft
	waitmovement 0
	return

Depaving_EventScript_FaceUp:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceUp
	waitmovement 0
	goto Depaving_EventScript_PavementEnd

Depaving_EventScript_FaceDown:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceDown
	waitmovement 0
	goto Depaving_EventScript_PavementEnd

Depaving_EventScript_FaceLeft:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceLeft
	waitmovement 0
	goto Depaving_EventScript_PavementEnd

Depaving_EventScript_FaceRight:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceRight
	waitmovement 0
	goto Depaving_EventScript_PavementEnd

Depaving_EventScript_WontBudge:
	msgbox Depaving_Text_WontBudge, MSGBOX_DEFAULT
	releaseall
	end

@ A on the soil: the player plants it. The last patch restores the biome
Depaving_EventScript_Soil::
	lockall
	playse SE_M_DIG
	callnative Depaving_PlantPatch
	waitse
	goto_if_ne VAR_RESULT, 0, Depaving_EventScript_PavementEnd
	setflag FLAG_RESTORED_T7
	playfanfare MUS_OBTAIN_ITEM
	message Depaving_Text_Restored
	waitmessage
	waitfanfare
	waitbuttonpress
	closemessage
	releaseall
	end

Depaving_Text_NoHelper:
	.string "Nobody has parked here in years.\n"
	.string "There's good soil under all this.\p"
	.string "A Pokémon that can smash rock could\n"
	.string "open it up, but it has to be one that\l"
	.string "was caught in the city.\p"
	.string "City Pokémon know this ground.$"

Depaving_Text_WillYouHelp:
	.string "Nobody has parked here in years.\n"
	.string "There's good soil under all this.\p"
	.string "Your {STR_VAR_1} looks strong enough\n"
	.string "to smash pavement!\p"
	.string "Will you two help me turn this lot\n"
	.string "into a meadow?$"

Depaving_Text_HowTo:
	.string "Have {STR_VAR_1} smash the cracked\n"
	.string "slabs. Then plant the soil below.$"

Depaving_Text_Later:
	.string "The weeds and I will be here.$"

Depaving_Text_Done:
	.string "Look at it bloom!\p"
	.string "Pokémon I haven't seen in the city\n"
	.string "since I was little are coming back.$"

Depaving_Text_WontBudge:
	.string "The pavement is cracked, but it\n"
	.string "won't budge.$"

Depaving_Text_Restored:
	.string "The whole lot is planted!\n"
	.string "Wild Pokémon are returning to the city!$"
