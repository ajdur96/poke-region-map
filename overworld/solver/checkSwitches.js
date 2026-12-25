// D4 tests share this: the engine swaps two runs of tiles by their order alone (engine/statueSwitches/files/src/statue_switches.c), so every cell that changes must be a pair of them with the collision it gives them,
// and no other cell may hold one. -> what is wrong, or null
'use strict';
const fs = require('fs'), path = require('path');
const ENGINE = path.join(__dirname, '..', '..', 'engine'), FILES = path.join(ENGINE, 'statueSwitches', 'files');

function swapTrouble(floors, folder, prefix){
  const meta = JSON.parse(fs.readFileSync(path.join(ENGINE, folder, 'metatiles.json'), 'utf8')), own = meta.metatiles.filter(m => m.name.startsWith('switch')), first = own[0].id, number = k => +fs.readFileSync(path.join(FILES, 'include/constants/statue_switches.h'), 'utf8').match(new RegExp(`${k}\\s+(\\d+)`))[1];
  const row = fs.readFileSync(path.join(FILES, 'src/statue_switches.c'), 'utf8').match(new RegExp(`\\{&${meta.tileset}, (\\w+), (\\w+), (\\d+), ([^}]+)\\}`)); if (!row) return 'no row in the engine\'s table';
  const bars = number(row[2]), shown = +row[3], run = 2*bars + shown, always = [...row[4].matchAll(/1 << (\d+)/g)].map(m => +m[1]); if (!row[1].startsWith(prefix) || number(row[1]) !== first || own.length !== 2*run || own.some((m, i) => m.id !== first + i)) return 'the engine\'s numbers are not the tileset\'s';
  const solid = (s, n) => n < 2*bars && (((n/bars) | 0) === s || always.includes(n % bars));
  for (const f of floors){ const after = new Map(f.switches.after); for (const [c, b] of f.blocks.entries()){ const id = b & 1023, n = id - first, a = after.get(c); if (n < 0 || n >= 2*run){ if (a !== undefined) return 'a cell that changes and is no switched tile'; continue; }
    if (n >= run || a === undefined || (a & 1023) !== id + run || ((b >> 10) & 3) !== +solid(0, n) || ((a >> 10) & 3) !== +solid(1, n) || b >> 12 !== 3 || a >> 12 !== 3) return `a cell the engine changes otherwise: ${id} at ${c}`; } }
  return null;
}

// a button wherever one is listed, showing which colour is down
const buttonsShown = (f, L) => f.switches.buttons.every(({ x, y, sets }) => (f.blocks[y*f.w + x] & 1023) === L.switch[0][2*L.bar + 1 - sets]);

module.exports = { swapTrouble, buttonsShown };
