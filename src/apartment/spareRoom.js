// The Toronto spare room as the game shows it (#304 gym, #305 stations, #306 home screen): the look board's room
// (apartmentLook.js: walls, window, the red anglepoise, the streetlight) with the five station blockouts
// (stations.js) in place of the board's own desk, corkboard and shelf. One builder, so the gym and the
// between-trips screen show the same room.
//   buildSpareRoom() -> { room (THREE.Group: add it to a scene with the look kit's rig), stations
//   ([{ n, name, sub, key, group, anchor }]), S5 (key -> station group), local(group, x, y, z) -> world point,
//   colliders, bounds (#318: the whole apartment's outer walls), apt (apartmentRooms.js parts) }
// #318 The spare room stays the workroom (computer, case board); its door is now an open doorway onto the hall, where
// the shelf + packing table and the front door (coats, boots: still the departure station) are; the gear bench is in
// the living room's corner.
import * as THREE from 'three';
import { LOOK, lookMaterial } from '../art/look.js';
import { APARTMENT, buildSpareRoomCorner } from './apartmentLook.js';
import { buildCaseBoard, buildComputerDesk, buildShelfAndPack, buildBench, buildDoor } from './stations.js';
import { buildWallProps } from './wallProps.js';
import { footprintOf, footprint } from './roomColliders.js';   // #313 solid furniture
import { buildApartmentRooms, APT_LAYOUT } from './apartmentRooms.js';
import { buildFixtures } from './fixtures327.js';
import { buildDressing } from './dressing327.js';   // #327 prints, a bookshelf, a plant, kitchen clutter   // #327 a visible fixture for every light   // #318 the hall, the living room, the kitchenette

const P = LOOK.palette;

export function buildSpareRoom() {
  const room = buildSpareRoomCorner();
  const parts = room.userData.parts, B = room.userData.bounds;
  // ---- the five stations (#305: src/apartment/stations.js) -----------------------------------------------------------
  // Greybox blockouts that read by silhouette at 540 rows from the doorway and from 1.5 m. They replace the look
  // board's own desk, corkboard and shelf; its red anglepoise stays (it is the room's key light), so the computer
  // desk comes without a lamp of its own.
  for (const k of ['desk', 'board', 'shelf']) parts[k].visible = false;
  if (parts.front) parts.front.visible = false;   // #318 replaced by a front wall with a doorway (apartmentRooms.js)
  const apt = buildApartmentRooms(room);
  const S5 = { board: buildCaseBoard(), computer: buildComputerDesk({ lamp: false }), shelf: buildShelfAndPack(), bench: buildBench(), door: buildDoor() };
  const WALL = 0.06;   // the walls are 12 cm thick, centred on the room's bounds
  const A = APARTMENT.layout;   // #309 the 3.6 x 4.8 m room: each station has a clear 1 m or more in front of it
  const put = (g, x, z, ry) => { g.position.set(x, 0, z); g.rotation.y = ry; room.add(g); g.updateMatrixWorld(true); return g; };
  put(S5.board, A.deskX, B.z1 - WALL, Math.PI);                  // back wall, over the desk, at eye level
  put(S5.computer, A.deskX, B.z1 - WALL, Math.PI);               // back wall, under the board (the window is to its right)
  const Lt = APT_LAYOUT;   // #318
  put(S5.shelf, Lt.shelfX, Lt.hall.z0 + WALL, 0);                    // the hall's south wall: the shelf unit and the packing table
  put(S5.bench, Lt.benchX, Lt.living.z1 - WALL, Math.PI);            // the living room's corner by its window
  put(S5.door, Lt.hall.x0 + WALL, Lt.frontDoorZ, Math.PI / 2);       // the hall's west wall: the front door, coats and boots
  room.add(buildWallProps(B, { window: parts.window }));   // #312 poster, calendar, clock, cables, sticky notes, radiator, rug
  const stations = [];
  const local = (g, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(g.matrixWorld);
  const station = (n, name, sub, key, anchor) => stations.push({ n, name, sub, key, group: S5[key], anchor });
  station(1, 'Case board', 'pin evidence, plan the hunt', 'board', local(S5.board, 0, 2.15, 0.1));
  station(2, 'Desk + computer', 'research, the map, email', 'computer', local(S5.computer, -0.25, 1.32, 0.45));
  station(3, 'Shelf + packing table', 'store finds, pack the kit', 'shelf', local(S5.shelf, 0.05, 2.0, 0.3));
  station(4, 'Gear bench', 'charge, swap and load gear', 'bench', local(S5.bench, 0, 2.0, 0.3));
  station(5, 'Front door', 'head out: departure', 'door', local(S5.door, 0, 2.35, 0.15));
  // The hall's light through the open doorway (roomLights.js turns it into a warm wedge on the spare room's floor).
  // #327 it comes from a plug-in night-light on the hall side of the front wall (fixtures327.js names it 'door:hall').
  const fixtures = buildFixtures(room, { layout: APT_LAYOUT, height: APARTMENT.room.height, deskX: A.deskX });
  const dressing = buildDressing(room, { layout: APT_LAYOUT });
  // #313 What you can't walk through: the floor footprint of each standing station and large prop (the case board
  // hangs over the desk and the door is flush with its wall, so they need none).
  const ZB = B.z1 - WALL, RX = B.x1 - WALL, [wx0, wx1] = parts.window ? [parts.window.x0, parts.window.x1] : [0.55, 1.45];
  const colliders = [
    footprintOf(S5.computer, 'desk + chair'),
    footprintOf(S5.shelf, 'shelf + packing table'),
    footprintOf(S5.bench, 'gear bench'),
    footprint('radiator', RX - 0.16, RX, 0.2, 0.9, 0.75),                         // wallProps.js: 9 columns on the bench wall
    footprint('boxes under the window', wx0 - 0.15, wx1 - 0.05, ZB - 0.52, ZB, 0.72),  // apartmentLook.js: the taped boxes
    ...apt.furniture, ...apt.walls, ...dressing.colliders,   // #327 the bookshelf and the plant                                                  // #318 the other rooms and the walls between
  ];
  room.userData.colliders = colliders;
  room.userData.apartment = apt.bounds;
  room.userData.apartmentParts = apt.parts;   // #327 the living room's window, for its streetlight (roomLights.js)
  return { room, stations, S5, local, colliders, bounds: apt.bounds, apt, fixtures };
}
