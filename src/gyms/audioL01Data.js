// The Level 1 listening page's rows (#183): one per cue in docs/audio/l01-tunnel-priorities.md, in
// the same order. Each lists what is in the build (#215: build = the clip(s) the tunnel plays, what
// triggers them and where to walk to hear them; status 'in build' or 'not yet') and the CC0 candidate clips under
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
  { cue: 'footsteps-walk', n: 1, build: { status: 'in build', files: ['concrete-a'], trigger: "one step per stride on the dry floor; they stop when you stop (#211)", hear: "Anywhere dry: walk from the stair foot to the painted junction" }, tier: 'must', title: 'Footsteps, walk (dry)', where: 'Everywhere dry: stair foot, junction, side passages, grate, exit', trigger: 'Player stride', kind: 'pos', cands: [
    c('concrete-a', 'Concrete A (scuffed)', 'gbox', '03–06-footstep.ogg, sequenced'), c('concrete-b', 'Concrete B (firmer)', 'rd100', 'sfx100v2_footstep_01/02.ogg, sequenced')] },
  { cue: 'dread-layer', n: 2, build: { status: 'in build', files: ['drone-deep', 'grain-dark'], trigger: "rises with your fear and with time out of the light, silent in a light pool; the grain joins past halfway (#212)", hear: "Torch off in the passage from the painted junction to the pump room" }, tier: 'must', title: 'Dread layer', where: 'Long dark stretches: junction → pump room, culvert detour, east side passage', trigger: 'Fear value', kind: 'bed',  dread: true, cands: [
    c('drone-deep', 'Deep drone, base', 'gmason', 'deep_rumble.ogg, 5–25 s'), c('drone-horror', 'Horror drone, base', 'techiew', 'ambient_horror_0.ogg, 0–20 s'), c('grain-dark', 'Dark grain, top layer', 'ogrebane', 'ambience-1.wav')] },
  { cue: 'room-tone', n: 3, build: { status: 'in build', files: ['dungeon'], trigger: "a hollow air bed across the whole level once you are down the stair (#210)", hear: "Anywhere past the stair foot" }, tier: 'must', title: 'Tunnel room tone', where: 'Whole level, from the stair down', trigger: 'attempt-start', kind: 'bed', cands: [
    c('dungeon', 'Dungeon air', 'jagged', 'dungeon_ambient_1_0.ogg, 0–20 s'), c('hollow-a', 'Hollow hum A', 'rd100', 'sfx100v2_loop_ambient_01.ogg'), c('hollow-b', 'Hollow hum B', 'rdLoops', 'ambient_01.ogg')] },
  { cue: 'retreat-chitter', n: 4, build: { status: 'in build', files: ['chitter-scuttle-a'], trigger: "when something startles it and it bolts (startled), at the creature (#213)", hear: "Rush it or put your beam on it where it shows: the junction or a side passage" }, tier: 'must', title: 'Retreat: chitter + scuttle', where: 'Wherever it shows: junction, side passages, grate, pump-room door', trigger: 'creature startled', kind: 'pos', cands: [
    c('chitter-scuttle-a', 'Chitter + scuttle A', ['rdCreature', 'scrapes'], 'bug_02.ogg + scrape-3.ogg'), c('chitter-scuttle-b', 'Chitter + scuttle B', ['rdCreature2', 'scrapes'], 'bug_07.ogg + bug_05.ogg + scrape-6.ogg'), c('chitter-only', 'Chitter only', 'rdCreature', 'bug_04.ogg')] },
  { cue: 'wheel-reveal', n: 5, build: { status: 'in build', files: ['breath-creak'], trigger: "at the pump-room wheel reveal, after the bed hushes (#213, #212)", hear: "The pump room, on your first sighting" }, tier: 'must', title: 'Pump-room wheel reveal', where: 'Pump room, against the wheel', trigger: 'creature reveal', kind: 'pos', cands: [
    c('breath-creak', 'Breath, creak, click', ['rdCreature', 'rdMetal', 'rdCreature2'], 'breath.ogg + metal_open_01.ogg + bug_09.ogg'), c('ghost-breath', 'Long breath', 'ghost', 'ghostbreath.flac')] },
  { cue: 'collapse', n: 6, build: { status: 'in build', files: ['cave-in'], trigger: "when the entrance collapses behind you, then 4.5 s of near-silence (#212)", hear: "The entrance stair, on your first trip down" }, tier: 'must', title: 'Collapse rumble', where: 'Stair, first attempt', trigger: 'entrance-collapsed', kind: 'pos', cands: [
    c('cave-in', 'Cave-in (debris)', 'cavein', 'cave_in_-_starninjas_0.ogg'), c('rumble-long', 'Long rumble', 'rumble', 'rumble.wav, 0–7 s'), c('low-rumbling', 'Low rumbling', 'lowrumble', 'low-rumbling-176033.mp3, 0–7 s')] },
  { cue: 'footsteps-wet', n: 7, build: { status: 'in build', files: ['wading-a'], trigger: "one step per stride while you are in water (#211)", hear: "The flooded culvert, south of the pump room" }, tier: 'must', title: 'Footsteps, wet / wading', where: 'Flooded culvert, puddled stretches', trigger: 'Player stride in water', kind: 'pos', cands: [
    c('wading-a', 'Wet steps', 'rd100', 'sfx100v2_footstep_wet_01–03.ogg, sequenced'), c('splashes', 'Splashing steps', 'rdWater', 'splash_02/03.ogg, sequenced')] },
  { cue: 'edge-of-light', n: 8, build: { status: 'in build', files: ['scrapes-a'], trigger: "every 3 to 5 s while it is out at the edge of your light, within 28 m (#213)", hear: "Stand still where it shows: the junction, side passages, the grate" }, tier: 'must', title: 'Creature at the edge of the light', where: 'Vantage points: junction, side passages, grate, pump-room doorway', trigger: 'creature showing / emerging', kind: 'pos', cands: [
    c('scrapes-a', 'Claw scrapes A', 'scrapes', 'scrape-1.ogg + scrape-5.ogg'), c('scrapes-b', 'Claw scrapes B', 'scrapes', 'scrape-7.ogg + scrape-2.ogg')] },
  { cue: 'drips', n: 9, build: { status: 'in build', files: ['basement-drips'], trigger: "single drips at random times around you, denser at the culvert and the pump room (#210)", hear: "Everywhere; densest in the pump room" }, tier: 'must', title: 'Drips and settling', where: 'Everywhere; denser in the culvert and pump room', trigger: 'Ambient scheduler (not heard by the creature)', kind: 'pos', cands: [
    c('basement-drips', 'Basement drips', 'drips', 'atmosbasement.mp3_.flac, 0–15 s')] },
  { cue: 'silence', n: 10, build: { status: 'in build', files: [], trigger: "every bed ducks almost to nothing: 4.5 s after the collapse, 3.5 s on your first steps into the culvert water, 5 s before the pump-room reveal (#212)", hear: "Step into the culvert water for the first time" }, tier: 'should', title: 'Silence on purpose', where: 'Before the reveal; after the collapse; first steps into the culvert', trigger: 'reveal, entrance-collapsed, place-found culvert', kind: 'bed',  silence: true, cands: [] },
  { cue: 'grate', n: 11, build: { status: 'in build', files: ['traffic', 'wind'], trigger: "looping at the grate, heard down the passages from 36 m away by tunnel (#228, #214)", hear: "Walk east from the painted junction toward the grate" }, tier: 'should', title: 'Streetlight grate: traffic and wind', where: 'The grate (east); heard from the passage leading to it', trigger: 'place-found grate; loop at the grate', kind: 'pos', cands: [
    c('traffic', 'Traffic above', 'traffic', 'gatve Varniu_2.ogg, 10–25 s'), c('highway', 'Distant road', 'rd100', 'sfx100v2_loop_highway.ogg'), c('wind', 'Wind through bars', 'wind', 'wind background noise 2.wav, 5–20 s')] },
  { cue: 'steam', n: 12, build: { status: 'in build', files: ['air', 'hiss-a'], trigger: "the steam main’s soft hiss, plus a hiss burst every 2 to 4.5 s; louder and about every second while you warm at it (#228, #214)", hear: "The warm alcove, east of the pump room" }, tier: 'should', title: 'Steam-main hiss', where: 'Steam alcove', trigger: 'Near the heat source (warming)', kind: 'pos', cands: [
    c('hiss-a', 'Hiss A', 'steam', 'steam hisses - Marker #2.wav'), c('hiss-b', 'Hiss B', 'steam', 'steam hisses - Marker #4.wav'), c('air', 'Soft air', 'rd100', 'sfx100v2_air_01.ogg')] },
  { cue: 'culvert-water', n: 13, build: { status: 'in build', files: ['flow-a'], trigger: "looping at the culvert, heard from 28 m away by tunnel (#228, #214)", hear: "South of the pump room" }, tier: 'should', title: 'Culvert water', where: 'Flooded culvert', trigger: 'Loop at the culvert', kind: 'pos', cands: [
    c('flow-a', 'Moving water A', 'rd100', 'sfx100v2_loop_water_02.ogg'), c('flow-b', 'Moving water B', 'rdWater', 'loop_water_02.ogg'), c('flowing', 'Trickle', 'rdLoops', 'water_flowing.ogg')] },
  { cue: 'notices', n: 14, build: { status: 'in build', files: ['intake'], trigger: "when it notices you (its awareness crosses \"aware\"), at most once every 20 s (#213)", hear: "The junction or the side passages, the first time it sees you" }, tier: 'should', title: 'Creature notices you', where: 'Where it first sees you: junction, side passages', trigger: 'New event: perception crosses "aware"', kind: 'pos', cands: [
    c('intake', 'Sharp intake', 'rdCreature2', 'breath_02.ogg'), c('sniff', 'Sniff', 'rdCreature', 'nose.ogg')] },
  { cue: 'flinch', n: 15, build: { status: 'in build', files: ['hiss-spit'], trigger: "when your torch lands on it (flinch) (#213)", hear: "Put your beam on it wherever it shows" }, tier: 'should', title: 'Creature flinch', where: 'Any vantage point', trigger: 'creature flinch', kind: 'pos', cands: [
    c('hiss-spit', 'Spitting hiss', 'rdCreature', 'spit_02.ogg'), c('hiss-air', 'Breathy hiss', 'rd100', 'sfx100v2_air_02.ogg')] },
  { cue: 'footsteps-crouch', n: 16, build: { status: 'in build', files: ['concrete-soft'], trigger: "one step per stride while crouched (hold C or Ctrl) (#211)", hear: "Crouch-walk anywhere dry" }, tier: 'should', title: 'Footsteps, crouch', where: 'Anywhere; best taught near the junction', trigger: 'Player stride while crouching', kind: 'pos', cands: [
    c('concrete-soft', 'Soft, slow steps', 'gbox', '01-footstep_0.ogg + 02-footstep.ogg, sequenced, −10 dB')] },
  { cue: 'footsteps-sprint', n: 17, build: { status: 'in build', files: ['concrete-fast'], trigger: "one step per stride while sprinting (hold Shift) (#211)", hear: "Sprint anywhere dry" }, tier: 'should', title: 'Footsteps, sprint', where: 'Anywhere dry', trigger: 'Player stride while sprinting', kind: 'pos', cands: [
    c('concrete-fast', 'Fast, heavy steps', 'gbox', '03–06-footstep.ogg, sequenced fast')] },
  { cue: 'exit-shaft', n: 18, build: { status: 'in build', files: ['draught', 'air-street'], trigger: "the draught carries 64 m by tunnel and leads you turn by turn to the ladder; street air near the shaft (#214, #228)", hear: "From the lower junction south-east to the exit ladder" }, tier: 'should', title: 'Exit shaft air', where: 'Exit ladder (shaft 3), from the last side passage', trigger: 'Loop at the exit', kind: 'pos', cands: [
    c('draught', 'Draught', 'wind', 'wind background noise 2.wav, 25–37 s'), c('air-street', 'Air + far street', 'rd100', 'sfx100v2_loop_ambient_04.ogg + air_01.ogg')] },
  { cue: 'pump-room', n: 19, build: { status: 'in build', files: ['pump'], trigger: "looping in the pump room, heard from 24 m away by tunnel (#228, #214)", hear: "The pump room" }, tier: 'could', title: 'Pump-room tone', where: 'Pump room', trigger: 'Loop at the pump room', kind: 'pos', cands: [
    c('pump', 'Dead pump', 'rdLoops', 'pump_01.ogg'), c('machine-hum', 'Machine hum', 'rd100', 'sfx100v2_loop_machine_01.ogg')] },
  { cue: 'gone', n: 20, build: { status: 'in build', files: ['far-scrape'], trigger: "quietly, where it was last seen, when it has gone for the night (#213)", hear: "After it leaves for the night" }, tier: 'could', title: 'Creature gone', where: 'Wherever it was last', trigger: 'creature gone', kind: 'pos',  far: true, cands: [
    c('far-scrape', 'One far scrape', 'scrapes', 'scrape-8.ogg')] },
  { cue: 'footsteps-stair', n: 21, build: { status: 'in build', files: ['hollow-treads'], trigger: "one step per stride on the entrance stair (#211)", hear: "The entrance stair, before it collapses" }, tier: 'could', title: 'Footsteps, stair', where: 'Stair (before the collapse; later runs)', trigger: 'Player stride on the stair', kind: 'pos', cands: [
    c('hollow-treads', 'Hollow treads', 'rd100', 'sfx100v2_footstep_wood_02/04.ogg, sequenced')] },
  { cue: 'ladder', n: 22, build: { status: 'in build', files: ['rungs'], trigger: "when you climb out at the exit ladder (escaped), then the hatch clanks open (#228)", hear: "Climb out at the exit ladder" }, tier: 'could', title: 'Ladder climb', where: 'Exit ladder', trigger: 'escaped (ladder)', kind: 'pos', cands: [
    c('rungs', 'Iron rungs', 'rdMetal', 'metal_hit_01/02.ogg, sequenced')] },
  { cue: 'presence', n: 23, build: { status: 'in build', files: ['breath-slow', 'breath-deep', 'exhale-wet', 'murmur', 'hum', 'shuffle', 'shuffle-b'], trigger: "from where the creature is, carried down the tunnels: rare and muffled in its den, more often and clearer as it creeps out, close breathing at the edge of your light that stops when you stop, fading as it leaves (#267)", hear: "Torch off at the heron-mural junction, stand still; or use the presence controls below" }, tier: 'should', title: 'Creature presence', where: 'Wherever it is: its den, the passage it creeps along, the edge of your light', trigger: 'Creature state and position, by tunnel', kind: 'pos', presence: true, cands: [
    c('breath-slow', 'Slow breathing', ['rdCreature', 'rdCreature2'], 'breath.ogg + breath_02.ogg, pitched down'), c('breath-deep', 'Deep slow breathing', 'rdCreature', 'snore.ogg + breath.ogg, pitched down'),
    c('exhale-wet', 'Low wet exhale', 'rdCreature2', 'breath_02.ogg + slime_03.ogg, pitched down'), c('murmur', 'Wordless murmur', 'rdCreature2', 'human_02.ogg + human_04.ogg, pitched down, muffled'),
    c('hum', 'Faint hum', ['rdCreature', 'rdCreature2'], 'ooh.ogg + snore_02.ogg, pitched down, muffled'), c('shuffle', 'Soft shuffle', 'scrapes', 'scrape-4.ogg + scrape-6.ogg, pitched down, muffled'),
    c('shuffle-b', 'Soft shuffle B', 'scrapes', 'scrape-2.ogg + scrape-3.ogg, pitched down, muffled')] },
];
