-- Scripted walk on Route 101 for tests/emu/walkTest.py (mGBA scripting API, 0.10+).
-- walkConfig.lua (written by walkTest.py next to this file) sets SAVEBLOCK1_PTR, ROUTE101, OLDALE, START.
-- gSaveBlock1Ptr->pos (s16 x, y) is at +0 and location.mapGroup / mapNum (s8) at +4 / +5 (include/global.h).

-- folder of this script (walkTest.py also runs mGBA from it, so "" works as a fallback)
local okInfo, info = pcall(function() return debug.getinfo(1, "S").source end)
local dir = (okInfo and info and info:sub(2):match("(.*[/\\])")) or ""
dofile(dir .. "walkConfig.lua")

local K = C.GBA_KEY
-- {name, key, expected {x, y}, expected map} ; positions are Route 101 coordinates unless the map says otherwise
local STEPS = {
  {"path east 1",              K.RIGHT, {9, 3}},
  {"path east 2",              K.RIGHT, {10, 3}},
  {"path east 3",              K.RIGHT, {11, 3}},
  {"path north 1",             K.UP,    {11, 2}},
  {"path north 2",             K.UP,    {11, 1}},
  {"fence blocks east",        K.RIGHT, {11, 1}},
  {"path north 3",             K.UP,    {11, 0}},
  {"connection into Oldale",   K.UP,    nil, OLDALE},
  {"connection back to 101",   K.DOWN,  {11, 0}},
  {"south 1",                  K.DOWN,  {11, 1}},
  {"south 2",                  K.DOWN,  {11, 2}},
  {"south 3",                  K.DOWN,  {11, 3}},
  {"south 4",                  K.DOWN,  {11, 4}},
  {"south 5",                  K.DOWN,  {11, 5}},
  {"west 1",                   K.LEFT,  {10, 5}},
  {"west 2",                   K.LEFT,  {9, 5}},
  {"west 3",                   K.LEFT,  {8, 5}},
  {"ledge hop down",           K.DOWN,  {8, 7}},
  {"ledge blocks climbing up", K.UP,    {8, 7}},
}

local HOLD_MAX, SETTLE, BOOT_MAX = 40, 48, 7200
local result = {ok = false, steps = {}}
local phase, frame, stepIndex, holdFrames, settleFrames, before = "boot", 0, 1, 0, 0, nil

local function s16(v) if v >= 0x8000 then return v - 0x10000 end return v end
local function s8(v) if v >= 0x80 then return v - 0x100 end return v end

local function state()
  local p = emu:read32(SAVEBLOCK1_PTR)
  if p < 0x02000000 or p >= 0x04000000 then return nil end
  return {x = s16(emu:read16(p)), y = s16(emu:read16(p + 2)), group = s8(emu:read8(p + 4)), num = s8(emu:read8(p + 5))}
end

local function onMap(s, m) return s and s.group == m[1] and s.num == m[2] end
local function fmt(s) return s and string.format("map %d.%d (%d, %d)", s.group, s.num, s.x, s.y) or "no save block" end

local function finish(err)
  emu:clearKeys(0x3FF)
  result.error = err
  if not err then
    result.ok = true
    for _, s in ipairs(result.steps) do if not s.ok then result.ok = false end end
  end
  emu:screenshot(dir .. "end.png")
  local f = io.open(dir .. "walkResult.json", "w")
  local parts = {}
  for _, s in ipairs(result.steps) do
    table.insert(parts, string.format('{"name": "%s", "ok": %s, "expected": "%s", "got": "%s"}',
      s.name, tostring(s.ok), s.expected, s.got))
  end
  f:write(string.format('{"ok": %s, "error": %s, "steps": [%s]}\n', tostring(result.ok),
    err and ('"' .. err .. '"') or "null", table.concat(parts, ", ")))
  f:close()
  console:log("walk test finished: " .. tostring(result.ok))
  phase = "done"
  if emu.quit then pcall(function() emu:quit() end) end
  os.exit(result.ok and 0 or 1)
end

callbacks:add("frame", function()
  frame = frame + 1
  if phase == "done" then return end
  local s = state()

  if phase == "boot" then
    -- press A briefly every 20 frames (skips the intro, title screen and main menu) until on Route 101
    if onMap(s, ROUTE101) and s.x == START[1] and s.y == START[2] then
      emu:clearKeys(0x3FF)
      phase, settleFrames = "arrive", 0
    elseif frame > BOOT_MAX then
      finish("never reached Route 101 at the start tile; last " .. fmt(s))
    elseif frame % 20 == 0 then
      emu:addKey(K.A)
    elseif frame % 20 == 2 then
      emu:clearKey(K.A)
    end
  elseif phase == "arrive" then
    settleFrames = settleFrames + 1
    if settleFrames >= 180 then  -- fade-in and map load
      emu:screenshot(dir .. "start.png")
      console:log("on Route 101 at frame " .. frame)
      phase, holdFrames = "hold", 0
      before = s
    end
  elseif phase == "hold" then
    local step = STEPS[stepIndex]
    if holdFrames == 0 then before = s; emu:addKey(step[2]) end
    holdFrames = holdFrames + 1
    local moved = s and before and (s.x ~= before.x or s.y ~= before.y or s.num ~= before.num or s.group ~= before.group)
    if moved or holdFrames >= HOLD_MAX then
      emu:clearKey(step[2])
      phase, settleFrames = "settle", 0
    end
  elseif phase == "settle" then
    settleFrames = settleFrames + 1
    if settleFrames >= SETTLE then
      local step = STEPS[stepIndex]
      local wantMap = step[4] or ROUTE101
      local ok = onMap(s, wantMap) and (step[3] == nil or (s.x == step[3][1] and s.y == step[3][2]))
      local expected = string.format("map %d.%d", wantMap[1], wantMap[2])
      if step[3] then expected = expected .. string.format(" (%d, %d)", step[3][1], step[3][2]) end
      table.insert(result.steps, {name = step[1], ok = ok, expected = expected, got = fmt(s)})
      console:log((ok and "PASS " or "FAIL ") .. step[1] .. ": " .. fmt(s))
      stepIndex = stepIndex + 1
      if not ok or stepIndex > #STEPS then finish(nil) else phase, holdFrames = "hold", 0 end
    end
  end
end)
