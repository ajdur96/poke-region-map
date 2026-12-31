@ T7, depaving (src/restoration_tasks.c). A lot's map sets VAR_LOT_CORNER and VAR_LOT_SIZE when it is loaded, goes to
@ Depaving_OnLoad, and has one person with Depaving_EventScript_Gardener.
@ The words are Claude's draft.
Depaving_OnLoad::
	callnative Depaving_DrawLot
	end

Depaving_EventScript_Gardener::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Depaving_EventScript_GardenerDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Depaving_EventScript_GardenerBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Depaving_EventScript_GardenerStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Depaving_EventScript_GardenerNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Depaving_EventScript_GardenerHelperGone
	msgbox Depaving_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Depaving_EventScript_GardenerLater
Depaving_EventScript_GardenerPick:
	msgbox Depaving_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Depaving_EventScript_GardenerLater
	case HELPER_NOT_ABLE, Depaving_EventScript_GardenerNotAble
	case HELPER_WRONG_KIND, Depaving_EventScript_GardenerWrongKind
	case HELPER_NOT_LOCAL, Depaving_EventScript_GardenerNotLocal
Depaving_EventScript_GardenerStarted:
	msgbox Depaving_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Depaving_EventScript_GardenerHelperGone:
	msgbox Depaving_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Depaving_EventScript_GardenerLater
	goto Depaving_EventScript_GardenerPick

Depaving_EventScript_GardenerNotAble:
	msgbox Depaving_Text_NotAble, MSGBOX_DEFAULT
	goto Depaving_EventScript_GardenerPick

Depaving_EventScript_GardenerWrongKind:
	msgbox Depaving_Text_WrongKind, MSGBOX_DEFAULT
	goto Depaving_EventScript_GardenerPick

Depaving_EventScript_GardenerNotLocal:
	msgbox Depaving_Text_NotLocal, MSGBOX_DEFAULT
	goto Depaving_EventScript_GardenerPick

Depaving_EventScript_GardenerNoHelper:
	msgbox Depaving_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Depaving_EventScript_GardenerBusy:
	msgbox Depaving_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Depaving_EventScript_GardenerLater:
	msgbox Depaving_Text_Later, MSGBOX_DEFAULT
	release
	end

Depaving_EventScript_GardenerDone:
	msgbox Depaving_Text_Done, MSGBOX_DEFAULT
	callnative Job_IsThere
	goto_if_eq VAR_RESULT, FALSE, Depaving_EventScript_GardenerBye
	msgbox Job_Text_ComeAlong, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Depaving_EventScript_GardenerBye
	closemessage
	callnative Job_Go
	waitstate
Depaving_EventScript_GardenerBye:
	release
	end

@ A on pavement: the helper steps up beside the player's place, smashes it and steps back
Depaving_EventScript_Pavement::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Depaving_EventScript_WontBudge
	call RestorationTask_EventScript_HelperStepsUp
	playse SE_M_ROCK_THROW
	callnative Depaving_SmashSquare
	copyvar VAR_0x8009, VAR_0x8006
	setvar VAR_0x8004, 2
	setvar VAR_0x8005, 0
	setvar VAR_0x8006, 6
	setvar VAR_0x8007, 3
	special ShakeCamera
	waitstate
	call RestorationTask_EventScript_HelperStepsBack
	switch VAR_0x8009
	case DIR_NORTH, Depaving_EventScript_FaceUp
	case DIR_SOUTH, Depaving_EventScript_FaceDown
	case DIR_WEST, Depaving_EventScript_FaceLeft
	case DIR_EAST, Depaving_EventScript_FaceRight
Depaving_EventScript_PavementEnd:
	releaseall
	end

@ The helper changes places with the player to do its work; VAR_0x8006 is the way the player faces. Right after it was picked it still
@ stands where the player does, and then nobody moves: the swap would walk the player into what they are facing
RestorationTask_EventScript_HelperStepsUp:
	setflag FLAG_SAFE_FOLLOWER_MOVEMENT
	specialvar VAR_0x8006, GetPlayerFacingDirection
	callnative RestorationTask_IsHelperBeside
	call_if_eq VAR_RESULT, TRUE, EventScript_FollowerFieldMove
	return

@ The helper's jump leaves it held by the script, so it doesn't follow the player's step by itself
RestorationTask_EventScript_HelperStepsBack:
	callnative RestorationTask_IsHelperBeside
	goto_if_eq VAR_RESULT, FALSE, RestorationTask_EventScript_NoStep
	getdirectiontoface VAR_0x8005, OBJ_EVENT_ID_FOLLOWER, OBJ_EVENT_ID_PLAYER
	switch VAR_0x8005
	case DIR_NORTH, Depaving_EventScript_HelperUp
	case DIR_SOUTH, Depaving_EventScript_HelperDown
	case DIR_WEST, Depaving_EventScript_HelperLeft
	case DIR_EAST, Depaving_EventScript_HelperRight
RestorationTask_EventScript_NoStep:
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

@ A on the soil: the player plants it. The last square finishes the lot, which restores its part of the biome
Depaving_EventScript_Soil::
	lockall
	playse SE_M_DIG
	callnative Depaving_PlantSquare
	waitse
	goto_if_ne VAR_RESULT, 0, Depaving_EventScript_PavementEnd
	callnative Job_IsHere
	goto_if_eq VAR_RESULT, TRUE, Job_EventScript_Paid
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	message Depaving_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_RESULT, 0, Depaving_EventScript_LastLot
	call_if_ne VAR_RESULT, 0, Depaving_EventScript_LotsLeft
	goto_if_eq VAR_0x8009, FALSE, Depaving_EventScript_PavementEndClose
RestorationTask_EventScript_MayFollow:
	playfanfare MUS_OBTAIN_ITEM
	message Depaving_Text_MayFollow
	waitmessage
	waitfanfare
	waitbuttonpress
	message Depaving_Text_HowToFollow
	waitmessage
	waitbuttonpress
	closemessage
	releaseall
	end

Depaving_EventScript_LastLot:
	message Depaving_Text_LastLot
	waitmessage
	waitbuttonpress
	return

Depaving_EventScript_LotsLeft:
	message Depaving_Text_LotsLeft
	waitmessage
	waitbuttonpress
	return

Depaving_EventScript_PavementEndClose:
	closemessage
	goto Depaving_EventScript_PavementEnd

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
	.string "You have a city Pokémon that's strong\n"
	.string "enough to smash pavement!\p"
	.string "Will you help me turn this lot into\n"
	.string "a meadow?$"

Depaving_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Depaving_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Depaving_Text_NotAble:
	.string "That one can't work right now.$"

Depaving_Text_WrongKind:
	.string "{STR_VAR_1} isn't the kind to smash\n"
	.string "pavement.$"

Depaving_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught in the city.\n"
	.string "It doesn't know this ground.$"

Depaving_Text_HowTo:
	.string "Have {STR_VAR_1} smash the pavement,\n"
	.string "all of it. Then plant the soil below.$"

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
	.string "Wild Pokémon are coming back here.$"

Depaving_Text_LotsLeft:
	.string "Lots still to plant in this region: {STR_VAR_2}$"

Depaving_Text_LastLot:
	.string "That was the last lot. Every city in\n"
	.string "the region is home to them again!$"

Depaving_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

Depaving_Text_MayFollow:
	.string "You and {STR_VAR_1} did this together!\n"
	.string "{STR_VAR_1} can follow you from now on.$"

Depaving_Text_HowToFollow:
	.string "Put it first in your party, and it\n"
	.string "will walk with you anywhere.$"


@ T2, hollow logs. The map of a forest spot goes to HollowLogs_OnTransition and HollowLogs_OnLoad, and has one person with
@ HollowLogs_EventScript_Catcher and one with HollowLogs_EventScript_Newcomer for each log.
@ The words are Claude's draft.
HollowLogs_OnTransition::
	callnative HollowLogs_SetNewcomers
	end

HollowLogs_OnLoad::
	callnative HollowLogs_DrawLogs
	end

HollowLogs_EventScript_Catcher::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, HollowLogs_EventScript_CatcherDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, HollowLogs_EventScript_CatcherBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, HollowLogs_EventScript_CatcherStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, HollowLogs_EventScript_CatcherNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, HollowLogs_EventScript_CatcherHelperGone
	msgbox HollowLogs_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, HollowLogs_EventScript_CatcherLater
HollowLogs_EventScript_CatcherPick:
	msgbox HollowLogs_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, HollowLogs_EventScript_CatcherLater
	case HELPER_NOT_ABLE, HollowLogs_EventScript_CatcherNotAble
	case HELPER_WRONG_KIND, HollowLogs_EventScript_CatcherWrongKind
	case HELPER_NOT_LOCAL, HollowLogs_EventScript_CatcherNotLocal
HollowLogs_EventScript_CatcherStarted:
	msgbox HollowLogs_Text_HowTo, MSGBOX_DEFAULT
	release
	end

HollowLogs_EventScript_CatcherHelperGone:
	msgbox HollowLogs_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, HollowLogs_EventScript_CatcherLater
	goto HollowLogs_EventScript_CatcherPick

HollowLogs_EventScript_CatcherNotAble:
	msgbox HollowLogs_Text_NotAble, MSGBOX_DEFAULT
	goto HollowLogs_EventScript_CatcherPick

HollowLogs_EventScript_CatcherWrongKind:
	msgbox HollowLogs_Text_WrongKind, MSGBOX_DEFAULT
	goto HollowLogs_EventScript_CatcherPick

HollowLogs_EventScript_CatcherNotLocal:
	msgbox HollowLogs_Text_NotLocal, MSGBOX_DEFAULT
	goto HollowLogs_EventScript_CatcherPick

HollowLogs_EventScript_CatcherNoHelper:
	msgbox HollowLogs_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

HollowLogs_EventScript_CatcherBusy:
	msgbox HollowLogs_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

HollowLogs_EventScript_CatcherLater:
	msgbox HollowLogs_Text_Later, MSGBOX_DEFAULT
	release
	end

HollowLogs_EventScript_CatcherDone:
	msgbox HollowLogs_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a closed log: the helper steps up beside the player's place, carves it and steps back, and somebody moves in
HollowLogs_EventScript_Log::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, HollowLogs_EventScript_JustALog
	call RestorationTask_EventScript_HelperStepsUp
	playse SE_M_CUT
	delay 16
	playse SE_M_CUT
	delay 16
	playse SE_M_RAZOR_WIND2
	copyvar VAR_0x800B, VAR_0x8006
	callnative HollowLogs_CarveLog
	copyvar VAR_0x8007, VAR_RESULT
	waitse
	call RestorationTask_EventScript_HelperStepsBack
	switch VAR_0x800B
	case DIR_NORTH, HollowLogs_EventScript_FaceUp
	case DIR_SOUTH, HollowLogs_EventScript_FaceDown
	case DIR_WEST, HollowLogs_EventScript_FaceLeft
	case DIR_EAST, HollowLogs_EventScript_FaceRight
HollowLogs_EventScript_MovesIn:
	delay 30
	callnative HollowLogs_BufferNewcomer
	goto_if_eq VAR_0x8009, 0, HollowLogs_EventScript_Moved
	addobject VAR_0x8009
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message HollowLogs_Text_MovedIn
	waitmessage
	waitmoncry
	waitbuttonpress
HollowLogs_EventScript_Moved:
	goto_if_ne VAR_0x8007, 0, HollowLogs_EventScript_End
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	message HollowLogs_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_RESULT, 0, HollowLogs_EventScript_LastSpot
	call_if_ne VAR_RESULT, 0, HollowLogs_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, HollowLogs_EventScript_End
	goto RestorationTask_EventScript_MayFollow
HollowLogs_EventScript_End:
	closemessage
	releaseall
	end

HollowLogs_EventScript_FaceUp:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceUp
	waitmovement 0
	goto HollowLogs_EventScript_MovesIn

HollowLogs_EventScript_FaceDown:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceDown
	waitmovement 0
	goto HollowLogs_EventScript_MovesIn

HollowLogs_EventScript_FaceLeft:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceLeft
	waitmovement 0
	goto HollowLogs_EventScript_MovesIn

HollowLogs_EventScript_FaceRight:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceRight
	waitmovement 0
	goto HollowLogs_EventScript_MovesIn

HollowLogs_EventScript_LastSpot:
	message HollowLogs_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

HollowLogs_EventScript_SpotsLeft:
	message HollowLogs_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

HollowLogs_EventScript_JustALog:
	msgbox HollowLogs_Text_JustALog, MSGBOX_DEFAULT
	releaseall
	end

HollowLogs_EventScript_Newcomer::
	lock
	callnative HollowLogs_BufferSpokenTo
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message HollowLogs_Text_AtHome
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	release
	end

HollowLogs_Text_NoHelper:
	.string "These logs have been lying here for\n"
	.string "years, and nobody can live in them.\p"
	.string "A BUG Pokémon with a good blade could\n"
	.string "carve them hollow, but it has to be\l"
	.string "one that was caught in the forest.\p"
	.string "Forest Pokémon know their wood.$"

HollowLogs_Text_WillYouHelp:
	.string "These logs have been lying here for\n"
	.string "years, and nobody can live in them.\p"
	.string "You have a forest BUG Pokémon that\n"
	.string "can carve wood!\p"
	.string "Will you help me turn these logs into\n"
	.string "homes?$"

HollowLogs_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

HollowLogs_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

HollowLogs_Text_NotAble:
	.string "That one can't work right now.$"

HollowLogs_Text_WrongKind:
	.string "{STR_VAR_1} isn't the kind to carve\n"
	.string "wood.$"

HollowLogs_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught in the forest.\n"
	.string "It doesn't know this wood.$"

HollowLogs_Text_HowTo:
	.string "Have {STR_VAR_1} carve a hollow in\n"
	.string "every log. Somebody will move in!$"

HollowLogs_Text_Later:
	.string "I'll be here, looking under bark.$"

HollowLogs_Text_Done:
	.string "Every log has somebody living in it!\p"
	.string "And there's more rustling in the\n"
	.string "bushes than I've ever heard.$"

HollowLogs_Text_JustALog:
	.string "It's a fallen log. The wood is much\n"
	.string "too hard to live in.$"

HollowLogs_Text_MovedIn:
	.string "A wild {STR_VAR_2} moved in!$"

HollowLogs_Text_AtHome:
	.string "{STR_VAR_2} looks right at home.$"

HollowLogs_Text_Restored:
	.string "Every log is a home now! More wild\n"
	.string "Pokémon are coming back here.$"

HollowLogs_Text_SpotsLeft:
	.string "Forests still waiting for new homes\n"
	.string "in this region: {STR_VAR_2}$"

HollowLogs_Text_LastSpot:
	.string "That was the last one. Every forest in\n"
	.string "the region is full of life again!$"

HollowLogs_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"


@ T4, the overgrown meadow. The map of a grassland spot sets VAR_MEADOW_CORNER and VAR_MEADOW_SIZE when it is loaded, goes to
@ Meadow_EventScript_OnLoad, and has one person with Meadow_EventScript_Picnicker.
@ The words are Claude's draft.
Meadow_EventScript_OnLoad::
	callnative Meadow_OnLoad
	end

Meadow_EventScript_Picnicker::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Meadow_EventScript_PicnickerDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Meadow_EventScript_PicnickerBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Meadow_EventScript_PicnickerStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Meadow_EventScript_PicnickerNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Meadow_EventScript_PicnickerHelperGone
	msgbox Meadow_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Meadow_EventScript_PicnickerLater
Meadow_EventScript_PicnickerPick:
	msgbox Meadow_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Meadow_EventScript_PicnickerLater
	case HELPER_NOT_ABLE, Meadow_EventScript_PicnickerNotAble
	case HELPER_WRONG_KIND, Meadow_EventScript_PicnickerWrongKind
	case HELPER_NOT_LOCAL, Meadow_EventScript_PicnickerNotLocal
Meadow_EventScript_PicnickerStarted:
	msgbox Meadow_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Meadow_EventScript_PicnickerHelperGone:
	msgbox Meadow_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Meadow_EventScript_PicnickerLater
	goto Meadow_EventScript_PicnickerPick

Meadow_EventScript_PicnickerNotAble:
	msgbox Meadow_Text_NotAble, MSGBOX_DEFAULT
	goto Meadow_EventScript_PicnickerPick

Meadow_EventScript_PicnickerWrongKind:
	msgbox Meadow_Text_WrongKind, MSGBOX_DEFAULT
	goto Meadow_EventScript_PicnickerPick

Meadow_EventScript_PicnickerNotLocal:
	msgbox Meadow_Text_NotLocal, MSGBOX_DEFAULT
	goto Meadow_EventScript_PicnickerPick

Meadow_EventScript_PicnickerNoHelper:
	msgbox Meadow_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Meadow_EventScript_PicnickerBusy:
	msgbox Meadow_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Meadow_EventScript_PicnickerLater:
	msgbox Meadow_Text_Later, MSGBOX_DEFAULT
	release
	end

Meadow_EventScript_PicnickerDone:
	msgbox Meadow_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on the growth: the helper steps up beside the player's place, eats or burns the patch and steps back
Meadow_EventScript_Growth::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Meadow_EventScript_TooThick
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	callnative Meadow_DoesHelperBurn
	copyvar VAR_0x8007, VAR_RESULT
	call_if_eq VAR_0x8007, TRUE, Meadow_EventScript_Burn
	call_if_eq VAR_0x8007, FALSE, Meadow_EventScript_Graze
	copyvar VAR_RESULT, VAR_0x8007
	callnative Meadow_ClearPatch
	copyvar VAR_0x8007, VAR_RESULT
	waitse
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	goto_if_ne VAR_0x8007, 0, Meadow_EventScript_End
	delay 30
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	playse SE_M_MORNING_SUN
	callnative Meadow_DrawMeadow
	message Meadow_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_RESULT, 0, Meadow_EventScript_LastSpot
	call_if_ne VAR_RESULT, 0, Meadow_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Meadow_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Meadow_EventScript_End:
	closemessage
	releaseall
	end

