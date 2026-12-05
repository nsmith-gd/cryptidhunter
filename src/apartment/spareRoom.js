// The Toronto spare room as the game shows it (#304 gym, #305 stations, #306 home screen): the look board's room
// (apartmentLook.js: walls, window, the red anglepoise, the streetlight) with the five station blockouts
// (stations.js) in place of the board's own desk, corkboard and shelf. One builder, so the gym and the
// between-trips screen show the same room.
//   buildSpareRoom() -> { room (THREE.Group: add it to a scene with the look kit's rig), stations
//   ([{ n, name, sub, key, group, anchor }]), S5 (key -> station group), local(group, x, y, z) -> world point }
import * as THREE from 'three';
import { LOOK, lookMaterial } from '../art/look.js';
import { APARTMENT, buildSpareRoomCorner } from './apartmentLook.js';
import { buildCaseBoard, buildComputerDesk, buildShelfAndPack, buildBench, buildDoor } from './stations.js';
import { buildWallProps } from './wallProps.js';
import { footprintOf, footprint } from './roomColliders.js';   // #313 solid furniture

const P = LOOK.palette;

export function buildSpareRoom() {
  const room = buildSpareRoomCorner();
  const parts = room.userData.parts, B = room.userData.bounds;
  // ---- the five stations (#305: src/apartment/stations.js) -----------------------------------------------------------
  // Greybox blockouts that read by silhouette at 540 rows from the doorway and from 1.5 m. They replace the look
  // board's own desk, corkboard and shelf; its red anglepoise stays (it is the room's key light), so the computer
  // desk comes without a lamp of its own.
  for (const k of ['desk', 'board', 'shelf']) parts[k].visible = false;
  const S5 = { board: buildCaseBoard(), computer: buildComputerDesk({ lamp: false }), shelf: buildShelfAndPack(), bench: buildBench(), door: buildDoor() };
  const WALL = 0.06;   // the walls are 12 cm thick, centred on the room's bounds
  const A = APARTMENT.layout;   // #309 the 3.6 x 4.8 m room: each station has a clear 1 m or more in front of it
  const put = (g, x, z, ry) => { g.position.set(x, 0, z); g.rotation.y = ry; room.add(g); g.updateMatrixWorld(true); return g; };
  put(S5.board, A.deskX, B.z1 - WALL, Math.PI);                  // back wall, over the desk, at eye level
  put(S5.computer, A.deskX, B.z1 - WALL, Math.PI);               // back wall, under the board (the window is to its right)
  put(S5.shelf, B.x0 + WALL, A.shelfZ, Math.PI / 2);              // left wall: the shelf unit, then the packing table towards the door
  put(S5.bench, B.x1 - WALL, A.benchZ, -Math.PI / 2);              // right wall
  put(S5.door, A.doorX, B.z0 + WALL, 0);                          // front wall: out to the hall
  room.add(buildWallProps(B, { window: parts.window }));   // #312 poster, calendar, clock, cables, sticky notes, radiator, rug
  const stations = [];
  const local = (g, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(g.matrixWorld);
  const station = (n, name, sub, key, anchor) => stations.push({ n, name, sub, key, group: S5[key], anchor });
  station(1, 'Case board', 'pin evidence, plan the hunt', 'board', local(S5.board, 0, 2.15, 0.1));
  station(2, 'Desk + computer', 'research, the map, email', 'computer', local(S5.computer, -0.25, 1.32, 0.45));
  station(3, 'Shelf + packing table', 'store finds, pack the kit', 'shelf', local(S5.shelf, 0.05, 2.0, 0.3));
  station(4, 'Gear bench', 'charge, swap and load gear', 'bench', local(S5.bench, 0, 2.0, 0.3));
  station(5, 'Front door', 'head out: departure', 'door', local(S5.door, 0, 2.35, 0.15));
  // The hall light under the door: a warm sliver on the floor (the door's own practical).
  const hall = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.02), lookMaterial({ kind: 'emitter', color: P.sodiumDark.hex }));
  hall.position.copy(local(S5.door, 0, 0.012, 0.03)); hall.rotation.x = -Math.PI / 2; room.add(hall);
  const hallLight = new THREE.PointLight(P.sodiumDark.hex, 1.0, 2.4, 2); hallLight.name = 'door:hall'; hallLight.position.copy(local(S5.door, 0, 0.1, 0.25)); room.add(hallLight);
  // #313 What you can't walk through: the floor footprint of each standing station and large prop (the case board
  // hangs over the desk and the door is flush with its wall, so they need none).
  const ZB = B.z1 - WALL, RX = B.x1 - WALL, [wx0, wx1] = parts.window ? [parts.window.x0, parts.window.x1] : [0.55, 1.45];
  const colliders = [
    footprintOf(S5.computer, 'desk + chair'),
    footprintOf(S5.shelf, 'shelf + packing table'),
    footprintOf(S5.bench, 'gear bench'),
    footprint('radiator', RX - 0.16, RX, 0.2, 0.9, 0.75),                         // wallProps.js: 9 columns on the bench wall
    footprint('boxes under the window', wx0 - 0.15, wx1 - 0.05, ZB - 0.52, ZB, 0.72),  // apartmentLook.js: the taped boxes
  ];
  room.userData.colliders = colliders;
  return { room, stations, S5, local, colliders };
}
