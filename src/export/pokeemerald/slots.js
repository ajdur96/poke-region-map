// The pokeemerald map sections a region's places are named with, and so how many of each a region can hold.
// Existing IDs are reused, never added: a section ID and a met location are one byte.
// Plain script and Node module, like encounters/dungeonPlace.js, until F2 brings ES modules.
(() => {
'use strict';
const ids = names => names.map(s => 'MAPSEC_' + s);
const TOWN_SLOTS = ids(['LITTLEROOT_TOWN', 'OLDALE_TOWN', 'PETALBURG_CITY', 'RUSTBORO_CITY', 'DEWFORD_TOWN', 'SLATEPORT_CITY',
  'MAUVILLE_CITY', 'VERDANTURF_TOWN', 'FALLARBOR_TOWN', 'LAVARIDGE_TOWN', 'FORTREE_CITY', 'LILYCOVE_CITY', 'MOSSDEEP_CITY',
  'SOOTOPOLIS_CITY', 'PACIFIDLOG_TOWN', 'EVER_GRANDE_CITY']);
const ROUTE_SLOTS = ids(Array.from({ length:34 }, (_, i) => `ROUTE_${101 + i}`));
// 24 landmark names (DU-03): 15 Hoenn ones, then 9 Kanto dungeons an Emerald game never visits (PL-20).
// A borrowed ID needs the regions.h change tools/apply_to_pokeemerald.py makes, or the game shows FireRed's
// Kanto map while the player stands in that landmark.
const LANDMARK_SLOTS = ids(['GRANITE_CAVE', 'MT_CHIMNEY', 'PETALBURG_WOODS', 'RUSTURF_TUNNEL', 'METEOR_FALLS', 'MT_PYRE',
  'SHOAL_CAVE', 'VICTORY_ROAD', 'SKY_PILLAR', 'DESERT_RUINS', 'ANCIENT_TOMB', 'ISLAND_CAVE', 'JAGGED_PASS', 'FIERY_PATH', 'NEW_MAUVILLE',
  'VIRIDIAN_FOREST', 'MT_MOON', 'DIGLETTS_CAVE', 'ROCK_TUNNEL', 'SEAFOAM_ISLANDS', 'POKEMON_TOWER', 'CERULEAN_CAVE', 'POWER_PLANT',
  'POKEMON_MANSION']);
// Kept for a feature of the game itself, never given to a landmark
const RESERVED = ids(['SAFARI_ZONE']);

const EmeraldSlots = { TOWN_SLOTS, ROUTE_SLOTS, LANDMARK_SLOTS, RESERVED };
if (typeof module !== 'undefined' && module.exports) module.exports = EmeraldSlots;
if (typeof window !== 'undefined') window.EmeraldSlots = EmeraldSlots;
})();