Meadow_EventScript_Burn:
	playse SE_M_EMBER
	callnative Meadow_LightPatch
	delay 40
	playse SE_M_FLAME_WHEEL2
	delay 40
	return

Meadow_EventScript_Graze:
	playse SE_M_BITE
	delay 20
	playse SE_M_BITE
	delay 20
	playse SE_M_BITE
	delay 12
	return

Meadow_EventScript_FaceUp:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceUp
	waitmovement 0
	return

Meadow_EventScript_FaceDown:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceDown
	waitmovement 0
	return

Meadow_EventScript_FaceLeft:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceLeft
	waitmovement 0
	return

Meadow_EventScript_FaceRight:
	applymovement OBJ_EVENT_ID_PLAYER, Common_Movement_FaceRight
	waitmovement 0
	return

Meadow_EventScript_LastSpot:
	message Meadow_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Meadow_EventScript_SpotsLeft:
	message Meadow_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Meadow_EventScript_TooThick:
	msgbox Meadow_Text_TooThick, MSGBOX_DEFAULT
	releaseall
	end

Meadow_Text_NoHelper:
	.string "This was the best picnic meadow around,\n"
	.string "before the dry grass took over.\p"
	.string "Nothing else can grow under it.\p"
	.string "A Pokémon that grazes could eat it down.\n"
	.string "One that breathes fire could burn it off,\l"
	.string "one patch at a time.\p"
	.string "But it has to be one that was caught in\n"
	.string "the grassland. They know how it grows.$"

Meadow_Text_WillYouHelp:
	.string "This was the best picnic meadow around,\n"
	.string "before the dry grass took over.\p"
	.string "You have a grassland Pokémon that can\n"
	.string "clear it!\p"
	.string "Will you help me bring the meadow back?$"

Meadow_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Meadow_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Meadow_Text_NotAble:
	.string "That one can't work right now.$"

Meadow_Text_WrongKind:
	.string "{STR_VAR_1} doesn't graze, and it has\n"
	.string "no fire to burn with.$"

Meadow_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught in the grassland.\n"
	.string "It doesn't know how it grows.$"

Meadow_Text_HowTo:
	.string "Have {STR_VAR_1} clear the dry grass,\n"
	.string "patch by patch. Green will follow!$"

Meadow_Text_Later:
	.string "I'll be here. The sandwiches will keep.$"

Meadow_Text_Done:
	.string "Look at all the flowers!\p"
	.string "I brought a blanket, and I'm sharing it\n"
	.string "with more Pokémon every day.$"

Meadow_Text_TooThick:
	.string "The dry grass is taller than you are.\n"
	.string "There's no way through.$"

Meadow_Text_Restored:
	.string "The whole meadow can breathe again!\n"
	.string "Wild Pokémon are coming back here.$"

Meadow_Text_SpotsLeft:
	.string "Overgrown meadows still in this\n"
	.string "region: {STR_VAR_2}$"

Meadow_Text_LastSpot:
	.string "That was the last one. Every meadow in\n"
	.string "the region is green again!$"

Meadow_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

@ S1, the collapsed roost. The floor of a cave with one goes to Roost_OnTransition and Roost_EventScript_OnLoad, and has one person with
@ Roost_EventScript_Hiker and up to MAX_FLYERS with HollowLogs_EventScript_Newcomer.
@ The words are Claude's draft.
Roost_OnTransition::
	callnative Roost_SetFlyers
	end

Roost_EventScript_OnLoad::
	callnative Roost_OnLoad
	end

Roost_EventScript_Hiker::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Roost_EventScript_HikerDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Roost_EventScript_HikerBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Roost_EventScript_HikerStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Roost_EventScript_HikerNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Roost_EventScript_HikerHelperGone
	msgbox Roost_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Roost_EventScript_HikerLater
Roost_EventScript_HikerPick:
	msgbox Roost_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Roost_EventScript_HikerLater
	case HELPER_NOT_ABLE, Roost_EventScript_HikerNotAble
	case HELPER_WRONG_KIND, Roost_EventScript_HikerWrongKind
	case HELPER_NOT_LOCAL, Roost_EventScript_HikerNotLocal
Roost_EventScript_HikerStarted:
	msgbox Roost_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Roost_EventScript_HikerHelperGone:
	msgbox Roost_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Roost_EventScript_HikerLater
	goto Roost_EventScript_HikerPick

Roost_EventScript_HikerNotAble:
	msgbox Roost_Text_NotAble, MSGBOX_DEFAULT
	goto Roost_EventScript_HikerPick

Roost_EventScript_HikerWrongKind:
	msgbox Roost_Text_WrongKind, MSGBOX_DEFAULT
	goto Roost_EventScript_HikerPick

Roost_EventScript_HikerNotLocal:
	msgbox Roost_Text_NotLocal, MSGBOX_DEFAULT
	goto Roost_EventScript_HikerPick

Roost_EventScript_HikerNoHelper:
	msgbox Roost_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Roost_EventScript_HikerBusy:
	msgbox Roost_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Roost_EventScript_HikerLater:
	msgbox Roost_Text_Later, MSGBOX_DEFAULT
	release
	end

Roost_EventScript_HikerDone:
	msgbox Roost_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on the fallen rocks: the helper steps up beside the player's place, smashes the ones in front and steps back
Roost_EventScript_Rocks::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Roost_EventScript_WontBudge
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	playse SE_M_ROCK_THROW
	callnative Roost_SmashRocks
	copyvar VAR_0x8009, VAR_RESULT
	setvar VAR_0x8004, 2
	setvar VAR_0x8005, 0
	setvar VAR_0x8006, 6
	setvar VAR_0x8007, 3
	special ShakeCamera
	waitstate
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	goto_if_ne VAR_0x8009, 0, Roost_EventScript_End
	delay 30
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_FLY
	callnative Roost_ComeHome
	waitse
	delay 60
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message Roost_Text_Restored
	waitmessage
	waitmoncry
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Roost_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Roost_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Roost_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Roost_EventScript_End:
	closemessage
	releaseall
	end

Roost_EventScript_LastSpot:
	message Roost_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Roost_EventScript_SpotsLeft:
	message Roost_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Roost_EventScript_WontBudge:
	msgbox Roost_Text_WontBudge, MSGBOX_DEFAULT
	releaseall
	end

Roost_Text_NoHelper:
	.string "Every dusk they used to pour out of\n"
	.string "here, hundreds of wings at once.\p"
	.string "Then the ceiling came down and shut\n"
	.string "their roost.\p"
	.string "A strong Pokémon could smash a way\n"
	.string "through: ROCK, GROUND or FIGHTING.\p"
	.string "But it has to be one that was caught in\n"
	.string "a cave. They know which rock to hit.$"

Roost_Text_WillYouHelp:
	.string "Every dusk they used to pour out of\n"
	.string "here, hundreds of wings at once.\p"
	.string "Then the ceiling came down and shut\n"
	.string "their roost.\p"
	.string "You have a cave Pokémon that can\n"
	.string "smash rocks!\p"
	.string "Will you help me open it up again?$"

Roost_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Roost_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Roost_Text_NotAble:
	.string "That one can't work right now.$"

Roost_Text_WrongKind:
	.string "{STR_VAR_1} isn't the kind to smash\n"
	.string "rocks.$"

Roost_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught in a cave.\n"
	.string "It doesn't know which rock to hit.$"

Roost_Text_HowTo:
	.string "Have {STR_VAR_1} smash the rocks, one\n"
	.string "by one, until the way is clear!$"

Roost_Text_Later:
	.string "I'll be here, listening for wings.$"

Roost_Text_Done:
	.string "Did you see them under the light?\p"
	.string "They're home. I'm staying for dusk,\n"
	.string "and I brought a very wide hat.$"

Roost_Text_WontBudge:
	.string "The ceiling came down here.\n"
	.string "There's a draft between the rocks.$"

Roost_Text_Restored:
	.string "Daylight falls into the old roost, and\n"
	.string "the cave's flyers are coming home!$"

Roost_Text_SpotsLeft:
	.string "Caves with a roost still shut in this\n"
	.string "region: {STR_VAR_2}$"

Roost_Text_LastSpot:
	.string "That was the last one. Every cave in\n"
	.string "the region has its flyers back!$"

Roost_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

@ F2, the muddy lake. The map of a lake spot goes to Lake_OnTransition and Lake_EventScript_OnLoad, and has one person with
@ Lake_EventScript_Fisher and one with Lake_EventScript_Stirrer for each Pokemon that stirs up its mud.
@ The words are Claude's draft.
Lake_OnTransition::
	callnative Lake_SetStirrers
	end

Lake_EventScript_OnLoad::
	callnative Lake_OnLoad
	end

Lake_EventScript_Fisher::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Lake_EventScript_FisherDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Lake_EventScript_FisherBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Lake_EventScript_FisherStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Lake_EventScript_FisherNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Lake_EventScript_FisherHelperGone
	msgbox Lake_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Lake_EventScript_FisherLater
Lake_EventScript_FisherPick:
	msgbox Lake_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Lake_EventScript_FisherLater
	case HELPER_NOT_ABLE, Lake_EventScript_FisherNotAble
	case HELPER_WRONG_KIND, Lake_EventScript_FisherWrongKind
	case HELPER_NOT_LOCAL, Lake_EventScript_FisherNotLocal
Lake_EventScript_FisherStarted:
	msgbox Lake_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Lake_EventScript_FisherHelperGone:
	msgbox Lake_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Lake_EventScript_FisherLater
	goto Lake_EventScript_FisherPick

Lake_EventScript_FisherNotAble:
	msgbox Lake_Text_NotAble, MSGBOX_DEFAULT
	goto Lake_EventScript_FisherPick

Lake_EventScript_FisherWrongKind:
	msgbox Lake_Text_WrongKind, MSGBOX_DEFAULT
	goto Lake_EventScript_FisherPick

Lake_EventScript_FisherNotLocal:
	msgbox Lake_Text_NotLocal, MSGBOX_DEFAULT
	goto Lake_EventScript_FisherPick

Lake_EventScript_FisherNoHelper:
	msgbox Lake_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Lake_EventScript_FisherBusy:
	msgbox Lake_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Lake_EventScript_FisherLater:
	msgbox Lake_Text_Later, MSGBOX_DEFAULT
	release
	end

Lake_EventScript_FisherDone:
	msgbox Lake_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on the water with the helper there: it carries the player, whether it knows Surf or not
Lake_EventScript_Ride::
	lockall
	callnative RestorationTask_FindHelper
	msgbox Lake_Text_Ride, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Lake_EventScript_End
	callnative Lake_GetRide
	setfieldeffectargument 0, VAR_RESULT
	dofieldeffect FLDEFF_USE_SURF
	releaseall
	end

@ A on one that stirs up the mud: it swims off, away from the player
Lake_EventScript_Stirrer::
	lockall
	callnative HollowLogs_BufferSpokenTo
	callnative Lake_IsChasing
	goto_if_eq VAR_RESULT, FALSE, Lake_EventScript_Watch
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	callnative Lake_Startle
	goto_if_eq VAR_RESULT, 0, Lake_EventScript_Cornered
	goto_if_eq VAR_RESULT, 2, Lake_EventScript_Dives
	playse SE_PUDDLE
	waitmovement VAR_LAST_TALKED
Lake_EventScript_Stopped:
	copyobjectxytoperm VAR_LAST_TALKED
	callnative Lake_IsInNet
	goto_if_eq VAR_RESULT, FALSE, Lake_EventScript_End
	playse SE_M_WATERFALL
	delay 20
	removeobject VAR_LAST_TALKED
	callnative Lake_Draw
	message Lake_Text_InNet
	waitmessage
	waitbuttonpress
	callnative Lake_CountStirrers
	goto_if_ne VAR_RESULT, 0, Lake_EventScript_End
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	playse SE_M_MORNING_SUN
	callnative Lake_Draw
	message Lake_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_RESULT, 0, Lake_EventScript_LastSpot
	call_if_ne VAR_RESULT, 0, Lake_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Lake_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Lake_EventScript_End:
	closemessage
	releaseall
	end

@ No water ahead: it goes down, under the player, and comes up behind them
Lake_EventScript_Dives:
	call Lake_EventScript_DiveUnder
	goto Lake_EventScript_Stopped

Lake_EventScript_DiveUnder:
	playse SE_M_DIVE
	applymovement VAR_LAST_TALKED, Lake_Movement_Dive
	waitmovement 0
	callnative Lake_ComeUp
	playse SE_PUDDLE
	applymovement VAR_LAST_TALKED, Lake_Movement_ComeUp
	waitmovement 0
	return

Lake_Movement_Dive:
	set_invisible
	delay_16
	delay_16
	step_end

Lake_Movement_ComeUp:
	set_visible
	delay_8
	step_end

Lake_EventScript_Cornered:
	waitmoncry
	msgbox Lake_Text_Cornered, MSGBOX_DEFAULT
	releaseall
	end

Lake_EventScript_Watch:
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message Lake_Text_StirsMud
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	releaseall
	end

Lake_EventScript_LastSpot:
	message Lake_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Lake_EventScript_SpotsLeft:
	message Lake_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Lake_Text_NoHelper:
	.string "You used to see the bottom of this\n"
	.string "lake. Now it's all mud and bubbles.\p"
	.string "Somebody down there keeps digging.\n"
	.string "I set up a net, but they stay clear\l"
	.string "of the shore.\p"
	.string "A Pokémon that can carry you over the\n"
	.string "water could chase them in.\p"
	.string "But it has to be one that was caught at\n"
	.string "a lake. They know these waters.$"

Lake_Text_WillYouHelp:
	.string "You used to see the bottom of this\n"
	.string "lake. Now it's all mud and bubbles.\p"
	.string "You have a lake Pokémon that can carry\n"
	.string "you over the water!\p"
	.string "Will you help me clear the lake?$"

Lake_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Lake_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Lake_Text_NotAble:
	.string "That one can't work right now.$"

Lake_Text_WrongKind:
	.string "{STR_VAR_1} can't carry you over the\n"
	.string "water.$"

Lake_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught at a lake.\n"
	.string "It doesn't know these waters.$"

Lake_Text_HowTo:
	.string "Ride out on {STR_VAR_1} and startle\n"
	.string "the ones in the mud. They swim straight\l"
	.string "away from you.\p"
	.string "Come at them from the far side, and\n"
	.string "chase them into my net!\p"
	.string "I'll take them to a mud pond, where\n"
	.string "they can dig all day.$"

Lake_Text_Later:
	.string "I'll be here, not catching anything.$"

Lake_Text_Done:
	.string "Look, you can see right to the bottom!\p"
	.string "And the diggers love their mud pond.\n"
	.string "Everybody has a place.$"

Lake_Text_Ride:
	.string "Ride out on {STR_VAR_1}?$"

Lake_Text_StirsMud:
	.string "{STR_VAR_2} is stirring up the mud.$"

Lake_Text_Cornered:
	.string "{STR_VAR_2} has nowhere to go!\n"
	.string "Try it from another side.$"

Lake_Text_InNet:
	.string "{STR_VAR_2} swam into the net!\n"
	.string "Its part of the lake clears up.$"

Lake_Text_Restored:
	.string "The whole lake is clear again! More\n"
	.string "wild Pokémon are coming back here.$"

Lake_Text_SpotsLeft:
	.string "Lakes still full of mud in this\n"
	.string "region: {STR_VAR_2}$"

Lake_Text_LastSpot:
	.string "That was the last one. Every lake in\n"
	.string "the region is clear again!$"

Lake_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

@ M1, the bitten reef. The map of a coastal sea spot goes to Reef_OnTransition and Reef_EventScript_OnLoad, and has one person with
@ Reef_EventScript_Sailor, one with Reef_EventScript_Raider for each gap, and one with HollowLogs_EventScript_Newcomer in it for its builder.
@ The way out is Lake_EventScript_Ride. The words are Claude's draft.
Reef_OnTransition::
	callnative Reef_SetPeople
	end

Reef_EventScript_OnLoad::
	callnative Reef_OnLoad
	end

Reef_EventScript_Sailor::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Reef_EventScript_SailorDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Reef_EventScript_SailorBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Reef_EventScript_SailorStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Reef_EventScript_SailorNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Reef_EventScript_SailorHelperGone
	msgbox Reef_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Reef_EventScript_SailorLater
Reef_EventScript_SailorPick:
	msgbox Reef_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Reef_EventScript_SailorLater
	case HELPER_NOT_ABLE, Reef_EventScript_SailorNotAble
	case HELPER_WRONG_KIND, Reef_EventScript_SailorWrongKind
	case HELPER_NOT_LOCAL, Reef_EventScript_SailorNotLocal
Reef_EventScript_SailorStarted:
	msgbox Reef_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Reef_EventScript_SailorHelperGone:
	msgbox Reef_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Reef_EventScript_SailorLater
	goto Reef_EventScript_SailorPick

Reef_EventScript_SailorNotAble:
	msgbox Reef_Text_NotAble, MSGBOX_DEFAULT
	goto Reef_EventScript_SailorPick

Reef_EventScript_SailorWrongKind:
	msgbox Reef_Text_WrongKind, MSGBOX_DEFAULT
	goto Reef_EventScript_SailorPick

Reef_EventScript_SailorNotLocal:
	msgbox Reef_Text_NotLocal, MSGBOX_DEFAULT
	goto Reef_EventScript_SailorPick

