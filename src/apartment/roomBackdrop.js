// #306 The spare room behind the between-trips screen: a slow live view of the gym's room (spareRoom.js), from
// the doorway, through the same picture chain as the gym and the tunnels (PixelPipeline at 540 rows, then the
// look kit's LookPost: bloom, grade, quantise and Bayer dither, nearest upscale). The view drifts a few degrees
// over half a minute so the room feels lived in, and nothing else moves. Its own canvas and renderer, fixed
// full-screen behind the panel; stop() removes it.
//   mountRoomBackdrop({ id, zIndex, rows, frame }) -> { canvas, stop(), renderOnce() }
//   frame: 'right' (default) turns towards the shelf wall so the window, case board and desk sit in the left half,
//   clear of a panel on the right; 'centre' is the gym's camera 1.
import * as THREE from 'three';
import { LOOK, LookPost, lightRig } from '../art/look.js';
import { PixelPipeline } from '../render/pixelPipeline.js';
import { APARTMENT } from './apartmentLook.js';
import { buildSpareRoom } from './spareRoom.js';
import { setupRoomLighting } from './roomLights.js';   // #311 the room's light rig, on the gym's 'night' preset

export const BACKDROP = {
  at: [0.4, -2.75],                // #309 a step in from the door of the 4.8 m room, by the bench wall
  // right: turned so the back wall runs window -> case board + desk across the left half, the shelf wall's corner
  // at the panel's edge (#309); centre: the gym's camera 1.
  look: { right: [-1.18, 1.15, -0.2], centre: [-0.45, 1.3, 1.0] },
  drift: 0.035,                    // rad of yaw either way
  period: 32,                      // s for one slow sway
  fps: 30,
};

export function mountRoomBackdrop({ id = 'room-backdrop', zIndex = 5, rows = LOOK.render.rows, frame = 'right' } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement; canvas.id = id;
  document.body.append(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(APARTMENT.fov, 16 / 9, LOOK.render.near, 40);
  camera.rotation.order = 'YXZ';
  const rig = lightRig(scene);
  rig.key.intensity = 0; rig.key.castShadow = false;   // indoors, as the gym: the room's own lights do the work
  scene.fog = new THREE.FogExp2(APARTMENT.fog.color, APARTMENT.fog.density);
  scene.background = new THREE.Color(APARTMENT.fog.color);
  const { room } = buildSpareRoom();
  scene.add(room);
  const lighting = setupRoomLighting(room, { hemi: rig.hemi, preset: 'night' });

  const pixels = new PixelPipeline({ renderer, camera, rows });
  const look = new LookPost(renderer, { managed: false, exposure: LOOK.render.exposure });
  pixels.onResize((w, h) => look.setSize(w, h));
  pixels.resize();
  canvas.style.zIndex = String(zIndex);
  canvas.style.pointerEvents = 'none';

  const [ax, az] = BACKDROP.at, [tx, ty, tz] = BACKDROP.look[frame] ?? BACKDROP.look.right;
  const yaw0 = Math.atan2(-(tx - ax), -(tz - az)), pitch0 = Math.atan2(ty - APARTMENT.eye, Math.hypot(tx - ax, tz - az));
  let t = 0, last = performance.now(), acc = 0, running = true;
  const draw = () => {
    const yaw = yaw0 + Math.sin((t / BACKDROP.period) * Math.PI * 2) * BACKDROP.drift;
    room.userData.parts.view.userData.update?.(t); lighting.tick?.(t);   // #317 the street outside keeps moving
    camera.position.set(ax, APARTMENT.eye, az); camera.rotation.set(pitch0, yaw, 0, 'YXZ');
    pixels.frame(() => look.render(scene, camera));
  };
  const tick = (now) => {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
    if (acc >= 1 / BACKDROP.fps) { t += acc; acc = 0; draw(); }
  };
  draw();
  renderer.setAnimationLoop(tick);
  return {
    canvas, renderer, scene, camera, lighting,
    renderOnce: draw,
    stop() {
      running = false; renderer.setAnimationLoop(null);
      scene.traverse((o) => { o.geometry?.dispose?.(); });
      renderer.dispose(); canvas.remove();
    },
  };
}
