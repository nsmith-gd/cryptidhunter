// The Level 1 listening page's rows (#183): one per cue in docs/audio/l01-tunnel-priorities.md, in
// the same order. Each lists what is in the build today and the CC0 candidate clips under
// public/audio/l01/<cue>/ (built by tools/build-audio-l01.py; credits in each folder's CREDITS.md,
// written from SOURCES below by tools/credits-audio-l01.mjs).

export const SOURCES = {
  gbox: { title: 'Footsteps', author: 'GboxMikeFozzy', url: 'https://opengameart.org/content/footsteps-0' },
  rd100: { title: '100 CC0 SFX #2', author: 'rubberduck', url: 'https://opengameart.org/content/100-cc0-sfx-2' },
  rdCreature: { title: '80 CC0 creature SFX', author: 'rubberduck', url: 'https://opengameart.org/content/80-cc0-creature-sfx' },
  rdCreature2: { title: '80 CC0 creture SFX #2', author: 'rubberduck', url: 'https://opengameart.org/content/80-cc0-creture-sfx-2' },
  rdWater: { title: '40 CC0 water / splash / slime SFX', author: 'rubberduck', url: 'https://opengameart.org/content/40-cc0-water-splash-slime-sfx' },
  rdLoops: { title: '30 CC0 SFX loops', author: 'rubberduck', url: 'https://opengameart.org/content/30-cc0-sfx-loops' },
  rdMetal: { title: '100 CC0 metal and wood SFX', author: 'rubberduck', url: 'https://opengameart.org/content/100-cc0-metal-and-wood-sfx' },
  gmason: { title: 'underwater or space engine rumble', author: 'gmason', url: 'https://opengameart.org/content/underwater-or-space-engine-rumble' },
  techiew: { title: 'Ambient horror', author: 'techiew', url: 'https://opengameart.org/content/ambient-horror' },
  ogrebane: { title: 'Dark Ambiences', author: 'Ogrebane', url: 'https://opengameart.org/content/dark-ambiences' },
  jagged: { title: 'Loopable Dungeon Ambience', author: 'JaggedStone', url: 'https://opengameart.org/content/loopable-dungeon-ambience' },
  scrapes: { title: 'Scrapes', author: 'AntumDeluge', url: 'https://opengameart.org/content/scrapes' },
  ghost: { title: 'Ghost breath', author: 'qubodup', url: 'https://opengameart.org/content/ghost-breath' },
  cavein: { title: 'Cave In', author: 'StarNinjas', url: 'https://opengameart.org/content/cave-in' },
  rumble: { title: 'rumble fx', author: 'cinameng', url: 'https://opengameart.org/content/rumble-fx' },
  lowrumble: { title: 'Low Rumbling', author: 'Musheran', url: 'https://opengameart.org/content/low-rumbling' },
  drips: { title: 'Dripping water loop', author: 'Independent.nu (submitted by qubodup)', url: 'https://opengameart.org/content/dripping-water-loop' },
  traffic: { title: 'High traffic road sounds', author: 'IgnasD', url: 'https://opengameart.org/content/high-traffic-road-sounds' },
  wind: { title: 'Mild Wind Background Noise', author: 'Bashar3A', url: 'https://opengameart.org/content/mild-wind-background-noise' },
  steam: { title: 'Steam release sounds', author: 'bart', url: 'https://opengameart.org/content/steam-release-sounds' },
};

// c(file, label, sources, from): one candidate. from = the original file name(s) in the pack.
const c = (file, label, src, from) => ({ file, label, src: [].concat(src), from });