Reef_EventScript_SailorNoHelper:
	msgbox Reef_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Reef_EventScript_SailorBusy:
	msgbox Reef_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Reef_EventScript_SailorLater:
	msgbox Reef_Text_Later, MSGBOX_DEFAULT
	release
	end

Reef_EventScript_SailorDone:
	msgbox Reef_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a raider: it swims off, away from the player. Off the coral it is gone for good
Reef_EventScript_Raider::
	lockall
	callnative HollowLogs_BufferSpokenTo
	callnative Lake_IsChasing
	goto_if_eq VAR_RESULT, FALSE, Reef_EventScript_Watch
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	callnative Lake_Startle
	goto_if_eq VAR_RESULT, 0, Lake_EventScript_Cornered
	goto_if_eq VAR_RESULT, 2, Reef_EventScript_Dives
	playse SE_PUDDLE
	waitmovement VAR_LAST_TALKED
Reef_EventScript_Stopped:
	copyobjectxytoperm VAR_LAST_TALKED
	callnative Reef_IsOffCoral
	goto_if_eq VAR_RESULT, FALSE, Lake_EventScript_End
	playse SE_M_DIVE
	removeobject VAR_LAST_TALKED
	message Reef_Text_DrivenOff
	waitmessage
	waitbuttonpress
	playse SE_M_MORNING_SUN
	callnative Reef_FillGap
	delay 40
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message Reef_Text_MovedIn
	waitmessage
	waitmoncry
	waitbuttonpress
	callnative Reef_CountRaiders
	goto_if_ne VAR_RESULT, 0, Lake_EventScript_End
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	message Reef_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_RESULT, 0, Reef_EventScript_LastSpot
	call_if_ne VAR_RESULT, 0, Reef_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Lake_EventScript_End
	goto RestorationTask_EventScript_MayFollow

Reef_EventScript_Dives:
	call Lake_EventScript_DiveUnder
	goto Reef_EventScript_Stopped

Reef_EventScript_Watch:
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message Reef_Text_Eats
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	releaseall
	end

Reef_EventScript_LastSpot:
	message Reef_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Reef_EventScript_SpotsLeft:
	message Reef_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Reef_Text_NoHelper:
	.string "There's a coral reef out there. Most of\n"
	.string "it, anyway.\p"
	.string "Raiders keep eating holes in it, faster\n"
	.string "than it can grow.\p"
	.string "A Pokémon that can carry you over the\n"
	.string "water could chase them off.\p"
	.string "But it has to be one that was caught by\n"
	.string "the sea. They know the reef.$"

Reef_Text_WillYouHelp:
	.string "There's a coral reef out there. Most of\n"
	.string "it, anyway.\p"
	.string "You have a Pokémon from this coast that\n"
	.string "can carry you over the water!\p"
	.string "Will you help me save the reef?$"

Reef_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Reef_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Reef_Text_NotAble:
	.string "That one can't work right now.$"

Reef_Text_WrongKind:
	.string "{STR_VAR_1} can't carry you over the\n"
	.string "water.$"

Reef_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught by the sea.\n"
	.string "It doesn't know the reef.$"

Reef_Text_HowTo:
	.string "Ride out on {STR_VAR_1} and startle\n"
	.string "the raiders. They swim straight away\l"
	.string "from you.\p"
	.string "Chase each one off the coral, and the\n"
	.string "reef will do the rest!$"

Reef_Text_Later:
	.string "I'll be here, counting corals. It goes\n"
	.string "faster every day.$"

Reef_Text_Done:
	.string "There isn't a gap left in it!\p"
	.string "I lost count of the corals today.\n"
	.string "Best day I've ever had.$"

Reef_Text_Eats:
	.string "{STR_VAR_2} is nibbling on the coral.$"

Reef_Text_DrivenOff:
	.string "{STR_VAR_2} gave up on the reef, and swam\n"
	.string "off to look for a snack at sea!$"

Reef_Text_MovedIn:
	.string "New coral fills the gap!\n"
	.string "A wild {STR_VAR_2} settles in it.$"

Reef_Text_Restored:
	.string "The whole reef is growing again! More\n"
	.string "wild Pokémon are coming back here.$"

Reef_Text_SpotsLeft:
	.string "Reefs still under attack in this\n"
	.string "region: {STR_VAR_2}$"

Reef_Text_LastSpot:
	.string "That was the last one. Every reef in\n"
	.string "the region is whole again!$"

Reef_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

@ The job lot (T7): its map goes to Job_OnTransition and Job_OnLoad after setting VAR_LOT_CORNER and VAR_LOT_SIZE, has one person with
@ Job_EventScript_Foreman, and Job_EventScript_Leave where its path ends. A lot is Depaving_EventScript_Pavement and _Soil, as in a town.
@ The words are Claude's draft.
Job_OnTransition::
	callnative Job_NewShape
	end

Job_EventScript_Leave::
	lockall
	callnative Job_Leave
	waitstate
	releaseall
	end

Job_EventScript_Foreman::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Job_EventScript_Busy
	goto_if_eq VAR_RESULT, TASK_DONE, Job_EventScript_Again
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Job_EventScript_Started
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Job_EventScript_NoHelper
	msgbox Job_Text_WantAJob, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Job_EventScript_Later
Job_EventScript_Pick:
	msgbox Depaving_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Job_EventScript_Later
	case HELPER_NOT_ABLE, Job_EventScript_NotAble
	case HELPER_WRONG_KIND, Job_EventScript_WrongKind
	case HELPER_NOT_LOCAL, Job_EventScript_NotLocal
Job_EventScript_Started:
	msgbox Depaving_Text_HowTo, MSGBOX_DEFAULT
	release
	end

@ The lot is paved over again out of sight
Job_EventScript_Again:
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Job_EventScript_NoHelper
	msgbox Job_Text_Another, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Job_EventScript_Later
	closemessage
	fadescreenswapbuffers FADE_TO_BLACK
	callnative Job_NewShape
	callnative Job_Redraw
	delay 30
	fadescreenswapbuffers FADE_FROM_BLACK
	goto Job_EventScript_Pick

Job_EventScript_NotAble:
	msgbox Depaving_Text_NotAble, MSGBOX_DEFAULT
	goto Job_EventScript_Pick

Job_EventScript_WrongKind:
	msgbox Depaving_Text_WrongKind, MSGBOX_DEFAULT
	goto Job_EventScript_Pick

Job_EventScript_NotLocal:
	msgbox Depaving_Text_NotLocal, MSGBOX_DEFAULT
	goto Job_EventScript_Pick

Job_EventScript_NoHelper:
	msgbox Job_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Job_EventScript_Busy:
	msgbox Job_Text_Busy, MSGBOX_DEFAULT
	release
	end

Job_EventScript_Later:
	msgbox Job_Text_Later, MSGBOX_DEFAULT
	release
	end

@ From Depaving_EventScript_Soil, for the last square
Job_EventScript_Paid:
	callnative Job_Finish
	msgbox Job_Text_Paid, MSGBOX_DEFAULT
	giveitem VAR_0x800A
	closemessage
	callnative Job_RewardHelper
	goto_if_eq VAR_RESULT, TRUE, RestorationTask_EventScript_MayFollow
	releaseall
	end

Job_Text_ComeAlong:
	.string "There's always another empty lot in\n"
	.string "some city. They pay for those!\p"
	.string "Would you like to see one?$"

Job_Text_WantAJob:
	.string "Welcome to the job! The city wants\n"
	.string "this lot green again.\p"
	.string "You keep whatever turns up under the\n"
	.string "pavement. Want to start?$"

Job_Text_Another:
	.string "Good work! I have another one just\n"
	.string "like it. Well, not just like it.\p"
	.string "Want to do that one, too?$"

Job_Text_NoHelper:
	.string "This is work for a Pokémon that can\n"
	.string "smash rock, and that was caught in\l"
	.string "the city. Bring one along!$"

Job_Text_Busy:
	.string "You're helping somebody else right\n"
	.string "now. Finish that first. The lots\l"
	.string "aren't going anywhere!$"

Job_Text_Later:
	.string "Take your time. Follow the path when\n"
	.string "you want to go back.$"

Job_Text_Paid:
	.string "The whole lot is planted!\n"
	.string "Look what was under the pavement!$"

@ S2, the scrap. The map of a mine's spot goes to Scrap_OnTransition and Scrap_EventScript_OnLoad, and has one person with Scrap_EventScript_Miner, heaps
@ with Scrap_EventScript_Heap, and the scrap eaters, who are newcomers. The words are Claude's draft.
Scrap_OnTransition::
	callnative Scrap_SetPeople
	end

Scrap_EventScript_OnLoad::
	callnative Scrap_OnLoad
	end

Scrap_EventScript_Miner::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Scrap_EventScript_MinerDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Scrap_EventScript_MinerBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Scrap_EventScript_MinerStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Scrap_EventScript_MinerNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Scrap_EventScript_MinerHelperGone
	msgbox Scrap_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Scrap_EventScript_MinerLater
Scrap_EventScript_MinerPick:
	msgbox Scrap_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Scrap_EventScript_MinerLater
	case HELPER_NOT_ABLE, Scrap_EventScript_MinerNotAble
	case HELPER_WRONG_KIND, Scrap_EventScript_MinerWrongKind
	case HELPER_NOT_LOCAL, Scrap_EventScript_MinerNotLocal
Scrap_EventScript_MinerStarted:
	msgbox Scrap_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Scrap_EventScript_MinerHelperGone:
	msgbox Scrap_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Scrap_EventScript_MinerLater
	goto Scrap_EventScript_MinerPick

Scrap_EventScript_MinerNotAble:
	msgbox Scrap_Text_NotAble, MSGBOX_DEFAULT
	goto Scrap_EventScript_MinerPick

Scrap_EventScript_MinerWrongKind:
	msgbox Scrap_Text_WrongKind, MSGBOX_DEFAULT
	goto Scrap_EventScript_MinerPick

Scrap_EventScript_MinerNotLocal:
	msgbox Scrap_Text_NotLocal, MSGBOX_DEFAULT
	goto Scrap_EventScript_MinerPick

Scrap_EventScript_MinerNoHelper:
	msgbox Scrap_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Scrap_EventScript_MinerBusy:
	msgbox Scrap_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Scrap_EventScript_MinerLater:
	msgbox Scrap_Text_Later, MSGBOX_DEFAULT
	release
	end

Scrap_EventScript_MinerDone:
	msgbox Scrap_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a heap: the helper steps up beside the player's place, shoves it and steps back
Scrap_EventScript_Heap::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Scrap_EventScript_TooHeavy
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	callnative Scrap_Shove
	copyvar VAR_0x8009, VAR_RESULT
	call_if_eq VAR_0x8009, TRUE, Scrap_EventScript_Slides
	call_if_eq VAR_0x8009, FALSE, Scrap_EventScript_Stuck
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	goto_if_eq VAR_0x8009, FALSE, Scrap_EventScript_NoRoom
	callnative Scrap_IsInPit
	goto_if_eq VAR_RESULT, FALSE, Scrap_EventScript_End
	playse SE_BANG
	removeobject VAR_LAST_TALKED
	callnative Scrap_Draw
	delay 20
	callnative Scrap_CountHeaps
	goto_if_ne VAR_RESULT, 0, Scrap_EventScript_MoreLeft
	message Scrap_Text_AllIn
	waitmessage
	waitbuttonpress
	closemessage
	callnative Scrap_EatersCome
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	waitmoncry
	message Scrap_Text_EatersCome
	waitmessage
	waitbuttonpress
	closemessage
	setvar VAR_0x8007, 2
	call Scrap_EventScript_Bite
	setvar VAR_0x8007, 1
	call Scrap_EventScript_Bite
	setvar VAR_0x8007, 0
	call Scrap_EventScript_Bite
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	callnative Scrap_Draw
	message Scrap_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Scrap_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Scrap_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Scrap_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Scrap_EventScript_End:
	closemessage
	releaseall
	end

Scrap_EventScript_Slides:
	playse SE_M_STRENGTH
	waitmovement VAR_LAST_TALKED
	copyobjectxytoperm VAR_LAST_TALKED
	return

Scrap_EventScript_Stuck:
	playse SE_WALL_HIT
	delay 16
	return

Scrap_EventScript_NoRoom:
	msgbox Scrap_Text_NoRoom, MSGBOX_DEFAULT
	releaseall
	end

Scrap_EventScript_MoreLeft:
	msgbox Scrap_Text_InPit, MSGBOX_DEFAULT
	releaseall
	end

Scrap_EventScript_TooHeavy:
	msgbox Scrap_Text_TooHeavy, MSGBOX_DEFAULT
	releaseall
	end

Scrap_EventScript_Bite:
	playse SE_M_BITE
	callnative Scrap_Draw
	delay 40
	return

Scrap_EventScript_LastSpot:
	message Scrap_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Scrap_EventScript_SpotsLeft:
	message Scrap_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Scrap_Text_NoHelper:
	.string "They closed this mine and left all\n"
	.string "the scrap behind.\p"
	.string "There are Pokémon that would eat it\n"
	.string "up, but they won't look for it in\l"
	.string "bits and pieces.\p"
	.string "A ROCK or STEEL Pokémon could shove\n"
	.string "it all into the old scrap pit.\p"
	.string "But it has to be one that was caught in\n"
	.string "a mine. They know these floors.$"

Scrap_Text_WillYouHelp:
	.string "They closed this mine and left all\n"
	.string "the scrap behind.\p"
	.string "There are Pokémon that would eat it\n"
	.string "up, but they won't look for it in\l"
	.string "bits and pieces.\p"
	.string "You have a mine Pokémon that can\n"
	.string "shove heavy things!\p"
	.string "Will you help me gather the scrap?$"

Scrap_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Scrap_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Scrap_Text_NotAble:
	.string "That one can't work right now.$"

Scrap_Text_WrongKind:
	.string "{STR_VAR_1} isn't the kind to shove\n"
	.string "scrap.$"

Scrap_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught in a mine.\n"
	.string "It doesn't know these floors.$"

Scrap_Text_HowTo:
	.string "Stand behind a heap, and\n"
	.string "{STR_VAR_1} will shove it straight\l"
	.string "away from you.\p"
	.string "Get all three into the iron pit!\p"
	.string "If they jam, go out and come back.\n"
	.string "I'll put the loose ones back.$"

Scrap_Text_Later:
	.string "I'll be here, picking up screws.$"

Scrap_Text_Done:
	.string "Not a screw left! They even licked\n"
	.string "the floor.\p"
	.string "I'm keeping this bolt, though.\n"
	.string "Don't tell them.$"

Scrap_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

Scrap_Text_TooHeavy:
	.string "It's a heap of old scrap, too heavy\n"
	.string "to move by hand.$"

Scrap_Text_NoRoom:
	.string "There's no room for it that way.\n"
	.string "Try it from another side.$"

Scrap_Text_InPit:
	.string "The heap crashed into the pit!\n"
	.string "Its litter went with it.$"

Scrap_Text_AllIn:
	.string "All the scrap is in the pit!\p"
	.string "Something in the dark can smell it…$"

Scrap_Text_EatersCome:
	.string "{STR_VAR_2} came to eat!$"

Scrap_Text_Restored:
	.string "The whole mine is clean! More wild\n"
	.string "Pokémon are coming back here.$"

Scrap_Text_SpotsLeft:
	.string "Mines still full of scrap in this\n"
	.string "region: {STR_VAR_2}$"

Scrap_Text_LastSpot:
	.string "That was the last one. Every mine in\n"
	.string "the region is clean again!$"

@ SF2, the murk. The floor of a sewer's spot goes to Murk_OnTransition and Murk_EventScript_OnLoad, and has one person with Murk_EventScript_Worker and
@ junk with Murk_EventScript_Junk. The words are Claude's draft.
Murk_OnTransition::
	callnative Murk_SetJunk
	end

Murk_EventScript_OnLoad::
	callnative Murk_OnLoad
	end

Murk_EventScript_Worker::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Murk_EventScript_WorkerDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Murk_EventScript_WorkerBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Murk_EventScript_WorkerStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Murk_EventScript_WorkerNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Murk_EventScript_WorkerHelperGone
	msgbox Murk_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Murk_EventScript_WorkerLater
Murk_EventScript_WorkerPick:
	msgbox Murk_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Murk_EventScript_WorkerLater
	case HELPER_NOT_ABLE, Murk_EventScript_WorkerNotAble
	case HELPER_WRONG_KIND, Murk_EventScript_WorkerWrongKind
	case HELPER_NOT_LOCAL, Murk_EventScript_WorkerNotLocal
Murk_EventScript_WorkerStarted:
	msgbox Murk_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Murk_EventScript_WorkerHelperGone:
	msgbox Murk_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Murk_EventScript_WorkerLater
	goto Murk_EventScript_WorkerPick

Murk_EventScript_WorkerNotAble:
	msgbox Murk_Text_NotAble, MSGBOX_DEFAULT
	goto Murk_EventScript_WorkerPick

Murk_EventScript_WorkerWrongKind:
	msgbox Murk_Text_WrongKind, MSGBOX_DEFAULT
	goto Murk_EventScript_WorkerPick

Murk_EventScript_WorkerNotLocal:
	msgbox Murk_Text_NotLocal, MSGBOX_DEFAULT
	goto Murk_EventScript_WorkerPick

Murk_EventScript_WorkerNoHelper:
	msgbox Murk_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Murk_EventScript_WorkerBusy:
	msgbox Murk_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Murk_EventScript_WorkerLater:
	msgbox Murk_Text_Later, MSGBOX_DEFAULT
	release
	end

Murk_EventScript_WorkerDone:
	msgbox Murk_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on the murk: the helper steps up beside the player's place, soaks up the patch in front and steps back
Murk_EventScript_Murk::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Murk_EventScript_TooDeep
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	playse SE_M_WHIRLPOOL
	delay 30
	callnative Murk_SoakUp
	waitse
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
Murk_EventScript_End:
	closemessage
	releaseall
	end

