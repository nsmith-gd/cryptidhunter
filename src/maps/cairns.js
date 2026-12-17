// #494 Simcoe's stone cairns (map.cairns): walk up to one and press E to knock it over. The stones tumble down and
// scatter round its foot over about half a second, and they stay down for the rest of the trip.

export const CAIRN = { reach: 1.8, fall: 0.6, spread: [0.5, 1.2] };

export class Cairns {
  /** cairns: [{ id, name, x, z, y, stones: [Mesh] }]; heightAt(x, z); notify(text). */
  constructor({ cairns = [], player, heightAt = () => 0, notify = () => {}, rand = Math.random }) {
    Object.assign(this, { player, heightAt, notify, rand });
    this.cairns = cairns.map((c) => ({ ...c, down: false, t: 0, falls: null }));
  }

  /** The standing cairn within reach, or null. */
  offer() {
    const p = this.player.position;
    let best = null, bd = CAIRN.reach;
    for (const c of this.cairns) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (!c.down && d < bd) { bd = d; best = c; } }
    return best;
  }

  prompt() { return this.offer() ? '[E] Knock the cairn over' : ''; }

  /** E: knock the nearest cairn over. Returns true when E did something here. */
  use() {
    const c = this.offer();
    if (!c) return false;
    this.topple(c);
    this.notify('You push the cairn over. The stones clatter down onto the rock.');
    return true;
  }

  topple(c) {
    c.down = true; c.t = 0;
    const p = this.player.position, away = Math.atan2(c.x - p.x, c.z - p.z);   // they fall away from you
    c.falls = c.stones.map((st, i) => {
      const a = away + (this.rand() - 0.5) * 1.6, r = CAIRN.spread[0] + this.rand() * (CAIRN.spread[1] - CAIRN.spread[0]) + i * 0.15;
      const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, s = st.geometry?.parameters?.radius ?? 0.25;
      return { st, from: st.position.clone(), to: { x, y: this.heightAt(x, z) + s * 0.35, z }, rot: [st.rotation.x, st.rotation.z], spin: [(this.rand() - 0.5) * 4, (this.rand() - 0.5) * 4] };
    });
  }

  update(dt) {
    for (const c of this.cairns) {
      if (!c.falls || c.t >= CAIRN.fall) continue;
      c.t = Math.min(CAIRN.fall, c.t + dt);
      const k = c.t / CAIRN.fall, e = k * k;   // falling: speeding up
      for (const f of c.falls) {
        f.st.position.set(f.from.x + (f.to.x - f.from.x) * k, f.from.y + (f.to.y - f.from.y) * e, f.from.z + (f.to.z - f.from.z) * k);
        f.st.rotation.x = f.rot[0] + f.spin[0] * k; f.st.rotation.z = f.rot[1] + f.spin[1] * k;
      }
    }
  }
}
