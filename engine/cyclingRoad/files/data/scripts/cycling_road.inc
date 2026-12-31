@ The timed ride over a region's Cycling Road (src/cycling_road.c). The maps' own scripts (tools/export/solvedRegion.py) set the variables first:
@ VAR_0x8004 the road's length in steps, VAR_0x8005 the ramp (1 west or north, 2 east or south).

@ Beside each ramp: offers the ride, once every trainer on the road is beaten (the maps' scripts check that)
CyclingRoad_EventScript_Timekeeper::
	lock
	faceplayer
	specialvar VAR_RESULT, GetBestCyclingRoadRide
	call_if_eq VAR_RESULT, TRUE, CyclingRoad_EventScript_TellBest
	msgbox CyclingRoad_Text_Offer, MSGBOX_YESNO
	goto_if_eq VAR_RESULT, NO, CyclingRoad_EventScript_NoRide
	special AskForCyclingRoadRide
	msgbox CyclingRoad_Text_Ready, MSGBOX_DEFAULT
	release
	end

@ Before the last trainer on the road is beaten
CyclingRoad_EventScript_TrainersFirst::
	lock
	faceplayer
	msgbox CyclingRoad_Text_TrainersFirst, MSGBOX_DEFAULT
	release
	end

CyclingRoad_EventScript_TellBest::
	msgbox CyclingRoad_Text_Best, MSGBOX_DEFAULT
	return

CyclingRoad_EventScript_NoRide::
	msgbox CyclingRoad_Text_NoRide, MSGBOX_DEFAULT
	release
	end

@ At the foot of the far ramp, after FinishCyclingRoadRide: the result, and a prize for every score from 5 to 10, each once.
@ A good ride brings the prizes of the lower scores too, if they are still to be had
CyclingRoad_EventScript_Result::
	lockall
	copyvar VAR_TEMP_3, VAR_0x8006
	copyvar VAR_TEMP_4, VAR_0x8007
	buffernumberstring STR_VAR_3, VAR_TEMP_3
	msgbox CyclingRoad_Text_Result, MSGBOX_DEFAULT
	call_if_eq VAR_TEMP_4, TRUE, CyclingRoad_EventScript_Fastest
	call_if_ge VAR_TEMP_3, 5, CyclingRoad_EventScript_Prize5
	call_if_ge VAR_TEMP_3, 6, CyclingRoad_EventScript_Prize6
	call_if_ge VAR_TEMP_3, 7, CyclingRoad_EventScript_Prize7
	call_if_ge VAR_TEMP_3, 8, CyclingRoad_EventScript_Prize8
	call_if_ge VAR_TEMP_3, 9, CyclingRoad_EventScript_Prize9
	call_if_ge VAR_TEMP_3, 10, CyclingRoad_EventScript_Prize10
	call_if_eq VAR_TEMP_3, 10, CyclingRoad_EventScript_PerfectRide
	call_if_lt VAR_TEMP_3, 10, CyclingRoad_EventScript_TryAgain
	closemessage
	releaseall
	end

CyclingRoad_EventScript_Fastest::
	msgbox CyclingRoad_Text_Fastest, MSGBOX_DEFAULT
	return

CyclingRoad_EventScript_TryAgain::
	msgbox CyclingRoad_Text_TryAgain, MSGBOX_DEFAULT
	return

CyclingRoad_EventScript_Prize5::
	goto_if_set FLAG_UNUSED_0x1DE, CyclingRoad_EventScript_Return
	msgbox CyclingRoad_Text_Prize5, MSGBOX_DEFAULT
	giveitem ITEM_X_SPEED, 3
	goto_if_eq VAR_RESULT, FALSE, CyclingRoad_EventScript_BagIsFull
	setflag FLAG_UNUSED_0x1DE
	return

CyclingRoad_EventScript_Prize6::
	goto_if_set FLAG_UNUSED_0x1DF, CyclingRoad_EventScript_Return
	msgbox CyclingRoad_Text_Prize6, MSGBOX_DEFAULT
	giveitem ITEM_SALAC_BERRY
	goto_if_eq VAR_RESULT, FALSE, CyclingRoad_EventScript_BagIsFull
	setflag FLAG_UNUSED_0x1DF
	return

CyclingRoad_EventScript_Prize7::
	goto_if_set FLAG_UNUSED_0x1E0, CyclingRoad_EventScript_Return
	msgbox CyclingRoad_Text_Prize7, MSGBOX_DEFAULT
	giveitem ITEM_QUICK_CLAW
	goto_if_eq VAR_RESULT, FALSE, CyclingRoad_EventScript_BagIsFull
	setflag FLAG_UNUSED_0x1E0
	return

CyclingRoad_EventScript_Prize8::
	goto_if_set FLAG_UNUSED_0x1E2, CyclingRoad_EventScript_Return
	msgbox CyclingRoad_Text_Prize8, MSGBOX_DEFAULT
	giveitem ITEM_CARBOS
	goto_if_eq VAR_RESULT, FALSE, CyclingRoad_EventScript_BagIsFull
	setflag FLAG_UNUSED_0x1E2
	return

CyclingRoad_EventScript_Prize9::
	goto_if_set FLAG_UNUSED_0x1E1, CyclingRoad_EventScript_Return
	msgbox CyclingRoad_Text_Prize9, MSGBOX_DEFAULT
	giveitem ITEM_POWER_ANKLET
	goto_if_eq VAR_RESULT, FALSE, CyclingRoad_EventScript_BagIsFull
	setflag FLAG_UNUSED_0x1E1
	return

CyclingRoad_EventScript_Prize10::
	goto_if_set FLAG_UNUSED_0x1E3, CyclingRoad_EventScript_Return
	msgbox CyclingRoad_Text_Prize10, MSGBOX_DEFAULT
	giveitem ITEM_CHOICE_SCARF
	goto_if_eq VAR_RESULT, FALSE, CyclingRoad_EventScript_BagIsFull
	setflag FLAG_UNUSED_0x1E3
	return

CyclingRoad_EventScript_PerfectRide::
	msgbox CyclingRoad_Text_PerfectRide, MSGBOX_DEFAULT
	return

CyclingRoad_EventScript_BagIsFull::
	msgbox CyclingRoad_Text_BagIsFull, MSGBOX_DEFAULT
	return

CyclingRoad_EventScript_Return::
	return

CyclingRoad_Text_TrainersFirst:
	.string "I time rides over the CYCLING ROAD.\p"
	.string "But there are TRAINERS up there who\n"
	.string "would stop you half way.\p"
	.string "Beat them all, then come back!$"

CyclingRoad_Text_Best:
	.string "Your fastest ride so far:\n"
	.string "{STR_VAR_2} seconds, bumps: {STR_VAR_1}.$"

CyclingRoad_Text_Offer:
	.string "I time rides over the CYCLING ROAD,\n"
	.string "from this ramp to the far one.\p"
	.string "Bumping into things costs you points.\p"
	.string "Shall I time your next ride?$"

CyclingRoad_Text_Ready:
	.string "The clock starts when your BIKE is\n"
	.string "on the ramp. Go!$"

CyclingRoad_Text_NoRide:
	.string "Take it easy, then. The view is good\n"
	.string "up there.$"

CyclingRoad_Text_Result:
	.string "Time: {STR_VAR_2} seconds.\n"
	.string "Bumps: {STR_VAR_1}.\p"
	.string "That makes {STR_VAR_3} points out of 10!$"

CyclingRoad_Text_Fastest:
	.string "It's your fastest ride so far!$"

CyclingRoad_Text_TryAgain:
	.string "There's a prize for every score\n"
	.string "from 5 to 10. Come and ride again!$"

CyclingRoad_Text_Prize5:
	.string "The prize for 5 points is yours!$"

CyclingRoad_Text_Prize6:
	.string "The prize for 6 points is yours!$"

CyclingRoad_Text_Prize7:
	.string "The prize for 7 points is yours!$"

CyclingRoad_Text_Prize8:
	.string "The prize for 8 points is yours!$"

CyclingRoad_Text_Prize9:
	.string "The prize for 9 points is yours!$"

CyclingRoad_Text_Prize10:
	.string "The prize for 10 points is yours!$"

CyclingRoad_Text_PerfectRide:
	.string "All 10 points! Nobody rides better.$"

CyclingRoad_Text_BagIsFull:
	.string "Your BAG is full. Make some room and\n"
	.string "ride that well again.$"