Murk_EventScript_TooDeep:
	msgbox Murk_Text_TooDeep, MSGBOX_DEFAULT
	releaseall
	end

@ A on junk that is stuck no more: the player pulls it out
Murk_EventScript_Junk::
	lockall
	callnative Murk_PullOut
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_STRENGTH
	removeobject VAR_LAST_TALKED
	switch VAR_0x8009
	case 0, Murk_EventScript_Tyre
	case 1, Murk_EventScript_Can
	message Murk_Text_Boot
	goto Murk_EventScript_Pulled
Murk_EventScript_Tyre:
	message Murk_Text_Tyre
	goto Murk_EventScript_Pulled
Murk_EventScript_Can:
	message Murk_Text_Can
Murk_EventScript_Pulled:
	waitmessage
	waitbuttonpress
	goto_if_ne VAR_0x8007, 0, Murk_EventScript_End
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Murk_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Murk_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Murk_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Murk_EventScript_End
	goto RestorationTask_EventScript_MayFollow

Murk_EventScript_LastSpot:
	message Murk_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Murk_EventScript_SpotsLeft:
	message Murk_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Murk_Text_NoHelper:
	.string "This corridor has been clogged for\n"
	.string "years. You can smell why.\p"
	.string "I can't get to the junk through all\n"
	.string "that murk.\p"
	.string "A WATER or POISON Pokémon could soak\n"
	.string "it right up.\p"
	.string "But it has to be one that was caught\n"
	.string "down here. It takes a strong stomach.$"

Murk_Text_WillYouHelp:
	.string "This corridor has been clogged for\n"
	.string "years. You can smell why.\p"
	.string "You have a sewer Pokémon that could\n"
	.string "soak up the murk!\p"
	.string "Will you help me clean it out?$"

Murk_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Murk_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Murk_Text_NotAble:
	.string "That one can't work right now.$"

Murk_Text_WrongKind:
	.string "{STR_VAR_1} isn't the kind to soak\n"
	.string "up murk.$"

Murk_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught in a sewer.\n"
	.string "It won't touch that stuff.$"

Murk_Text_HowTo:
	.string "{STR_VAR_1} soaks up the murk, and\n"
	.string "you pull out the junk.\p"
	.string "Leave nothing behind, or it all\n"
	.string "clogs up again!$"

Murk_Text_Later:
	.string "I'll be here, breathing through my\n"
	.string "mouth.$"

Murk_Text_Done:
	.string "You can walk right through! And it\n"
	.string "smells of nothing at all.\p"
	.string "I never thought I'd miss nothing.$"

Murk_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

Murk_Text_TooDeep:
	.string "It's thick, green murk. Something is\n"
	.string "stuck in it.$"

Murk_Text_Tyre:
	.string "You pulled out an old tire!$"

Murk_Text_Can:
	.string "You pulled out a leaky paint can!$"

Murk_Text_Boot:
	.string "You pulled out a boot. Just the one.$"

Murk_Text_Restored:
	.string "The corridor is clear! More wild\n"
	.string "Pokémon are coming back here.$"

Murk_Text_SpotsLeft:
	.string "Sewers still clogged up in this\n"
	.string "region: {STR_VAR_2}$"

Murk_Text_LastSpot:
	.string "That was the last one. Every sewer in\n"
	.string "the region is clear again!$"

@ SM1, the silted channel. The floor of a sea cave's spot goes to Tide_OnTransition and, once it has set the vars of its channel and pool, to Tide_OnFloorLoad, and
@ has one person with Tide_EventScript_OldMan and plugs of sand with Tide_EventScript_Plug. The words are Claude's draft.
Tide_OnTransition::
	callnative Tide_SetPlugs
	end

Tide_OnFloorLoad::
	callnative Tide_OnLoad
	end

Tide_EventScript_OldMan::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Tide_EventScript_OldManDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Tide_EventScript_OldManBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Tide_EventScript_OldManStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Tide_EventScript_OldManNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Tide_EventScript_OldManHelperGone
	msgbox Tide_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Tide_EventScript_OldManLater
Tide_EventScript_OldManPick:
	msgbox Tide_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Tide_EventScript_OldManLater
	case HELPER_NOT_ABLE, Tide_EventScript_OldManNotAble
	case HELPER_WRONG_KIND, Tide_EventScript_OldManWrongKind
	case HELPER_NOT_LOCAL, Tide_EventScript_OldManNotLocal
Tide_EventScript_OldManStarted:
	msgbox Tide_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Tide_EventScript_OldManHelperGone:
	msgbox Tide_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Tide_EventScript_OldManLater
	goto Tide_EventScript_OldManPick

Tide_EventScript_OldManNotAble:
	msgbox Tide_Text_NotAble, MSGBOX_DEFAULT
	goto Tide_EventScript_OldManPick

Tide_EventScript_OldManWrongKind:
	msgbox Tide_Text_WrongKind, MSGBOX_DEFAULT
	goto Tide_EventScript_OldManPick

Tide_EventScript_OldManNotLocal:
	msgbox Tide_Text_NotLocal, MSGBOX_DEFAULT
	goto Tide_EventScript_OldManPick

Tide_EventScript_OldManNoHelper:
	msgbox Tide_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Tide_EventScript_OldManBusy:
	msgbox Tide_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Tide_EventScript_OldManLater:
	msgbox Tide_Text_Later, MSGBOX_DEFAULT
	release
	end

Tide_EventScript_OldManDone:
	msgbox Tide_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a plug: the helper steps up, digs it out and steps back, and the water comes as far as it can
Tide_EventScript_Plug::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Tide_EventScript_Packed
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	playse SE_M_DIG
	delay 40
	callnative Tide_DigOut
	removeobject VAR_LAST_TALKED
	waitse
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	callnative Tide_Flow
	goto_if_eq VAR_RESULT, FALSE, Tide_EventScript_End
	playse SE_M_SURF
Tide_EventScript_Flow:
	delay 3
	callnative Tide_Flow
	goto_if_eq VAR_RESULT, TRUE, Tide_EventScript_Flow
	callnative Tide_IsIn
	goto_if_eq VAR_RESULT, FALSE, Tide_EventScript_End
	delay 20
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Tide_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Tide_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Tide_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Tide_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Tide_EventScript_End:
	closemessage
	releaseall
	end

Tide_EventScript_Packed:
	msgbox Tide_Text_Packed, MSGBOX_DEFAULT
	releaseall
	end

Tide_EventScript_LastSpot:
	message Tide_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Tide_EventScript_SpotsLeft:
	message Tide_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Tide_Text_NoHelper:
	.string "The sea used to run in under this\n"
	.string "wall and fill the pool.\p"
	.string "Then sand plugged the channel, and\n"
	.string "the pool dried out.\p"
	.string "A WATER or GROUND Pokémon that knows\n"
	.string "how to DIG could open it again.\p"
	.string "But it has to be one that was caught\n"
	.string "in here. They know where the sea is.$"

Tide_Text_WillYouHelp:
	.string "The sea used to run in under this\n"
	.string "wall and fill the pool. Look at it!\p"
	.string "You have a sea cave Pokémon that\n"
	.string "could dig the channel open.\p"
	.string "Will you help the tide back in?$"

Tide_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Tide_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Tide_Text_NotAble:
	.string "That one can't work right now.$"

Tide_Text_WrongKind:
	.string "{STR_VAR_1} isn't the kind to dig\n"
	.string "in wet sand.$"

Tide_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught in a sea\n"
	.string "cave. It doesn't know this sand.$"

Tide_Text_HowTo:
	.string "{STR_VAR_1} can dig out the plugs of\n"
	.string "sand between here and the pool.\p"
	.string "The sea will do the rest. It's been\n"
	.string "waiting long enough.$"

Tide_Text_Later:
	.string "The tide waits for no one. It's\n"
	.string "making an exception for you.$"

Tide_Text_Done:
	.string "Listen to that! The tide comes and\n"
	.string "goes like it always did.$"

Tide_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

Tide_Text_Packed:
	.string "Sand is packed tight here. It\n"
	.string "plugs the channel.$"

Tide_Text_Restored:
	.string "The tide is back in the pool! More\n"
	.string "wild Pokémon are coming back here.$"

Tide_Text_SpotsLeft:
	.string "Sea caves still dry in this region:\n"
	.string "{STR_VAR_2}$"

Tide_Text_LastSpot:
	.string "That was the last one. The tide is\n"
	.string "back in every sea cave!$"

@ MT1, the littered bank. The map of a shoreline's spot goes to Shore_OnTransition and Shore_EventScript_OnLoad, and has one person with
@ Shore_EventScript_Tuber and heaps with Shore_EventScript_Heap. The words are Claude's draft.
Shore_OnTransition::
	callnative Shore_SetHeaps
	end

Shore_EventScript_OnLoad::
	callnative Shore_OnLoad
	end

Shore_EventScript_Tuber::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Shore_EventScript_TuberDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Shore_EventScript_TuberBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Shore_EventScript_TuberStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Shore_EventScript_TuberNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Shore_EventScript_TuberHelperGone
	msgbox Shore_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Shore_EventScript_TuberLater
Shore_EventScript_TuberPick:
	msgbox Shore_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Shore_EventScript_TuberLater
	case HELPER_NOT_ABLE, Shore_EventScript_TuberNotAble
	case HELPER_WRONG_KIND, Shore_EventScript_TuberWrongKind
	case HELPER_NOT_LOCAL, Shore_EventScript_TuberNotLocal
Shore_EventScript_TuberStarted:
	msgbox Shore_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Shore_EventScript_TuberHelperGone:
	msgbox Shore_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Shore_EventScript_TuberLater
	goto Shore_EventScript_TuberPick

Shore_EventScript_TuberNotAble:
	msgbox Shore_Text_NotAble, MSGBOX_DEFAULT
	goto Shore_EventScript_TuberPick

Shore_EventScript_TuberWrongKind:
	msgbox Shore_Text_WrongKind, MSGBOX_DEFAULT
	goto Shore_EventScript_TuberPick

Shore_EventScript_TuberNotLocal:
	msgbox Shore_Text_NotLocal, MSGBOX_DEFAULT
	goto Shore_EventScript_TuberPick

Shore_EventScript_TuberNoHelper:
	msgbox Shore_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Shore_EventScript_TuberBusy:
	msgbox Shore_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Shore_EventScript_TuberLater:
	msgbox Shore_Text_Later, MSGBOX_DEFAULT
	release
	end

Shore_EventScript_TuberDone:
	msgbox Shore_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a heap: the player hauls the trash off. A on what is buried under it: the helper steps up and digs
Shore_EventScript_Heap::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Shore_EventScript_Leave
	callnative Shore_GetHeap
	goto_if_eq VAR_RESULT, TRUE, Shore_EventScript_Dig
	playse SE_M_STRENGTH
	delay 16
	callnative Shore_HaulOff
	waitse
	goto_if_eq VAR_RESULT, TRUE, Shore_EventScript_Buried
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message Shore_Text_OnItsBack
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	goto Shore_EventScript_BackToTheWater

Shore_EventScript_Buried:
	msgbox Shore_Text_Buried, MSGBOX_DEFAULT
	releaseall
	end

Shore_EventScript_Leave:
	msgbox Shore_Text_Heap, MSGBOX_DEFAULT
	releaseall
	end

Shore_EventScript_Dig:
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	playse SE_M_DIG
	delay 40
	callnative Shore_DigOut
	waitse
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message Shore_Text_DugOut
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
Shore_EventScript_BackToTheWater:
	playse SE_M_JUMP_KICK
	callnative Shore_TurnOver
	copyvar VAR_0x8009, VAR_RESULT
	delay 24
	playse SE_LEDGE
	call_if_eq VAR_0x8009, DIR_NORTH, Shore_EventScript_JumpUp
	call_if_eq VAR_0x8009, DIR_SOUTH, Shore_EventScript_JumpDown
	call_if_eq VAR_0x8009, DIR_WEST, Shore_EventScript_JumpLeft
	call_if_eq VAR_0x8009, DIR_EAST, Shore_EventScript_JumpRight
	waitmovement VAR_LAST_TALKED
	playse SE_M_DIVE
	removeobject VAR_LAST_TALKED
	delay 20
	callnative Shore_SetFree
	goto_if_ne VAR_RESULT, 0, Shore_EventScript_End
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Shore_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Shore_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Shore_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Shore_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Shore_EventScript_End:
	closemessage
	releaseall
	end

Shore_EventScript_JumpUp:
	applymovement VAR_LAST_TALKED, Shore_Movement_JumpUp
	return
Shore_EventScript_JumpDown:
	applymovement VAR_LAST_TALKED, Shore_Movement_JumpDown
	return
Shore_EventScript_JumpLeft:
	applymovement VAR_LAST_TALKED, Shore_Movement_JumpLeft
	return
Shore_EventScript_JumpRight:
	applymovement VAR_LAST_TALKED, Shore_Movement_JumpRight
	return

Shore_Movement_JumpUp:
	jump_up
	step_end
Shore_Movement_JumpDown:
	jump_down
	step_end
Shore_Movement_JumpLeft:
	jump_left
	step_end
Shore_Movement_JumpRight:
	jump_right
	step_end

Shore_EventScript_LastSpot:
	message Shore_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Shore_EventScript_SpotsLeft:
	message Shore_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Shore_Text_NoHelper:
	.string "Look at all this trash! The water\n"
	.string "leaves more of it every week.\p"
	.string "And listen! Something is stuck under\n"
	.string "it.\p"
	.string "We need a GROUND Pokémon that knows\n"
	.string "how to DIG, for the buried ones.\p"
	.string "But it has to be one that was caught\n"
	.string "on this shore. It knows the bank.$"

Shore_Text_WillYouHelp:
	.string "Look at all this trash! And listen,\n"
	.string "something is stuck under it.\p"
	.string "You have a shore Pokémon that could\n"
	.string "dig the buried ones out.\p"
	.string "Will you help me clean this up?$"

Shore_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Shore_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Shore_Text_NotAble:
	.string "That one can't work right now.$"

Shore_Text_WrongKind:
	.string "{STR_VAR_1} isn't the kind to dig\n"
	.string "gently enough.$"

Shore_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught on a shore.\n"
	.string "It doesn't know this bank.$"

Shore_Text_HowTo:
	.string "You haul the trash off, and flip\n"
	.string "over whoever is stuck under it.\p"
	.string "{STR_VAR_1} can dig out the ones\n"
	.string "that are buried.$"

Shore_Text_Later:
	.string "I'll keep an ear on them. Please\n"
	.string "hurry.$"

Shore_Text_Done:
	.string "Clean as a whistle! They all made it\n"
	.string "back to the water, too.$"

Shore_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

Shore_Text_Heap:
	.string "Washed-up trash. Something is\n"
	.string "moving under it!$"

Shore_Text_OnItsBack:
	.string "{STR_VAR_2} is stuck on its back!$"

Shore_Text_Buried:
	.string "Something is buried under here.\n"
	.string "It needs digging out.$"

Shore_Text_DugOut:
	.string "It's {STR_VAR_2}!\n"
	.string "And it's stuck on its back.$"

Shore_Text_Restored:
	.string "The shore is clean! More wild\n"
	.string "Pokémon are coming back here.$"

Shore_Text_SpotsLeft:
	.string "Shorelines still littered in this\n"
	.string "region: {STR_VAR_2}$"

Shore_Text_LastSpot:
	.string "That was the last one. Every shore\n"
	.string "in the region is clean!$"

@ The river full of trash (F1)
River_OnTransition::
	callnative River_SetPiles
	end

River_EventScript_OnLoad::
	callnative River_OnLoad
	end

River_EventScript_Camper::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, River_EventScript_CamperDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, River_EventScript_CamperBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, River_EventScript_CamperStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, River_EventScript_CamperNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, River_EventScript_CamperHelperGone
	msgbox River_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, River_EventScript_CamperLater
River_EventScript_CamperPick:
	msgbox River_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, River_EventScript_CamperLater
	case HELPER_NOT_ABLE, River_EventScript_CamperNotAble
	case HELPER_WRONG_KIND, River_EventScript_CamperWrongKind
	case HELPER_NOT_LOCAL, River_EventScript_CamperNotLocal
River_EventScript_CamperStarted:
	msgbox River_Text_HowTo, MSGBOX_DEFAULT
	release
	end

River_EventScript_CamperHelperGone:
	msgbox River_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, River_EventScript_CamperLater
	goto River_EventScript_CamperPick

River_EventScript_CamperNotAble:
	msgbox River_Text_NotAble, MSGBOX_DEFAULT
	goto River_EventScript_CamperPick

River_EventScript_CamperWrongKind:
	msgbox River_Text_WrongKind, MSGBOX_DEFAULT
	goto River_EventScript_CamperPick

River_EventScript_CamperNotLocal:
	msgbox River_Text_NotLocal, MSGBOX_DEFAULT
	goto River_EventScript_CamperPick

River_EventScript_CamperNoHelper:
	msgbox River_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

River_EventScript_CamperBusy:
	msgbox River_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

River_EventScript_CamperLater:
	msgbox River_Text_Later, MSGBOX_DEFAULT
	release
	end

River_EventScript_CamperDone:
	msgbox River_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a pile, riding the helper: the player fishes it out. Somebody hides in the last one
River_EventScript_Pile::
	lockall
	callnative Lake_IsChasing
	goto_if_eq VAR_RESULT, FALSE, River_EventScript_Look
	callnative River_GetPile
	playse SE_M_STRENGTH
	delay 16
	goto_if_eq VAR_RESULT, TRUE, River_EventScript_Troublemaker
	callnative River_FishOut
	playse SE_PUDDLE
	msgbox River_Text_FishedOut, MSGBOX_DEFAULT
	releaseall
	end

