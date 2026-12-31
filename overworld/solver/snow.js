// Which squares lie under snow, and how deep. Where the yearly mean temperature is at or below the same limit as for peaks
// (dungeonStyles.json, peaks.snowBelow) snow is deep; it thins out over the squares next to it, one level to a square, because
// the game draws everything on the screen in the colours of the map the player stands on. Drawn by colours alone (engine/peakSnow):
// every square is solved as if it were green.
'use strict';
const DEEP = 3, OUT = [[1, 0], [0, 1], [-1, 0], [0, -1]], key = (x, y) => `${x},${y}`;

// squares: [{ x, y }], temp(x, y) -> °C, or null where unknown. Gives each square under snow a level, snow: 1 (thin) to 3 (deep)
function laySnow(squares, temp, below){
  const by = new Map(squares.map(q => [key(q.x, q.y), q])); let edge = squares.filter(q => { const t = temp(q.x, q.y); return t !== null && Number.isFinite(t) && t <= below; });
  for (const q of edge) q.snow = DEEP;
  for (let level = DEEP - 1; level > 0; level--){
    const next = new Set(edge.flatMap(q => OUT.map(([dx, dy]) => by.get(key(q.x + dx, q.y + dy)))).filter(q => q && !q.snow));
    for (const q of next) q.snow = level;
    edge = [...next];
  }
  return squares;
}
module.exports = { laySnow, DEEP };
