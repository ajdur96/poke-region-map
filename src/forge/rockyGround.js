// How much of a square is exposed rock: bare ground (ESA WorldCover) on slopes, minus what the state geology maps say is
// shale or loose sediment. Geology only takes ground away: the maps show the rock under the soil, not whether it is exposed.
// Outside the lower 48 the state maps have nothing, so no ground is taken away there (the global rock map is not built in yet).
// Loadable in the browser (RockyGround) and in Node.
(function (root){
'use strict';

const MIN_DEG = 10, MIN_SHARE = 0.1;         // degrees that make bare ground a slope; below this share of the square geology isn't asked
const POINTS = 12;                           // sloping bare pixels looked up on the geology map, per square
const STATE_MAPS = 133;                      // Macrostrat's source number for the USGS State Geologic Map Compilation
const geologyUrl = (lat, lng) => `https://macrostrat.org/api/v2/geologic_units/map?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`;

// Rock names as the state maps write them
const SOFT = new Set(['shale', 'claystone', 'mudstone', 'marlstone', 'siltstone', 'siltstone mudstone', 'oil shale', 'bentonite', 'gypsum',
  'fine-grained mixed clastic', 'mudstone siltstone']);
const LOOSE = /\bsand$|sand and|gravel|clay$|silt$|alluvi|colluvi|drift|\btill\b|unconsol|\bsalt|mud$|eolian|playa|landslide|loess|peat|terrace|\blake|outwash|moraine|\bwater|\bice\b/i;

// units: the list Macrostrat returns for a point -> 'hard' | 'mixed' | 'soft' | 'loose', or null where the state maps don't say.
// Only the unit's main rocks count; a unit with both hard and soft ones is mixed.
function rockKind(units){
  const unit = (units || []).find(u => u.source_id === STATE_MAPS), m = unit && /Major:\{([^}]*)\}/.exec(unit.lith || '');
  const rocks = m ? m[1].split(/[,;]/).map(t => t.trim().toLowerCase()).filter(Boolean) : [];
  if (!rocks.length) return null;
  const kinds = new Set(rocks.map(t => t === 'sandstone mudstone' ? 'mixed' : LOOSE.test(t) ? 'loose' : SOFT.has(t) ? 'soft' : 'hard'));
  return kinds.size === 1 ? [...kinds][0] : 'mixed';
}

// slopeBare: share of the square that is bare and at least MIN_DEG steep; kinds: rockKind of each point looked up.
// -> { slopeBare, rock, geology, share }: rock = share of the points that stay (unknown ground stays), geology = points the maps knew
function rockyShare(slopeBare, kinds){
  const stays = kinds.filter(k => k !== 'soft' && k !== 'loose').length, rock = kinds.length ? stays/kinds.length : 1;
  return { slopeBare, rock:+rock.toFixed(3), geology:kinds.filter(Boolean).length, share:+(slopeBare*rock).toFixed(3) };
}

const api = { MIN_DEG, MIN_SHARE, POINTS, geologyUrl, rockKind, rockyShare };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.RockyGround = api;
})(typeof self !== 'undefined' ? self : this);