River_EventScript_Look:
	msgbox River_Text_Pile, MSGBOX_DEFAULT
	releaseall
	end

River_EventScript_Troublemaker:
	msgbox River_Text_Growls, MSGBOX_DEFAULT
	callnative River_Troublemaker
	playse SE_M_DIVE
	playmoncry VAR_0x800A, CRY_MODE_ENCOUNTER
	message River_Text_Angry
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	dowildbattle
	callnative River_AfterBattle
	goto_if_eq VAR_RESULT, FALSE, River_EventScript_Hides
	playse SE_PUDDLE
	delay 20
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message River_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, River_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, River_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, River_EventScript_End
	goto RestorationTask_EventScript_MayFollow
River_EventScript_End:
	closemessage
	releaseall
	end

River_EventScript_Hides:
	msgbox River_Text_Hides, MSGBOX_DEFAULT
	releaseall
	end

River_EventScript_LastSpot:
	message River_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

River_EventScript_SpotsLeft:
	message River_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

River_Text_NoHelper:
	.string "We came here to swim, but look! Pots,\n"
	.string "crates, boxes… The river is a dump!\p"
	.string "We need a Pokémon that can carry you\n"
	.string "on the water with SURF.\p"
	.string "But it has to be one that was caught\n"
	.string "by this river. It knows the current.$"

River_Text_WillYouHelp:
	.string "We came here to swim, but look! Pots,\n"
	.string "crates, boxes… The river is a dump!\p"
	.string "You have a river Pokémon that could\n"
	.string "carry you out there.\p"
	.string "Will you help me clean this up?$"

River_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

River_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

River_Text_NotAble:
	.string "That one can't work right now.$"

River_Text_WrongKind:
	.string "{STR_VAR_1} can't carry anybody\n"
	.string "on the water.$"

River_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught by a river.\n"
	.string "It doesn't know the current.$"

River_Text_HowTo:
	.string "Ride out on {STR_VAR_1} and\n"
	.string "fish the trash out, pile by pile.\p"
	.string "And watch out! I heard something\n"
	.string "growling in there.$"

River_Text_Later:
	.string "I'm not swimming in that. I'll wait.$"

River_Text_Done:
	.string "Last one in is a rotten Exeggcute!$"

River_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

River_Text_Pile:
	.string "Trash is floating in the river.$"

River_Text_FishedOut:
	.string "You fished the trash out!\n"
	.string "Piles left: {STR_VAR_2}$"

River_Text_Growls:
	.string "This pile won't budge.\n"
	.string "Something in it is growling!$"

River_Text_Angry:
	.string "It's {STR_VAR_2}! And it won't\n"
	.string "give up its trash!$"

River_Text_Hides:
	.string "It went back to its trash and\n"
	.string "growls at you.$"

River_Text_Restored:
	.string "The river is clean again! More wild\n"
	.string "Pokémon are coming back here.$"

River_Text_SpotsLeft:
	.string "Rivers still full of trash in this\n"
	.string "region: {STR_VAR_2}$"

River_Text_LastSpot:
	.string "That was the last one. Every river\n"
	.string "in the region is clean!$"

@ The lost net in the open ocean (M2)
Ocean_OnTransition::
	callnative Ocean_SetTangled
	end

Ocean_EventScript_OnLoad::
	callnative Ocean_OnLoad
	end

Ocean_EventScript_Swimmer::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Ocean_EventScript_SwimmerDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Ocean_EventScript_SwimmerBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Ocean_EventScript_SwimmerStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Ocean_EventScript_SwimmerNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Ocean_EventScript_SwimmerHelperGone
	msgbox Ocean_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Ocean_EventScript_SwimmerLater
Ocean_EventScript_SwimmerPick:
	msgbox Ocean_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Ocean_EventScript_SwimmerLater
	case HELPER_NOT_ABLE, Ocean_EventScript_SwimmerNotAble
	case HELPER_WRONG_KIND, Ocean_EventScript_SwimmerWrongKind
	case HELPER_NOT_LOCAL, Ocean_EventScript_SwimmerNotLocal
Ocean_EventScript_SwimmerStarted:
	callnative Ocean_ChangeRide
	callnative RestorationTask_FindHelper
	msgbox Ocean_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Ocean_EventScript_SwimmerHelperGone:
	msgbox Ocean_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Ocean_EventScript_SwimmerLater
	goto Ocean_EventScript_SwimmerPick

Ocean_EventScript_SwimmerNotAble:
	msgbox Ocean_Text_NotAble, MSGBOX_DEFAULT
	goto Ocean_EventScript_SwimmerPick

Ocean_EventScript_SwimmerWrongKind:
	msgbox Ocean_Text_WrongKind, MSGBOX_DEFAULT
	goto Ocean_EventScript_SwimmerPick

Ocean_EventScript_SwimmerNotLocal:
	msgbox Ocean_Text_NotLocal, MSGBOX_DEFAULT
	goto Ocean_EventScript_SwimmerPick

Ocean_EventScript_SwimmerNoHelper:
	msgbox Ocean_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Ocean_EventScript_SwimmerBusy:
	msgbox Ocean_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Ocean_EventScript_SwimmerLater:
	msgbox Ocean_Text_Later, MSGBOX_DEFAULT
	release
	end

Ocean_EventScript_SwimmerDone:
	msgbox Ocean_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on the net, riding the helper: it bites through that part. The one in the middle goes last, and sets free who is in it
Ocean_EventScript_Net::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Ocean_EventScript_Look
	callnative Ocean_IsTight
	goto_if_eq VAR_RESULT, TRUE, Ocean_EventScript_Tight
	playse SE_M_BITE
	delay 16
	playse SE_M_BITE
	delay 16
	callnative Ocean_CutNet
	playse SE_PUDDLE
	goto_if_eq VAR_RESULT, TRUE, Ocean_EventScript_Free
	delay 16
	releaseall
	end

Ocean_EventScript_Look:
	msgbox Ocean_Text_Net, MSGBOX_DEFAULT
	releaseall
	end

Ocean_EventScript_Tight:
	msgbox Ocean_Text_Tight, MSGBOX_DEFAULT
	releaseall
	end

Ocean_EventScript_Free:
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message Ocean_Text_Free
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	callnative Ocean_SwimOff
	waitmovement VAR_LAST_TALKED
	playse SE_M_DIVE
	removeobject VAR_LAST_TALKED
	delay 20
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Ocean_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Ocean_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Ocean_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Ocean_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Ocean_EventScript_End:
	closemessage
	releaseall
	end

Ocean_EventScript_LastSpot:
	message Ocean_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Ocean_EventScript_SpotsLeft:
	message Ocean_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Ocean_Text_NoHelper:
	.string "A fishing net! Somebody lost it, and\n"
	.string "it caught a Pokémon.\p"
	.string "I tore at it until my arms gave out.\n"
	.string "It needs teeth or claws.\p"
	.string "Bring me a Pokémon that knows SURF\n"
	.string "and was caught in the open ocean.$"

Ocean_Text_WillYouHelp:
	.string "A fishing net! Somebody lost it, and\n"
	.string "it caught a Pokémon.\p"
	.string "You have an ocean Pokémon that could\n"
	.string "swim up and bite through the ropes.\p"
	.string "Will you help me cut it loose?$"

Ocean_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

Ocean_Text_HelperGone:
	.string "Your helper isn't with you.\p"
	.string "Would you like to pick another one?$"

Ocean_Text_NotAble:
	.string "That one can't work right now.$"

Ocean_Text_WrongKind:
	.string "{STR_VAR_1} can't carry anybody\n"
	.string "on the water.$"

Ocean_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught in the open\n"
	.string "ocean. The waves are too much for it.$"

Ocean_Text_HowTo:
	.string "Ride {STR_VAR_1} up to the net and\n"
	.string "have it bite through the ropes.\p"
	.string "Cut it from the outside in, so it\n"
	.string "doesn't pull tight in the middle!$"

Ocean_Text_Later:
	.string "I'll keep its head above water.$"

Ocean_Text_Done:
	.string "It waved a fin at me! At least, I\n"
	.string "think it was a wave.$"

Ocean_Text_BusyElsewhere:
	.string "I heard you're helping somebody else\n"
	.string "right now. Come back when it's done!$"

Ocean_Text_Net:
	.string "A big fishing net. Something is\n"
	.string "caught in it!$"

Ocean_Text_Tight:
	.string "The net is pulled tight here.\n"
	.string "Cut the rest of it first.$"

Ocean_Text_Free:
	.string "{STR_VAR_2} is free!$"

Ocean_Text_Restored:
	.string "The ocean is clear again! More wild\n"
	.string "Pokémon are coming back here.$"

Ocean_Text_SpotsLeft:
	.string "Lost nets still adrift in this\n"
	.string "region: {STR_VAR_2}$"

Ocean_Text_LastSpot:
	.string "That was the last one. The whole\n"
	.string "ocean is clear of nets!$"

@ The lost traps on the deep sea floor (M3). Nobody is down there to ask for help: the first trap starts the task
SeaFloor_OnTransition::
	callnative SeaFloor_SetTraps
	end

SeaFloor_EventScript_OnLoad::
	callnative SeaFloor_OnLoad
	end

SeaFloor_EventScript_Trap::
	lockall
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, SeaFloor_EventScript_Busy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, SeaFloor_EventScript_Open
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, SeaFloor_EventScript_NoHelper
	goto_if_ne VAR_TASK_STARTED, 0, SeaFloor_EventScript_HelperGone
	msgbox SeaFloor_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, SeaFloor_EventScript_End
SeaFloor_EventScript_Pick:
	msgbox SeaFloor_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, SeaFloor_EventScript_End
	case HELPER_NOT_ABLE, SeaFloor_EventScript_NotAble
	case HELPER_WRONG_KIND, SeaFloor_EventScript_WrongKind
	case HELPER_NOT_LOCAL, SeaFloor_EventScript_NotLocal
	callnative RestorationTask_FindHelper
	msgbox SeaFloor_Text_HowTo, MSGBOX_DEFAULT
SeaFloor_EventScript_End:
	closemessage
	releaseall
	end

SeaFloor_EventScript_HelperGone:
	msgbox SeaFloor_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, SeaFloor_EventScript_End
	goto SeaFloor_EventScript_Pick

SeaFloor_EventScript_NotAble:
	msgbox SeaFloor_Text_NotAble, MSGBOX_DEFAULT
	goto SeaFloor_EventScript_Pick

SeaFloor_EventScript_WrongKind:
	msgbox SeaFloor_Text_WrongKind, MSGBOX_DEFAULT
	goto SeaFloor_EventScript_Pick

SeaFloor_EventScript_NotLocal:
	msgbox SeaFloor_Text_NotLocal, MSGBOX_DEFAULT
	goto SeaFloor_EventScript_Pick

SeaFloor_EventScript_NoHelper:
	msgbox SeaFloor_Text_NoHelper, MSGBOX_DEFAULT
	releaseall
	end

SeaFloor_EventScript_Busy:
	msgbox SeaFloor_Text_BusyElsewhere, MSGBOX_DEFAULT
	releaseall
	end

@ A on the helper: it feels where the next trap is
SeaFloor_EventScript_AskHelper::
	lockall
	callnative RestorationTask_FindHelper
	callnative SeaFloor_FeelAround
	msgbox SeaFloor_Text_FeelsSomething, MSGBOX_DEFAULT
	releaseall
	end

@ A on a trap with the helper there: it wrenches the trap open
SeaFloor_EventScript_Open:
	playse SE_M_BITE
	delay 16
	playse SE_M_ROCK_THROW
	delay 16
	callnative SeaFloor_OpenTrap
	copyvar VAR_0x8007, VAR_RESULT
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message SeaFloor_Text_Free
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	callnative Ocean_SwimOff
	waitmovement VAR_LAST_TALKED
	playse SE_M_DIVE
	removeobject VAR_LAST_TALKED
	delay 16
	playse SE_M_MORNING_SUN
	callnative SeaFloor_Grow
	callnative SeaFloor_Settle
	waitstate
	callnative SeaFloor_StaySettled
	goto_if_eq VAR_0x8007, TRUE, SeaFloor_EventScript_Restored
	releaseall
	end

SeaFloor_EventScript_Restored:
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	message SeaFloor_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, SeaFloor_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, SeaFloor_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, SeaFloor_EventScript_End
	goto RestorationTask_EventScript_MayFollow

SeaFloor_EventScript_LastSpot:
	message SeaFloor_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

SeaFloor_EventScript_SpotsLeft:
	message SeaFloor_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

SeaFloor_Text_NoHelper:
	.string "An old trap, lost on the sea floor.\n"
	.string "Something is stuck inside!\p"
	.string "It has rusted shut. It would take a\n"
	.string "Pokémon that knows DIVE and was\l"
	.string "caught down here to open it.$"

SeaFloor_Text_WillYouHelp:
	.string "An old trap, lost on the sea floor.\n"
	.string "Something is stuck inside!\p"
	.string "It has rusted shut, but one of your\n"
	.string "deep sea Pokémon could wrench it\l"
	.string "open. Would you like to pick one?$"

SeaFloor_Text_WhoWillHelp:
	.string "Which Pokémon will help you?$"

SeaFloor_Text_HelperGone:
	.string "A trap, rusted shut. Your helper\n"
	.string "isn't with you.\p"
	.string "Would you like to pick another one?$"

SeaFloor_Text_NotAble:
	.string "That one can't work right now.$"

SeaFloor_Text_WrongKind:
	.string "{STR_VAR_1} can't swim along this\n"
	.string "far down.$"

SeaFloor_Text_NotLocal:
	.string "{STR_VAR_1} wasn't caught on the deep\n"
	.string "sea floor. It can't find its way in\l"
	.string "the dark.$"

SeaFloor_Text_HowTo:
	.string "{STR_VAR_1} swims at your side!\p"
	.string "More traps are lost out there in the\n"
	.string "dark. {STR_VAR_1} can feel where they\l"
	.string "are, so turn around and ask it.$"

SeaFloor_Text_BusyElsewhere:
	.string "An old trap, rusted shut. Something\n"
	.string "is stuck inside!\p"
	.string "You're in the middle of helping\n"
	.string "somewhere else. Finish that first.$"

SeaFloor_Text_FeelsSomething:
	.string "{STR_VAR_1} feels something stuck in a\n"
	.string "trap! The nearest one: {STR_VAR_2}.$"

SeaFloor_Text_Free:
	.string "{STR_VAR_2} is free!$"

SeaFloor_Text_Restored:
	.string "The mud has settled, and seaweed\n"
	.string "grows where the traps were!\p"
	.string "More wild Pokémon are coming back\n"
	.string "to the sea floor.$"

SeaFloor_Text_SpotsLeft:
	.string "Deep sea floors in this region that\n"
	.string "still hold lost traps: {STR_VAR_2}$"

SeaFloor_Text_LastSpot:
	.string "That was the last one. The whole deep\n"
	.string "sea floor is clear of traps!$"

@ The buried seeds (T3)
Heath_OnTransition::
	callnative Heath_SetMounds
	end

Heath_EventScript_OnLoad::
	callnative Heath_OnLoad
	end

Heath_EventScript_OldWoman::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Heath_EventScript_OldWomanDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Heath_EventScript_OldWomanBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Heath_EventScript_OldWomanStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Heath_EventScript_OldWomanNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Heath_EventScript_OldWomanHelperGone
	msgbox Heath_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Heath_EventScript_OldWomanLater
Heath_EventScript_OldWomanPick:
	msgbox Heath_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Heath_EventScript_OldWomanLater
	case HELPER_NOT_ABLE, Heath_EventScript_OldWomanNotAble
	case HELPER_WRONG_KIND, Heath_EventScript_OldWomanWrongKind
	case HELPER_NOT_LOCAL, Heath_EventScript_OldWomanNotLocal
Heath_EventScript_OldWomanStarted:
	msgbox Heath_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Heath_EventScript_OldWomanHelperGone:
	msgbox Heath_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Heath_EventScript_OldWomanLater
	goto Heath_EventScript_OldWomanPick

Heath_EventScript_OldWomanNotAble:
	msgbox Heath_Text_NotAble, MSGBOX_DEFAULT
	goto Heath_EventScript_OldWomanPick

Heath_EventScript_OldWomanWrongKind:
	msgbox Heath_Text_WrongKind, MSGBOX_DEFAULT
	goto Heath_EventScript_OldWomanPick

Heath_EventScript_OldWomanNotLocal:
	msgbox Heath_Text_NotLocal, MSGBOX_DEFAULT
	goto Heath_EventScript_OldWomanPick

Heath_EventScript_OldWomanNoHelper:
	msgbox Heath_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Heath_EventScript_OldWomanBusy:
	msgbox Heath_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Heath_EventScript_OldWomanLater:
	msgbox Heath_Text_Later, MSGBOX_DEFAULT
	release
	end

Heath_EventScript_OldWomanDone:
	msgbox Heath_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on the helper: it sniffs where the next seeds are
Heath_EventScript_AskHelper::
	lockall
	callnative RestorationTask_FindHelper
	callnative Heath_SniffAround
	goto_if_eq VAR_RESULT, FALSE, Heath_EventScript_AllDug
	msgbox Heath_Text_SmellsSeeds, MSGBOX_DEFAULT
	releaseall
	end

Heath_EventScript_AllDug:
	msgbox Heath_Text_AllDug, MSGBOX_DEFAULT
	releaseall
	end

@ A on a mound: the helper steps up beside the player's place, digs it up and steps back
Heath_EventScript_Mound::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Heath_EventScript_TooDeep
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	playse SE_M_DIG
	delay 40
	callnative Heath_DigUp
	removeobject VAR_LAST_TALKED
	waitse
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	callnative RestorationTask_FindHelper
	msgbox Heath_Text_DugUp, MSGBOX_DEFAULT
	releaseall
	end