export const ROWS = [
  { cue: 'footsteps-walk', n: 1, tier: 'must', title: 'Footsteps, walk (dry)', where: 'Everywhere dry: stair foot, junction, side passages, grate, exit', trigger: 'Player stride', kind: 'pos', today: null, cands: [
    c('concrete-a', 'Concrete A (scuffed)', 'gbox', '03–06-footstep.ogg, sequenced'), c('concrete-b', 'Concrete B (firmer)', 'rd100', 'sfx100v2_footstep_01/02.ogg, sequenced')] },
  { cue: 'dread-layer', n: 2, tier: 'must', title: 'Dread layer', where: 'Long dark stretches: junction → pump room, culvert detour, east side passage', trigger: 'Fear value', kind: 'bed', today: null, dread: true, cands: [
    c('drone-deep', 'Deep drone, base', 'gmason', 'deep_rumble.ogg, 5–25 s'), c('drone-horror', 'Horror drone, base', 'techiew', 'ambient_horror_0.ogg, 0–20 s'), c('grain-dark', 'Dark grain, top layer', 'ogrebane', 'ambience-1.wav')] },
  { cue: 'room-tone', n: 3, tier: 'must', title: 'Tunnel room tone', where: 'Whole level, from the stair down', trigger: 'attempt-start', kind: 'bed', today: null, cands: [
    c('dungeon', 'Dungeon air', 'jagged', 'dungeon_ambient_1_0.ogg, 0–20 s'), c('hollow-a', 'Hollow hum A', 'rd100', 'sfx100v2_loop_ambient_01.ogg'), c('hollow-b', 'Hollow hum B', 'rdLoops', 'ambient_01.ogg')] },
  { cue: 'retreat-chitter', n: 4, inGame: { file: 'chitter-scuttle-a', trigger: 'fires when something startles it and it bolts (startled)' }, tier: 'must', title: 'Retreat: chitter + scuttle', where: 'Wherever it shows: junction, side passages, grate, pump-room door', trigger: 'creature startled', kind: 'pos', today: null, cands: [
    c('chitter-scuttle-a', 'Chitter + scuttle A', ['rdCreature', 'scrapes'], 'bug_02.ogg + scrape-3.ogg'), c('chitter-scuttle-b', 'Chitter + scuttle B', ['rdCreature2', 'scrapes'], 'bug_07.ogg + bug_05.ogg + scrape-6.ogg'), c('chitter-only', 'Chitter only', 'rdCreature', 'bug_04.ogg')] },
  { cue: 'wheel-reveal', n: 5, inGame: { file: 'breath-creak', trigger: 'fires at the pump-room wheel reveal' }, tier: 'must', title: 'Pump-room wheel reveal', where: 'Pump room, against the wheel', trigger: 'creature reveal', kind: 'pos', today: null, cands: [
    c('breath-creak', 'Breath, creak, click', ['rdCreature', 'rdMetal', 'rdCreature2'], 'breath.ogg + metal_open_01.ogg + bug_09.ogg'), c('ghost-breath', 'Long breath', 'ghost', 'ghostbreath.flac')] },
  { cue: 'collapse', n: 6, tier: 'must', title: 'Collapse rumble', where: 'Stair, first attempt', trigger: 'entrance-collapsed', kind: 'pos', today: 'rumble', cands: [
    c('cave-in', 'Cave-in (debris)', 'cavein', 'cave_in_-_starninjas_0.ogg'), c('rumble-long', 'Long rumble', 'rumble', 'rumble.wav, 0–7 s'), c('low-rumbling', 'Low rumbling', 'lowrumble', 'low-rumbling-176033.mp3, 0–7 s')] },
  { cue: 'footsteps-wet', n: 7, tier: 'must', title: 'Footsteps, wet / wading', where: 'Flooded culvert, puddled stretches', trigger: 'Player stride in water', kind: 'pos', today: null, cands: [
    c('wading-a', 'Wet steps', 'rd100', 'sfx100v2_footstep_wet_01–03.ogg, sequenced'), c('splashes', 'Splashing steps', 'rdWater', 'splash_02/03.ogg, sequenced')] },
  { cue: 'edge-of-light', n: 8, inGame: { file: 'scrapes-a', trigger: 'repeats every 3-5 s while it is out at the edge of your light (showing or creeping), within 28 m' }, tier: 'must', title: 'Creature at the edge of the light', where: 'Vantage points: junction, side passages, grate, pump-room doorway', trigger: 'creature showing / emerging', kind: 'pos', today: null, cands: [
    c('scrapes-a', 'Claw scrapes A', 'scrapes', 'scrape-1.ogg + scrape-5.ogg'), c('scrapes-b', 'Claw scrapes B', 'scrapes', 'scrape-7.ogg + scrape-2.ogg')] },
  { cue: 'drips', n: 9, tier: 'must', title: 'Drips and settling', where: 'Everywhere; denser in the culvert and pump room', trigger: 'Ambient scheduler (not heard by the creature)', kind: 'pos', today: null, cands: [
    c('basement-drips', 'Basement drips', 'drips', 'atmosbasement.mp3_.flac, 0–15 s')] },
  { cue: 'silence', n: 10, tier: 'should', title: 'Silence on purpose', where: 'Before the reveal; after the collapse; first steps into the culvert', trigger: 'reveal, entrance-collapsed, place-found culvert', kind: 'bed', today: null, silence: true, cands: [] },
  { cue: 'grate', n: 11, tier: 'should', title: 'Streetlight grate: traffic and wind', where: 'The grate (east); heard from the passage leading to it', trigger: 'place-found grate; loop at the grate', kind: 'pos', today: null, cands: [
    c('traffic', 'Traffic above', 'traffic', 'gatve Varniu_2.ogg, 10–25 s'), c('highway', 'Distant road', 'rd100', 'sfx100v2_loop_highway.ogg'), c('wind', 'Wind through bars', 'wind', 'wind background noise 2.wav, 5–20 s')] },
  { cue: 'steam', n: 12, tier: 'should', title: 'Steam-main hiss', where: 'Steam alcove', trigger: 'Near the heat source (warming)', kind: 'pos', today: null, cands: [
    c('hiss-a', 'Hiss A', 'steam', 'steam hisses - Marker #2.wav'), c('hiss-b', 'Hiss B', 'steam', 'steam hisses - Marker #4.wav'), c('air', 'Soft air', 'rd100', 'sfx100v2_air_01.ogg')] },
  { cue: 'culvert-water', n: 13, tier: 'should', title: 'Culvert water', where: 'Flooded culvert', trigger: 'Loop at the culvert', kind: 'pos', today: null, cands: [
    c('flow-a', 'Moving water A', 'rd100', 'sfx100v2_loop_water_02.ogg'), c('flow-b', 'Moving water B', 'rdWater', 'loop_water_02.ogg'), c('flowing', 'Trickle', 'rdLoops', 'water_flowing.ogg')] },
  { cue: 'notices', n: 14, inGame: { file: 'intake', trigger: 'fires when it notices you (its awareness crosses "aware"), at most once every 20 s' }, tier: 'should', title: 'Creature notices you', where: 'Where it first sees you: junction, side passages', trigger: 'New event: perception crosses "aware"', kind: 'pos', today: null, cands: [
    c('intake', 'Sharp intake', 'rdCreature2', 'breath_02.ogg'), c('sniff', 'Sniff', 'rdCreature', 'nose.ogg')] },
  { cue: 'flinch', n: 15, inGame: { file: 'hiss-spit', trigger: 'fires when your torch lands on it (flinch)' }, tier: 'should', title: 'Creature flinch', where: 'Any vantage point', trigger: 'creature flinch', kind: 'pos', today: null, cands: [
    c('hiss-spit', 'Spitting hiss', 'rdCreature', 'spit_02.ogg'), c('hiss-air', 'Breathy hiss', 'rd100', 'sfx100v2_air_02.ogg')] },
  { cue: 'footsteps-crouch', n: 16, tier: 'should', title: 'Footsteps, crouch', where: 'Anywhere; best taught near the junction', trigger: 'Player stride while crouching', kind: 'pos', today: null, cands: [
    c('concrete-soft', 'Soft, slow steps', 'gbox', '01-footstep_0.ogg + 02-footstep.ogg, sequenced, −10 dB')] },
  { cue: 'footsteps-sprint', n: 17, tier: 'should', title: 'Footsteps, sprint', where: 'Anywhere dry', trigger: 'Player stride while sprinting', kind: 'pos', today: null, cands: [
    c('concrete-fast', 'Fast, heavy steps', 'gbox', '03–06-footstep.ogg, sequenced fast')] },
  { cue: 'exit-shaft', n: 18, tier: 'should', title: 'Exit shaft air', where: 'Exit ladder (shaft 3), from the last side passage', trigger: 'Loop at the exit', kind: 'pos', today: null, cands: [
    c('draught', 'Draught', 'wind', 'wind background noise 2.wav, 25–37 s'), c('air-street', 'Air + far street', 'rd100', 'sfx100v2_loop_ambient_04.ogg + air_01.ogg')] },
  { cue: 'pump-room', n: 19, tier: 'could', title: 'Pump-room tone', where: 'Pump room', trigger: 'Loop at the pump room', kind: 'pos', today: null, cands: [
    c('pump', 'Dead pump', 'rdLoops', 'pump_01.ogg'), c('machine-hum', 'Machine hum', 'rd100', 'sfx100v2_loop_machine_01.ogg')] },
  { cue: 'gone', n: 20, inGame: { file: 'far-scrape', trigger: 'fires quietly where it was last seen when it has gone for the night' }, tier: 'could', title: 'Creature gone', where: 'Wherever it was last', trigger: 'creature gone', kind: 'pos', today: null, far: true, cands: [
    c('far-scrape', 'One far scrape', 'scrapes', 'scrape-8.ogg')] },
  { cue: 'footsteps-stair', n: 21, tier: 'could', title: 'Footsteps, stair', where: 'Stair (before the collapse; later runs)', trigger: 'Player stride on the stair', kind: 'pos', today: null, cands: [
    c('hollow-treads', 'Hollow treads', 'rd100', 'sfx100v2_footstep_wood_02/04.ogg, sequenced')] },
  { cue: 'ladder', n: 22, tier: 'could', title: 'Ladder climb', where: 'Exit ladder', trigger: 'escaped (ladder)', kind: 'pos', today: null, cands: [
    c('rungs', 'Iron rungs', 'rdMetal', 'metal_hit_01/02.ogg, sequenced')] },
];