Heath_EventScript_TooDeep:
	msgbox Heath_Text_TooDeep, MSGBOX_DEFAULT
	releaseall
	end

@ A on the bare ground: the player plants a handful of seeds. The last bed restores this part of the shrubland
Heath_EventScript_BareGround::
	lockall
	callnative Heath_CountSeeds
	goto_if_eq VAR_RESULT, 0, Heath_EventScript_NoSeeds
	playse SE_M_DIG
	callnative Heath_Plant
	waitse
	goto_if_ne VAR_RESULT, 0, Heath_EventScript_End
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Heath_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Heath_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Heath_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Heath_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Heath_EventScript_End:
	closemessage
	releaseall
	end

Heath_EventScript_NoSeeds:
	msgbox Heath_Text_BareGround, MSGBOX_DEFAULT
	releaseall
	end

Heath_EventScript_LastSpot:
	message Heath_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Heath_EventScript_SpotsLeft:
	message Heath_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Heath_Text_NoHelper:
	.string "This used to be the prettiest heath\n"
	.string "around. Now nothing grows on it.\p"
	.string "The seeds are still about, but the\n"
	.string "wind buried them deep in the ground.\p"
	.string "If only you had a good digger that\n"
	.string "was caught in a shrubland like this!$"

Heath_Text_WillYouHelp:
	.string "This used to be the prettiest heath\n"
	.string "around. Now nothing grows on it.\p"
	.string "The seeds are still about, but the\n"
	.string "wind buried them deep in the ground.\p"
	.string "One of your Pokémon could dig them\n"
	.string "up! Would you two help me?$"

Heath_Text_WhoWillHelp:
	.string "Which Pokémon will dig?$"

Heath_Text_Later:
	.string "The seeds have waited this long.\n"
	.string "Come back any time!$"

Heath_Text_NotAble:
	.string "That one can't dig right now.\n"
	.string "Pick another one?$"

Heath_Text_WrongKind:
	.string "{STR_VAR_1} would only scratch at\n"
	.string "the ground. It takes a real digger!$"

Heath_Text_NotLocal:
	.string "{STR_VAR_1} doesn't know what our seeds\n"
	.string "smell like. It has to be one that\l"
	.string "was caught in a shrubland.$"

Heath_Text_HowTo:
	.string "Look for little mounds with a sprout\n"
	.string "on them, and have {STR_VAR_1} dig\l"
	.string "them up.\p"
	.string "It can smell where the seeds are, so\n"
	.string "turn around and ask it!\p"
	.string "Then plant them here on the bare\n"
	.string "ground, one handful at a time.$"

Heath_Text_HelperGone:
	.string "Oh, where did your digger go?\n"
	.string "Will another one help us?$"

Heath_Text_BusyElsewhere:
	.string "You're in the middle of helping\n"
	.string "somewhere else! Finish that first,\l"
	.string "then come and see me.$"

Heath_Text_Done:
	.string "Look at it bloom! And all from seeds\n"
	.string "that were here the whole time.$"

Heath_Text_SmellsSeeds:
	.string "{STR_VAR_1} sniffs about... It smells\n"
	.string "seeds! The nearest ones: {STR_VAR_2}.$"

Heath_Text_AllDug:
	.string "{STR_VAR_1} sniffs about... No more\n"
	.string "buried seeds. Time to plant them!$"

Heath_Text_DugUp:
	.string "{STR_VAR_1} dug up a handful of seeds!$"

Heath_Text_TooDeep:
	.string "A little mound with a sprout on it.\n"
	.string "The seeds are buried deep.$"

Heath_Text_BareGround:
	.string "Bare ground. Nothing grows here.\n"
	.string "It could use some seeds.$"

Heath_Text_Restored:
	.string "The heath is in bloom again!\p"
	.string "More wild Pokémon are coming back\n"
	.string "to the shrubland.$"

Heath_Text_SpotsLeft:
	.string "Shrublands in this region that are\n"
	.string "still bare: {STR_VAR_2}$"

Heath_Text_LastSpot:
	.string "That was the last one. Every shrubland\n"
	.string "in the region is in bloom!$"

@ The drained marsh (TF1)
Marsh_OnTransition::
	callnative Marsh_SetLogs
	end

Marsh_EventScript_OnLoad::
	callnative Marsh_OnLoad
	end

Marsh_EventScript_Boy::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Marsh_EventScript_BoyDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Marsh_EventScript_BoyBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Marsh_EventScript_BoyStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Marsh_EventScript_BoyNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Marsh_EventScript_BoyHelperGone
	msgbox Marsh_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Marsh_EventScript_BoyLater
Marsh_EventScript_BoyPick:
	msgbox Marsh_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Marsh_EventScript_BoyLater
	case HELPER_NOT_ABLE, Marsh_EventScript_BoyNotAble
	case HELPER_WRONG_KIND, Marsh_EventScript_BoyWrongKind
	case HELPER_NOT_LOCAL, Marsh_EventScript_BoyNotLocal
Marsh_EventScript_BoyStarted:
	msgbox Marsh_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Marsh_EventScript_BoyHelperGone:
	msgbox Marsh_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Marsh_EventScript_BoyLater
	goto Marsh_EventScript_BoyPick

Marsh_EventScript_BoyNotAble:
	msgbox Marsh_Text_NotAble, MSGBOX_DEFAULT
	goto Marsh_EventScript_BoyPick

Marsh_EventScript_BoyWrongKind:
	msgbox Marsh_Text_WrongKind, MSGBOX_DEFAULT
	goto Marsh_EventScript_BoyPick

Marsh_EventScript_BoyNotLocal:
	msgbox Marsh_Text_NotLocal, MSGBOX_DEFAULT
	goto Marsh_EventScript_BoyPick

Marsh_EventScript_BoyNoHelper:
	msgbox Marsh_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Marsh_EventScript_BoyBusy:
	msgbox Marsh_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Marsh_EventScript_BoyLater:
	msgbox Marsh_Text_Later, MSGBOX_DEFAULT
	release
	end

Marsh_EventScript_BoyDone:
	msgbox Marsh_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a log from above: the helper steps up beside the player's place, rolls it down into the ditch and steps back
Marsh_EventScript_Log::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Marsh_EventScript_TooHeavy
	specialvar VAR_0x8006, GetPlayerFacingDirection
	goto_if_ne VAR_0x8006, DIR_SOUTH, Marsh_EventScript_WrongSide
	call RestorationTask_EventScript_HelperStepsUp
	playse SE_M_STRENGTH
	applymovement VAR_LAST_TALKED, Marsh_Movement_Roll
	waitmovement VAR_LAST_TALKED
	playse SE_BANG
	removeobject VAR_LAST_TALKED
	delay 24
	playse SE_M_WHIRLPOOL
	callnative Marsh_Plug
	copyvar VAR_0x8009, VAR_RESULT
	delay 40
	call RestorationTask_EventScript_HelperStepsBack
	call Meadow_EventScript_FaceDown
	goto_if_ne VAR_0x8009, 0, Marsh_EventScript_MoreLeft
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Marsh_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Marsh_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Marsh_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Marsh_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Marsh_EventScript_End:
	closemessage
	releaseall
	end

Marsh_Movement_Roll:
	slide_down
	slide_down
	step_end

Marsh_EventScript_MoreLeft:
	msgbox Marsh_Text_WaterBack, MSGBOX_DEFAULT
	releaseall
	end

Marsh_EventScript_WrongSide:
	msgbox Marsh_Text_WrongSide, MSGBOX_DEFAULT
	releaseall
	end

Marsh_EventScript_TooHeavy:
	msgbox Marsh_Text_TooHeavy, MSGBOX_DEFAULT
	releaseall
	end

Marsh_EventScript_LastSpot:
	message Marsh_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Marsh_EventScript_SpotsLeft:
	message Marsh_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Marsh_Text_NoHelper:
	.string "There used to be a real marsh here!\n"
	.string "But somebody dug ditches, and all\l"
	.string "the water ran off.\p"
	.string "If a strong Pokémon from a marsh\n"
	.string "rolled those logs into the ditches,\l"
	.string "the water would stay!$"

Marsh_Text_WillYouHelp:
	.string "There used to be a real marsh here!\n"
	.string "But somebody dug ditches, and all\l"
	.string "the water ran off.\p"
	.string "I bet one of your Pokémon could roll\n"
	.string "those logs into the ditches.\l"
	.string "Would you help me?$"

Marsh_Text_WhoWillHelp:
	.string "Who's going to push?$"

Marsh_Text_Later:
	.string "Okay. The ditches won't run away.$"

Marsh_Text_NotAble:
	.string "That one can't push right now.\n"
	.string "Pick another one?$"

Marsh_Text_WrongKind:
	.string "{STR_VAR_1} would never get a big\n"
	.string "wet log to move!$"

Marsh_Text_NotLocal:
	.string "{STR_VAR_1} isn't from a marsh. It would\n"
	.string "sink right in! We need one that was\l"
	.string "caught in a marsh.$"

Marsh_Text_HowTo:
	.string "Every ditch has a log lying above it.\n"
	.string "Stand behind the log, so it rolls\l"
	.string "down into the ditch, and have\l"
	.string "{STR_VAR_1} push!$"

Marsh_Text_HelperGone:
	.string "Hey, where did your Pokémon go?\n"
	.string "Is another one going to push?$"

Marsh_Text_BusyElsewhere:
	.string "You're still helping somewhere else!\n"
	.string "Finish that first, okay?$"

Marsh_Text_Done:
	.string "Splash, splash! Now it's a real\n"
	.string "marsh again!$"

Marsh_Text_TooHeavy:
	.string "A big log, soaked through. It's much\n"
	.string "too heavy to move by hand.$"

Marsh_Text_WrongSide:
	.string "The log has to roll into the ditch.\n"
	.string "{STR_VAR_1} could push it down from\l"
	.string "the far side.$"

Marsh_Text_WaterBack:
	.string "The ditch is plugged, and the water\n"
	.string "is coming back!$"

Marsh_Text_Restored:
	.string "The last ditch is plugged, and the\n"
	.string "marsh is wet again!\p"
	.string "More wild Pokémon are coming back\n"
	.string "to it.$"

Marsh_Text_SpotsLeft:
	.string "Marshes in this region that are still\n"
	.string "dried out: {STR_VAR_2}$"

Marsh_Text_LastSpot:
	.string "That was the last one. Every marsh in\n"
	.string "the region has its water back!$"

@ The bare mudflat (MFT1)
Flat_OnTransition::
	callnative Flat_SetHoles
	end

Flat_EventScript_OnLoad::
	callnative Flat_OnLoad
	end

Flat_EventScript_Watcher::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Flat_EventScript_WatcherDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Flat_EventScript_WatcherBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Flat_EventScript_WatcherStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Flat_EventScript_WatcherNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Flat_EventScript_WatcherHelperGone
	msgbox Flat_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Flat_EventScript_WatcherLater
Flat_EventScript_WatcherPick:
	msgbox Flat_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Flat_EventScript_WatcherLater
	case HELPER_NOT_ABLE, Flat_EventScript_WatcherNotAble
	case HELPER_WRONG_KIND, Flat_EventScript_WatcherWrongKind
	case HELPER_NOT_LOCAL, Flat_EventScript_WatcherNotLocal
Flat_EventScript_WatcherStarted:
	msgbox Flat_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Flat_EventScript_WatcherHelperGone:
	msgbox Flat_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Flat_EventScript_WatcherLater
	goto Flat_EventScript_WatcherPick

Flat_EventScript_WatcherNotAble:
	msgbox Flat_Text_NotAble, MSGBOX_DEFAULT
	goto Flat_EventScript_WatcherPick

Flat_EventScript_WatcherWrongKind:
	msgbox Flat_Text_WrongKind, MSGBOX_DEFAULT
	goto Flat_EventScript_WatcherPick

Flat_EventScript_WatcherNotLocal:
	msgbox Flat_Text_NotLocal, MSGBOX_DEFAULT
	goto Flat_EventScript_WatcherPick

Flat_EventScript_WatcherNoHelper:
	msgbox Flat_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Flat_EventScript_WatcherBusy:
	msgbox Flat_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Flat_EventScript_WatcherLater:
	msgbox Flat_Text_Later, MSGBOX_DEFAULT
	release
	end

Flat_EventScript_WatcherDone:
	msgbox Flat_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a hole: the helper steps up beside the player's place, hoses it out and steps back. The last one out fights
Flat_EventScript_Hole::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Flat_EventScript_JustAHole
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	playse SE_M_HYDRO_PUMP
	delay 40
	callnative Flat_FlushOut
	copyvar VAR_0x8009, VAR_RESULT
	playse SE_M_BUBBLE
	delay 20
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	goto_if_eq VAR_0x8009, TRUE, Flat_EventScript_Biggest
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	message Flat_Text_WashedOut
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	playse SE_FLEE
	callnative Flat_TurnGreen
	waitse
	releaseall
	end

Flat_EventScript_JustAHole:
	msgbox Flat_Text_Hole, MSGBOX_DEFAULT
	releaseall
	end

Flat_EventScript_Biggest:
	playmoncry VAR_0x800A, CRY_MODE_ENCOUNTER
	message Flat_Text_Biggest
	waitmessage
	waitmoncry
	waitbuttonpress
	closemessage
	dowildbattle
	callnative Flat_AfterBattle
	goto_if_eq VAR_RESULT, FALSE, Flat_EventScript_BackInside
	delay 20
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Flat_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Flat_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Flat_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Flat_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Flat_EventScript_End:
	closemessage
	releaseall
	end

Flat_EventScript_BackInside:
	msgbox Flat_Text_BackInside, MSGBOX_DEFAULT
	releaseall
	end

Flat_EventScript_LastSpot:
	message Flat_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Flat_EventScript_SpotsLeft:
	message Flat_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Flat_Text_NoHelper:
	.string "This mud was green not long ago, but\n"
	.string "something has eaten it bare!\p"
	.string "They hide in those holes. A Water\n"
	.string "Pokémon from a tidal marsh could\l"
	.string "hose them out, if you had one.$"

Flat_Text_WillYouHelp:
	.string "This mud was green not long ago, but\n"
	.string "something has eaten it bare!\p"
	.string "They hide in those holes. One of your\n"
	.string "Pokémon could hose them out.\l"
	.string "Would you help?$"

Flat_Text_WhoWillHelp:
	.string "Which Pokémon has the best aim?$"

Flat_Text_Later:
	.string "I'll keep an eye on the holes.$"

Flat_Text_NotAble:
	.string "That one can't help right now.\n"
	.string "Pick another one?$"

Flat_Text_WrongKind:
	.string "{STR_VAR_1} can't spray water into\n"
	.string "a hole!$"

Flat_Text_NotLocal:
	.string "{STR_VAR_1} doesn't know these holes.\n"
	.string "It has to be one that was caught in\l"
	.string "a tidal marsh.$"

Flat_Text_HowTo:
	.string "Walk up to a hole, and {STR_VAR_1}\n"
	.string "will hose it out.\p"
	.string "Be careful with the last one. The\n"
	.string "biggest never leaves on its own!$"

Flat_Text_HelperGone:
	.string "Your helper isn't with you!\n"
	.string "Will another one do it?$"

Flat_Text_BusyElsewhere:
	.string "You're in the middle of helping\n"
	.string "somewhere else! Finish that first.$"

Flat_Text_Done:
	.string "The grass is back! There's enough\n"
	.string "for everybody now, if they share.$"

Flat_Text_Hole:
	.string "A hole in the bare mud.\n"
	.string "Something is munching down there!$"

Flat_Text_WashedOut:
	.string "{STR_VAR_2} is washed out of its\n"
	.string "hole and runs off!$"

Flat_Text_Biggest:
	.string "The biggest {STR_VAR_2} of them all\n"
	.string "comes out, and it's angry!$"

Flat_Text_BackInside:
	.string "It goes right back into its hole.$"

Flat_Text_Restored:
	.string "The munchers are gone, and the marsh\n"
	.string "is green again!\p"
	.string "More wild Pokémon are coming back\n"
	.string "to it.$"

Flat_Text_SpotsLeft:
	.string "Tidal marshes in this region that are\n"
	.string "still eaten bare: {STR_VAR_2}$"

Flat_Text_LastSpot:
	.string "That was the last one. Every tidal\n"
	.string "marsh in the region is green!$"

@ The bare clearing (T1)
Grove_EventScript_OnLoad::
	callnative Grove_OnLoad
	end

Grove_EventScript_Botanist::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Grove_EventScript_BotanistDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Grove_EventScript_BotanistBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Grove_EventScript_BotanistStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Grove_EventScript_BotanistNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Grove_EventScript_BotanistHelperGone
	msgbox Grove_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Grove_EventScript_BotanistLater
Grove_EventScript_BotanistPick:
	msgbox Grove_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Grove_EventScript_BotanistLater
	case HELPER_NOT_ABLE, Grove_EventScript_BotanistNotAble
	case HELPER_WRONG_KIND, Grove_EventScript_BotanistWrongKind
	case HELPER_NOT_LOCAL, Grove_EventScript_BotanistNotLocal
Grove_EventScript_BotanistStarted:
	msgbox Grove_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Grove_EventScript_BotanistHelperGone:
	msgbox Grove_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Grove_EventScript_BotanistLater
	goto Grove_EventScript_BotanistPick

Grove_EventScript_BotanistNotAble:
	msgbox Grove_Text_NotAble, MSGBOX_DEFAULT
	goto Grove_EventScript_BotanistPick

Grove_EventScript_BotanistWrongKind:
	msgbox Grove_Text_WrongKind, MSGBOX_DEFAULT
	goto Grove_EventScript_BotanistPick

Grove_EventScript_BotanistNotLocal:
	msgbox Grove_Text_NotLocal, MSGBOX_DEFAULT
	goto Grove_EventScript_BotanistPick

Grove_EventScript_BotanistNoHelper:
	msgbox Grove_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Grove_EventScript_BotanistBusy:
	msgbox Grove_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Grove_EventScript_BotanistLater:
	msgbox Grove_Text_Later, MSGBOX_DEFAULT
	release
	end

Grove_EventScript_BotanistDone:
	msgbox Grove_Text_Done, MSGBOX_DEFAULT
	release
	end

Grove_EventScript_AskHelper::
	lockall
	callnative RestorationTask_FindHelper
	callnative Grove_CountBare
	msgbox Grove_Text_StillBare, MSGBOX_DEFAULT
	releaseall
	end

@ After the step on which the last sapling comes up
Grove_EventScript_AllGrown::
	lockall
	delay 20
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	callnative Grove_Grow
	message Grove_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Grove_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Grove_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Grove_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Grove_EventScript_End:
	closemessage
	releaseall
	end

Grove_EventScript_LastSpot:
	message Grove_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Grove_EventScript_SpotsLeft:
	message Grove_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Grove_Text_NoHelper:
	.string "All the trees in this clearing were\n"
	.string "cut down, and nothing came back.\p"
	.string "But some Grass Pokémon of this jungle\n"
	.string "make saplings sprout wherever they\l"
	.string "walk! If only you had one.$"

Grove_Text_WillYouHelp:
	.string "All the trees in this clearing were\n"
	.string "cut down, and nothing came back.\p"
	.string "But I see you have a Pokémon that\n"
	.string "makes saplings sprout as it walks!\l"
	.string "Would you help me?$"

Grove_Text_WhoWillHelp:
	.string "Who will go for a walk?$"

Grove_Text_Later:
	.string "The clearing will still be here.\n"
	.string "Sadly, so will all that dirt.$"

Grove_Text_NotAble:
	.string "That one can't walk right now.\n"
	.string "Pick another one?$"

Grove_Text_WrongKind:
	.string "Nothing sprouts where {STR_VAR_1}\n"
	.string "walks, I'm afraid.$"

Grove_Text_NotLocal:
	.string "{STR_VAR_1} doesn't carry seeds of\n"
	.string "this jungle. It has to be one that\l"
	.string "was caught in a tropical forest.$"

Grove_Text_HowTo:
	.string "Walk all over the clearing with\n"
	.string "{STR_VAR_1} right behind you.\p"
	.string "Something sprouts wherever it steps.\n"
	.string "Leave no spot bare!$"

Grove_Text_HelperGone:
	.string "Your helper isn't with you!\n"
	.string "Will another one go for a walk?$"

Grove_Text_BusyElsewhere:
	.string "You're in the middle of helping\n"
	.string "somewhere else! Finish that first.$"

Grove_Text_Done:
	.string "In a hundred years these will be\n"
	.string "giants. I can hardly wait!$"

Grove_Text_StillBare:
	.string "{STR_VAR_1} can't wait to go on!\n"
	.string "Bare spots left: {STR_VAR_2}$"

Grove_Text_Restored:
	.string "Saplings have come up all over the\n"
	.string "clearing!\p"
	.string "More wild Pokémon are coming back\n"
	.string "to the jungle.$"

Grove_Text_SpotsLeft:
	.string "Clearings in this region's tropical\n"
	.string "forests that are still bare: {STR_VAR_2}$"

Grove_Text_LastSpot:
	.string "That was the last one. The whole\n"
	.string "jungle is growing back together!$"

@ The tide pools (MT3)
Pools_OnTransition::
	callnative Pools_SetPeople
	end

Pools_EventScript_OnLoad::
	callnative Pools_OnLoad
	end

Pools_EventScript_Woman::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Pools_EventScript_WomanDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Pools_EventScript_WomanBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Pools_EventScript_WomanStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Pools_EventScript_WomanNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Pools_EventScript_WomanHelperGone
	msgbox Pools_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Pools_EventScript_WomanLater
Pools_EventScript_WomanPick:
	msgbox Pools_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Pools_EventScript_WomanLater
	case HELPER_NOT_ABLE, Pools_EventScript_WomanNotAble
	case HELPER_WRONG_KIND, Pools_EventScript_WomanWrongKind
	case HELPER_NOT_LOCAL, Pools_EventScript_WomanNotLocal
Pools_EventScript_WomanStarted:
	msgbox Pools_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Pools_EventScript_WomanHelperGone:
	msgbox Pools_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Pools_EventScript_WomanLater
	goto Pools_EventScript_WomanPick

Pools_EventScript_WomanNotAble:
	msgbox Pools_Text_NotAble, MSGBOX_DEFAULT
	goto Pools_EventScript_WomanPick

Pools_EventScript_WomanWrongKind:
	msgbox Pools_Text_WrongKind, MSGBOX_DEFAULT
	goto Pools_EventScript_WomanPick

Pools_EventScript_WomanNotLocal:
	msgbox Pools_Text_NotLocal, MSGBOX_DEFAULT
	goto Pools_EventScript_WomanPick

Pools_EventScript_WomanNoHelper:
	msgbox Pools_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Pools_EventScript_WomanBusy:
	msgbox Pools_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Pools_EventScript_WomanLater:
	msgbox Pools_Text_Later, MSGBOX_DEFAULT
	release
	end

Pools_EventScript_WomanDone:
	msgbox Pools_Text_Done, MSGBOX_DEFAULT
	release
	end

Pools_EventScript_AskHelper::
	lockall
	callnative RestorationTask_FindHelper
	callnative Pools_CheckTide
	goto_if_eq VAR_RESULT, FALSE, Pools_EventScript_LowTide
	msgbox Pools_Text_TideInSteps, MSGBOX_DEFAULT
	releaseall
	end

Pools_EventScript_LowTide:
	msgbox Pools_Text_LowTide, MSGBOX_DEFAULT
	releaseall
	end

@ A on a rock: the helper steps up beside the player's place, shoves it and steps back, as with a heap of scrap
Pools_EventScript_Stone::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Pools_EventScript_TooHeavy
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	callnative Pools_Shove
	copyvar VAR_0x8009, VAR_RESULT
	call_if_eq VAR_0x8009, TRUE, Scrap_EventScript_Slides
	call_if_eq VAR_0x8009, FALSE, Scrap_EventScript_Stuck
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	goto_if_eq VAR_0x8009, FALSE, Pools_EventScript_NoRoom
	callnative Pools_IsClosed
	goto_if_eq VAR_RESULT, FALSE, Pools_EventScript_End
	playse SE_BANG
	removeobject VAR_LAST_TALKED
	callnative Pools_Draw
	delay 20
	goto_if_eq VAR_0x8007, 0, Pools_EventScript_TideComesIn
	msgbox Pools_Text_RingClosed, MSGBOX_DEFAULT
	releaseall
	end

@ After the step on which the tide comes, or when the last gap is shut
Pools_EventScript_TideComesIn::
	lockall
	playse SE_M_SURF
	message Pools_Text_TideComesIn
	waitmessage
	waitbuttonpress
	closemessage
	fadescreenswapbuffers FADE_TO_BLACK
	playse SE_M_WATERFALL
	callnative Pools_FillRings
	copyvar VAR_0x8008, VAR_RESULT
	delay 60
	fadescreenswapbuffers FADE_FROM_BLACK
	goto_if_eq VAR_0x8008, 0, Pools_EventScript_NothingHeld
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	waitmoncry
	message Pools_Text_SettlerMovesIn
	waitmessage
	waitbuttonpress
	goto_if_ne VAR_0x8007, 0, Pools_EventScript_RolledBack
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Pools_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Pools_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Pools_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Pools_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Pools_EventScript_End:
	closemessage
	releaseall
	end

Pools_EventScript_NothingHeld:
	message Pools_Text_NothingHeld
	waitmessage
	waitbuttonpress
Pools_EventScript_RolledBack:
	msgbox Pools_Text_RolledBack, MSGBOX_DEFAULT
	releaseall
	end

Pools_EventScript_NoRoom:
	msgbox Pools_Text_NoRoom, MSGBOX_DEFAULT
	releaseall
	end

Pools_EventScript_TooHeavy:
	msgbox Pools_Text_TooHeavy, MSGBOX_DEFAULT
	releaseall
	end

Pools_EventScript_LastSpot:
	message Pools_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Pools_EventScript_SpotsLeft:
	message Pools_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Pools_Text_NoHelper:
	.string "They built all along this shore, and\n"
	.string "the tide pools went with it.\p"
	.string "I laid rings of rocks to make new\n"
	.string "ones, but the last rocks are too\l"
	.string "heavy. If only a strong Pokémon\l"
	.string "from this shore could shove them!$"

Pools_Text_WillYouHelp:
	.string "They built all along this shore, and\n"
	.string "the tide pools went with it.\p"
	.string "I laid rings of rocks to make new\n"
	.string "ones, but the last rocks are too\l"
	.string "heavy. Would you help me?$"

Pools_Text_WhoWillHelp:
	.string "Who will shove the rocks?$"

Pools_Text_Later:
	.string "The tide comes in every day.\n"
	.string "The pools can wait for one more.$"

Pools_Text_NotAble:
	.string "That one can't shove a pebble right\n"
	.string "now. Pick another one?$"

Pools_Text_WrongKind:
	.string "I don't think {STR_VAR_1} could\n"
	.string "budge those rocks.$"

Pools_Text_NotLocal:
	.string "{STR_VAR_1} doesn't know these tides.\n"
	.string "It has to be a Pokémon that was\l"
	.string "caught on a built-up shore.$"

Pools_Text_HowTo:
	.string "{STR_VAR_1} shoves a rock straight\n"
	.string "away from you. Get it into the gap!\p"
	.string "But the tide turns with your first\n"
	.string "shove. It fills the closed rings, and\l"
	.string "rolls all other rocks back.$"

Pools_Text_HelperGone:
	.string "Your helper isn't with you!\n"
	.string "Will another one shove the rocks?$"

Pools_Text_BusyElsewhere:
	.string "You're in the middle of helping\n"
	.string "somewhere else! Finish that first.$"

Pools_Text_Done:
	.string "I come to look into the pools every\n"
	.string "morning. They always look back!$"

Pools_Text_LowTide:
	.string "The tide is out. {STR_VAR_1} is\n"
	.string "eyeing the rocks.$"

Pools_Text_TideInSteps:
	.string "{STR_VAR_1} listens to the waves.\n"
	.string "Steps until the tide: {STR_VAR_2}$"

Pools_Text_TooHeavy:
	.string "It would close the ring of rocks,\n"
	.string "but it's too heavy to budge.$"

Pools_Text_NoRoom:
	.string "It won't go any further that way.$"

Pools_Text_RingClosed:
	.string "The rock fits! This ring will hold\n"
	.string "when the tide comes in.$"

Pools_Text_TideComesIn:
	.string "The tide is coming in!$"

Pools_Text_NothingHeld:
	.string "The water ran out through the gaps.$"

Pools_Text_SettlerMovesIn:
	.string "The water stays in the ring, and\n"
	.string "{STR_VAR_2} has moved in!$"

Pools_Text_RolledBack:
	.string "The waves rolled the other rocks\n"
	.string "back to where they were.$"

Pools_Text_Restored:
	.string "Every ring is a tide pool now!\p"
	.string "More wild Pokémon are coming back\n"
	.string "to the shore.$"

Pools_Text_SpotsLeft:
	.string "Built-up shores in this region that\n"
	.string "still need pools: {STR_VAR_2}$"

Pools_Text_LastSpot:
	.string "That was the last one. Every built-up\n"
	.string "shore in the region has its pools!$"

@ The burrows (T5)
Dens_OnTransition::
	callnative Dens_SetPeople
	end

Dens_EventScript_OnLoad::
	callnative Dens_OnLoad
	end

Dens_EventScript_Maniac::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Dens_EventScript_ManiacDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Dens_EventScript_ManiacBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Dens_EventScript_ManiacStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Dens_EventScript_ManiacNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Dens_EventScript_ManiacHelperGone
	msgbox Dens_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Dens_EventScript_ManiacLater
Dens_EventScript_ManiacPick:
	msgbox Dens_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Dens_EventScript_ManiacLater
	case HELPER_NOT_ABLE, Dens_EventScript_ManiacNotAble
	case HELPER_WRONG_KIND, Dens_EventScript_ManiacWrongKind
	case HELPER_NOT_LOCAL, Dens_EventScript_ManiacNotLocal
Dens_EventScript_ManiacStarted:
	msgbox Dens_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Dens_EventScript_ManiacHelperGone:
	msgbox Dens_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Dens_EventScript_ManiacLater
	goto Dens_EventScript_ManiacPick

Dens_EventScript_ManiacNotAble:
	msgbox Dens_Text_NotAble, MSGBOX_DEFAULT
	goto Dens_EventScript_ManiacPick

Dens_EventScript_ManiacWrongKind:
	msgbox Dens_Text_WrongKind, MSGBOX_DEFAULT
	goto Dens_EventScript_ManiacPick

Dens_EventScript_ManiacNotLocal:
	msgbox Dens_Text_NotLocal, MSGBOX_DEFAULT
	goto Dens_EventScript_ManiacPick

Dens_EventScript_ManiacNoHelper:
	msgbox Dens_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Dens_EventScript_ManiacBusy:
	msgbox Dens_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Dens_EventScript_ManiacLater:
	msgbox Dens_Text_Later, MSGBOX_DEFAULT
	release
	end

Dens_EventScript_ManiacDone:
	msgbox Dens_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a scrape: the helper steps up and digs it out, unless a burrow is too near. A on a burrow: it can fill it in again
Dens_EventScript_Scrape::
	lockall
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, FALSE, Dens_EventScript_JustSand
	callnative Dens_LookAtScrape
	goto_if_eq VAR_RESULT, SCRAPE_CROWDED, Dens_EventScript_TooNear
	goto_if_eq VAR_RESULT, SCRAPE_DUG, Dens_EventScript_FillIn
	call Dens_EventScript_HelperDigs
	goto_if_eq VAR_0x8009, 0, Dens_EventScript_AllDug
	buffernumberstring STR_VAR_2, VAR_0x8009
	msgbox Dens_Text_BurrowDug, MSGBOX_DEFAULT
	releaseall
	end

Dens_EventScript_JustSand:
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Dens_EventScript_SomebodysHome
	msgbox Dens_Text_Scrape, MSGBOX_DEFAULT
	releaseall
	end

Dens_EventScript_SomebodysHome:
	msgbox Dens_Text_SomebodysHome, MSGBOX_DEFAULT
	releaseall
	end

Dens_EventScript_TooNear:
	msgbox Dens_Text_TooNear, MSGBOX_DEFAULT
	releaseall
	end

Dens_EventScript_FillIn:
	msgbox Dens_Text_FillIn, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Dens_EventScript_End
	closemessage
	call Dens_EventScript_HelperDigs
	goto Dens_EventScript_End

Dens_EventScript_HelperDigs:
	call RestorationTask_EventScript_HelperStepsUp
	copyvar VAR_0x800B, VAR_0x8006
	playse SE_M_DIG
	delay 40
	callnative Dens_Dig
	copyvar VAR_0x8009, VAR_RESULT
	waitse
	call RestorationTask_EventScript_HelperStepsBack
	call_if_eq VAR_0x800B, DIR_NORTH, Meadow_EventScript_FaceUp
	call_if_eq VAR_0x800B, DIR_SOUTH, Meadow_EventScript_FaceDown
	call_if_eq VAR_0x800B, DIR_WEST, Meadow_EventScript_FaceLeft
	call_if_eq VAR_0x800B, DIR_EAST, Meadow_EventScript_FaceRight
	callnative RestorationTask_FindHelper
	return

Dens_EventScript_AllDug:
	message Dens_Text_AllDug
	waitmessage
	waitbuttonpress
	closemessage
	fadescreenswapbuffers FADE_TO_BLACK
	callnative Dens_MoveIn
	delay 30
	fadescreenswapbuffers FADE_FROM_BLACK
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	waitmoncry
	message Dens_Text_NestersMoveIn
	waitmessage
	waitbuttonpress
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Dens_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Dens_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Dens_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Dens_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Dens_EventScript_End:
	closemessage
	releaseall
	end

Dens_EventScript_LastSpot:
	message Dens_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Dens_EventScript_SpotsLeft:
	message Dens_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Dens_Text_NoHelper:
	.string "This desert used to be full of\n"
	.string "burrows! Now there are only scrapes.\p"
	.string "If a Ground Pokémon from the desert\n"
	.string "dug some out, somebody would move\l"
	.string "in. If only you had one.$"

Dens_Text_WillYouHelp:
	.string "This desert used to be full of\n"
	.string "burrows! Now there are only scrapes.\p"
	.string "Your Pokémon could dig four of them\n"
	.string "out again. Would you help me?$"

Dens_Text_WhoWillHelp:
	.string "Who will dig?$"

Dens_Text_Later:
	.string "The desert has all the time in the\n"
	.string "world. So do I.$"

Dens_Text_NotAble:
	.string "That one can't dig right now.\n"
	.string "Pick another one?$"

Dens_Text_WrongKind:
	.string "I've never seen {STR_VAR_1}\n"
	.string "dig a proper burrow.$"

Dens_Text_NotLocal:
	.string "{STR_VAR_1} doesn't know this sand.\n"
	.string "It has to be a Pokémon that was\l"
	.string "caught in a desert.$"

Dens_Text_HowTo:
	.string "Pick four scrapes for {STR_VAR_1}\n"
	.string "to dig out.\p"
	.string "But desert Pokémon like their peace!\n"
	.string "From one burrow to the next it must\l"
	.string "be five steps or more.$"

Dens_Text_HelperGone:
	.string "Your helper isn't with you!\n"
	.string "Will another one dig?$"

Dens_Text_BusyElsewhere:
	.string "You're in the middle of helping\n"
	.string "somewhere else! Finish that first.$"

Dens_Text_Done:
	.string "Four burrows, four neighbors, and\n"
	.string "never a quarrel. Good spacing!$"

Dens_Text_Scrape:
	.string "Somebody started to dig here, but\n"
	.string "gave up.$"

Dens_Text_SomebodysHome:
	.string "Somebody lives down there.$"

Dens_Text_TooNear:
	.string "{STR_VAR_1} won't dig here.\n"
	.string "Steps to the next burrow: {STR_VAR_2}$"

Dens_Text_FillIn:
	.string "It's a cozy burrow. Have {STR_VAR_1}\n"
	.string "fill it in again?$"

Dens_Text_BurrowDug:
	.string "{STR_VAR_1} dug a cozy burrow!\n"
	.string "Burrows to go: {STR_VAR_2}$"

Dens_Text_AllDug:
	.string "That's all four, and none too near\n"
	.string "the next. Somebody is watching…$"

Dens_Text_NestersMoveIn:
	.string "{STR_VAR_2} moves in, and so do\n"
	.string "its new neighbors!$"

Dens_Text_Restored:
	.string "The burrows are lived in again!\p"
	.string "More wild Pokémon are coming back\n"
	.string "to the desert.$"

Dens_Text_SpotsLeft:
	.string "Deserts in this region that still\n"
	.string "need burrows: {STR_VAR_2}$"

Dens_Text_LastSpot:
	.string "That was the last one. Every desert\n"
	.string "in the region is lived in again!$"

@ The raided nests (T6)
Nests_OnTransition::
	callnative Nests_SetPeople
	end

Nests_EventScript_OnLoad::
	callnative Nests_OnLoad
	end

Nests_EventScript_Ranger::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Nests_EventScript_RangerDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Nests_EventScript_RangerBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Nests_EventScript_RangerStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Nests_EventScript_RangerNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Nests_EventScript_RangerHelperGone
	msgbox Nests_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Nests_EventScript_RangerLater
Nests_EventScript_RangerPick:
	msgbox Nests_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Nests_EventScript_RangerLater
	case HELPER_NOT_ABLE, Nests_EventScript_RangerNotAble
	case HELPER_WRONG_KIND, Nests_EventScript_RangerWrongKind
	case HELPER_NOT_LOCAL, Nests_EventScript_RangerNotLocal
Nests_EventScript_RangerStarted:
	msgbox Nests_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Nests_EventScript_RangerHelperGone:
	msgbox Nests_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Nests_EventScript_RangerLater
	goto Nests_EventScript_RangerPick

Nests_EventScript_RangerNotAble:
	msgbox Nests_Text_NotAble, MSGBOX_DEFAULT
	goto Nests_EventScript_RangerPick

Nests_EventScript_RangerWrongKind:
	msgbox Nests_Text_WrongKind, MSGBOX_DEFAULT
	goto Nests_EventScript_RangerPick

Nests_EventScript_RangerNotLocal:
	msgbox Nests_Text_NotLocal, MSGBOX_DEFAULT
	goto Nests_EventScript_RangerPick

Nests_EventScript_RangerNoHelper:
	msgbox Nests_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Nests_EventScript_RangerBusy:
	msgbox Nests_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Nests_EventScript_RangerLater:
	msgbox Nests_Text_Later, MSGBOX_DEFAULT
	release
	end

Nests_EventScript_RangerDone:
	msgbox Nests_Text_Done, MSGBOX_DEFAULT
	release
	end

Nests_EventScript_AskHelper::
	lockall
	callnative RestorationTask_FindHelper
	callnative Nests_SniffAbout
	goto_if_eq VAR_RESULT, FALSE, Nests_EventScript_OffTheTrail
	msgbox Nests_Text_TrailGoesOn, MSGBOX_DEFAULT
	releaseall
	end

Nests_EventScript_OffTheTrail:
	msgbox Nests_Text_TrailIsThatWay, MSGBOX_DEFAULT
	releaseall
	end

@ A on a nest: too high up
Nests_EventScript_Nest::
	lockall
	msgbox Nests_Text_TooHigh, MSGBOX_DEFAULT
	releaseall
	end

@ After the step that brings the player to the end of a trail
Nests_EventScript_Found::
	lockall
	callnative Nests_FindIntruder
	playse SE_PIN
	applymovement LOCALID_PLAYER, Nests_Movement_Notice
	waitmovement LOCALID_PLAYER
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	waitmoncry
	message Nests_Text_IntruderFound
	waitmessage
	waitbuttonpress
	closemessage
	playse SE_M_DOUBLE_TEAM
	callnative Nests_Flee
	copyvar VAR_0x8007, VAR_RESULT
	call_if_eq VAR_0x8009, TRUE, Nests_EventScript_Runs
	removeobject VAR_LAST_TALKED
	goto_if_eq VAR_0x8007, 0, Nests_EventScript_AllGone
	callnative RestorationTask_FindHelper
	buffernumberstring STR_VAR_2, VAR_0x8007
	msgbox Nests_Text_IntruderGone, MSGBOX_DEFAULT
	releaseall
	end

Nests_EventScript_Runs:
	waitmovement VAR_LAST_TALKED
	return

Nests_Movement_Notice:
	emote_exclamation_mark
	delay_16
	step_end

Nests_EventScript_AllGone:
	message Nests_Text_AllGone
	waitmessage
	waitbuttonpress
	closemessage
	fadescreenswapbuffers FADE_TO_BLACK
	callnative Nests_Fill
	delay 30
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	waitmoncry
	fadescreenswapbuffers FADE_FROM_BLACK
	message Nests_Text_BirdsAreBack
	waitmessage
	waitbuttonpress
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Nests_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Nests_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Nests_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Nests_EventScript_End
	goto RestorationTask_EventScript_MayFollow
Nests_EventScript_End:
	closemessage
	releaseall
	end

Nests_EventScript_LastSpot:
	message Nests_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Nests_EventScript_SpotsLeft:
	message Nests_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Nests_Text_NoHelper:
	.string "Look at those nests on the rock.\n"
	.string "All empty! Something raids them.\p"
	.string "I can't see any tracks. A Pokémon\n"
	.string "that knows the snow could find them,\l"
	.string "if only you had one from here.$"

Nests_Text_WillYouHelp:
	.string "Look at those nests on the rock.\n"
	.string "All empty! Something raids them.\p"
	.string "I can't see any tracks, but your\n"
	.string "Pokémon could. Would you help me?$"

Nests_Text_WhoWillHelp:
	.string "Who will look for tracks?$"

Nests_Text_Later:
	.string "I'll stay and keep watch.\n"
	.string "Brrr…$"

Nests_Text_NotAble:
	.string "That one can't track anything right\n"
	.string "now. Pick another one?$"

Nests_Text_WrongKind:
	.string "{STR_VAR_1} would lose the trail in\n"
	.string "the cold, I'm afraid.$"

Nests_Text_NotLocal:
	.string "{STR_VAR_1} doesn't know this snow.\n"
	.string "It has to be a Pokémon that was\l"
	.string "caught up here in the cold.$"

Nests_Text_HowTo:
	.string "Three trails lead away from the rock.\n"
	.string "{STR_VAR_1} sees the prints close by.\p"
	.string "Follow them and chase off whoever is\n"
	.string "at the end. If you lose the trail,\l"
	.string "ask {STR_VAR_1}!$"

Nests_Text_HelperGone:
	.string "Your helper isn't with you!\n"
	.string "Will another one look for tracks?$"

Nests_Text_BusyElsewhere:
	.string "You're in the middle of helping\n"
	.string "somewhere else! Finish that first.$"

Nests_Text_Done:
	.string "Eggs in every nest! And I can go in\n"
	.string "and have some hot chocolate.$"

Nests_Text_TooHigh:
	.string "It's a nest, too high up to reach.$"

Nests_Text_TrailGoesOn:
	.string "{STR_VAR_1} has its nose in the\n"
	.string "prints. They go on to the {STR_VAR_2}!$"

Nests_Text_TrailIsThatWay:
	.string "{STR_VAR_1} sniffs the cold air.\n"
	.string "The trail is to the {STR_VAR_2}.$"

Nests_Text_IntruderFound:
	.string "{STR_VAR_2} was hiding here, with\n"
	.string "feathers in its fur!$"

Nests_Text_IntruderGone:
	.string "{STR_VAR_1} chased it off!\n"
	.string "Trails left at the rock: {STR_VAR_2}$"

Nests_Text_AllGone:
	.string "That was the last intruder. There\n"
	.string "are wings in the air…$"

Nests_Text_BirdsAreBack:
	.string "{STR_VAR_2} and the other birds are\n"
	.string "back on their nests!$"

Nests_Text_Restored:
	.string "The nests on the rock are safe!\p"
	.string "More wild Pokémon are coming back\n"
	.string "to the snow.$"

Nests_Text_SpotsLeft:
	.string "Nests in this region's snow that\n"
	.string "are still raided: {STR_VAR_2}$"

Nests_Text_LastSpot:
	.string "That was the last one. Every nest in\n"
	.string "the region's snow is safe!$"

Hold_OnTransition::
	callnative Hold_SetPeople
	end

Hold_EventScript_OnLoad::
	callnative Hold_OnLoad
	end

Hold_EventScript_Sailor::
	lock
	faceplayer
	callnative RestorationTask_GetState
	goto_if_eq VAR_RESULT, TASK_DONE, Hold_EventScript_SailorDone
	goto_if_eq VAR_RESULT, TASK_BUSY_ELSEWHERE, Hold_EventScript_SailorBusy
	callnative RestorationTask_FindHelper
	goto_if_eq VAR_RESULT, TRUE, Hold_EventScript_SailorStarted
	callnative RestorationTask_CanAnyoneHelp
	goto_if_eq VAR_RESULT, FALSE, Hold_EventScript_SailorNoHelper
	goto_if_ne VAR_TASK_STARTED, 0, Hold_EventScript_SailorHelperGone
	msgbox Hold_Text_WillYouHelp, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Hold_EventScript_SailorLater
Hold_EventScript_SailorPick:
	msgbox Hold_Text_WhoWillHelp, MSGBOX_DEFAULT
	callnative RestorationTask_StartPicking
	special ChoosePartyMon
	waitstate
	callnative RestorationTask_PickHelper
	switch VAR_RESULT
	case HELPER_NOT_PICKED, Hold_EventScript_SailorLater
	case HELPER_NOT_ABLE, Hold_EventScript_SailorNotAble
	case HELPER_WRONG_KIND, Hold_EventScript_SailorWrongKind
	case HELPER_NOT_LOCAL, Hold_EventScript_SailorNotLocal
Hold_EventScript_SailorStarted:
	msgbox Hold_Text_HowTo, MSGBOX_DEFAULT
	release
	end

Hold_EventScript_SailorHelperGone:
	msgbox Hold_Text_HelperGone, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, Hold_EventScript_SailorLater
	goto Hold_EventScript_SailorPick

Hold_EventScript_SailorNotAble:
	msgbox Hold_Text_NotAble, MSGBOX_DEFAULT
	goto Hold_EventScript_SailorPick

Hold_EventScript_SailorWrongKind:
	msgbox Hold_Text_WrongKind, MSGBOX_DEFAULT
	goto Hold_EventScript_SailorPick

Hold_EventScript_SailorNotLocal:
	msgbox Hold_Text_NotLocal, MSGBOX_DEFAULT
	goto Hold_EventScript_SailorPick

Hold_EventScript_SailorNoHelper:
	msgbox Hold_Text_NoHelper, MSGBOX_DEFAULT
	release
	end

Hold_EventScript_SailorBusy:
	msgbox Hold_Text_BusyElsewhere, MSGBOX_DEFAULT
	release
	end

Hold_EventScript_SailorLater:
	msgbox Hold_Text_Later, MSGBOX_DEFAULT
	release
	end

Hold_EventScript_SailorDone:
	msgbox Hold_Text_Done, MSGBOX_DEFAULT
	release
	end

@ A on a hatch: the helper turns its wheel, where it has one on this side, and the sea runs into the next room
Hold_EventScript_Hatch::
	lockall
	callnative Lake_IsChasing
	goto_if_eq VAR_RESULT, FALSE, Hold_EventScript_JustAHatch
	callnative Hold_LookAtHatch
	goto_if_eq VAR_RESULT, FALSE, Hold_EventScript_WheelOnFarSide
	callnative RestorationTask_FindHelper
	playse SE_M_STRENGTH
	delay 20
	playse SE_VEND
	removeobject VAR_LAST_TALKED
	callnative Hold_Open
	msgbox Hold_Text_Opened, MSGBOX_DEFAULT
	closemessage
	goto_if_eq VAR_0x8009, 0, Hold_EventScript_End
	playse SE_M_WATERFALL
Hold_EventScript_Flood:
	callnative Hold_Flood
	delay 6
	goto_if_eq VAR_RESULT, TRUE, Hold_EventScript_Flood
	callnative Hold_MoveIn
	copyvar VAR_0x8007, VAR_RESULT
	playmoncry VAR_0x800A, CRY_MODE_NORMAL
	waitmoncry
	goto_if_eq VAR_0x8007, 0, Hold_EventScript_AllFlooded
	msgbox Hold_Text_MovesIn, MSGBOX_DEFAULT
Hold_EventScript_End:
	closemessage
	releaseall
	end

Hold_EventScript_AllFlooded:
	message Hold_Text_LastMovesIn
	waitmessage
	waitbuttonpress
	playse SE_VEND
	callnative Hold_OpenAll
	callnative RestorationTask_RewardHelper
	copyvar VAR_0x8009, VAR_RESULT
	callnative RestorationTask_Finish
	copyvar VAR_0x8007, VAR_RESULT
	playse SE_M_MORNING_SUN
	message Hold_Text_Restored
	waitmessage
	waitbuttonpress
	call_if_eq VAR_0x8007, 0, Hold_EventScript_LastSpot
	call_if_ne VAR_0x8007, 0, Hold_EventScript_SpotsLeft
	goto_if_eq VAR_0x8009, FALSE, Hold_EventScript_End
	goto RestorationTask_EventScript_MayFollow

Hold_EventScript_JustAHatch:
	msgbox Hold_Text_Hatch, MSGBOX_DEFAULT
	releaseall
	end

Hold_EventScript_WheelOnFarSide:
	msgbox Hold_Text_WheelOnFarSide, MSGBOX_DEFAULT
	releaseall
	end

Hold_EventScript_LastSpot:
	message Hold_Text_LastSpot
	waitmessage
	waitbuttonpress
	return

Hold_EventScript_SpotsLeft:
	message Hold_Text_SpotsLeft
	waitmessage
	waitbuttonpress
	return

Hold_Text_NoHelper:
	.string "This hold sank with the ship. The\n"
	.string "sea came into one room, and then\l"
	.string "the hatches rusted shut.\p"
	.string "It could be a home for so many\n"
	.string "Pokémon! If only one from this wreck\l"
	.string "could swim you to the hatches…$"

Hold_Text_WillYouHelp:
	.string "This hold sank with the ship. The\n"
	.string "sea came into one room, and then\l"
	.string "the hatches rusted shut.\p"
	.string "With water in all six rooms it could\n"
	.string "be a home for so many Pokémon!\p"
	.string "Would you ride in and open them?$"

Hold_Text_WhoWillHelp:
	.string "Who will you ride on?$"

Hold_Text_Later:
	.string "This ship isn't going anywhere.\n"
	.string "Come back when you feel like it.$"

Hold_Text_NotAble:
	.string "That one can barely float right now.\n"
	.string "Pick another one?$"

Hold_Text_WrongKind:
	.string "I don't think {STR_VAR_1} could\n"
	.string "carry you through there.$"

Hold_Text_NotLocal:
	.string "{STR_VAR_1} doesn't know its way\n"
	.string "round a wreck. It has to be a\l"
	.string "Pokémon that was caught in one.$"

Hold_Text_HowTo:
	.string "Ride {STR_VAR_1} up to a hatch and\n"
	.string "let the sea into the next room.\p"
	.string "Some have their wheel on the far\n"
	.string "side. You'll have to find another\l"
	.string "way round to those!$"

Hold_Text_HelperGone:
	.string "Your helper isn't with you! Will\n"
	.string "you ride on another one?$"

Hold_Text_BusyElsewhere:
	.string "You're in the middle of helping\n"
	.string "somewhere else! Finish that first.$"

Hold_Text_Done:
	.string "I've sailed for thirty years. This\n"
	.string "ship never had a happier crew!$"

Hold_Text_Hatch:
	.string "A steel hatch, rusted shut.$"

Hold_Text_WheelOnFarSide:
	.string "There's no wheel on this side.\n"
	.string "It only opens from the other room.$"

Hold_Text_Opened:
	.string "{STR_VAR_1} wrenched the wheel round!$"

Hold_Text_MovesIn:
	.string "{STR_VAR_2} drifted in behind the\n"
	.string "water! Rooms still dry: {STR_VAR_3}$"

Hold_Text_LastMovesIn:
	.string "{STR_VAR_2} drifted in behind the\n"
	.string "water. That was the last dry room!$"

Hold_Text_Restored:
	.string "The other hatches swung open too!\p"
	.string "More wild Pokémon are moving into\n"
	.string "the wreck.$"

Hold_Text_SpotsLeft:
	.string "Sunken holds in this region that\n"
	.string "are still shut: {STR_VAR_2}$"

Hold_Text_LastSpot:
	.string "That was the last one. Every wreck\n"
	.string "in the region is full of life!$"
