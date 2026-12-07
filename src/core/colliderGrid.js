// #350 A spatial index over a map's collider boxes (THREE.Box3). Oro-Medonte has tens of thousands of them (every tree,
// every rock's shape-following stack), and the player's collision walks its whole list several times a frame; near()
// hands it the few dozen within reach instead. The list may grow after the grid is built (the van, a tent): sync()
// adds the new ones, and rebuilds if the list shrank.
export class ColliderGrid {
  constructor(list, cell = 8) {
    this.list = list; this.cell = cell; this.cells = new Map(); this.count = 0; this.stamp = 0;
    this.sync();
  }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  insert(b, id) {
    const c = this.cell, i0 = Math.floor(b.min.x / c), i1 = Math.floor(b.max.x / c), j0 = Math.floor(b.min.z / c), j1 = Math.floor(b.max.z / c);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) { (this.big ??= []).push(id); return; }   // huge boxes (lake rim, cliffs) go on a short always-checked list
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this.key(i, j); let a = this.cells.get(k);
      if (!a) this.cells.set(k, (a = [])); a.push(id);
    }
  }
  sync() {
    if (this.list.length < this.count) { this.cells.clear(); this.big = null; this.count = 0; }
    for (; this.count < this.list.length; this.count++) this.insert(this.list[this.count], this.count);
  }
  /** Boxes whose footprint comes within r of (x, z), into out (cleared). */
  near(x, z, r, out = []) {
    out.length = 0;
    const c = this.cell, i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
    const st = ++this.stamp;
    this.seen ??= new Uint32Array(Math.max(1024, this.list.length * 2));
    if (this.seen.length < this.list.length) this.seen = new Uint32Array(this.list.length * 2);
    const S = this.seen;
    const take = (id) => {
      if (S[id] === st) return; S[id] = st;
      const b = this.list[id];
      if (b && b.max.x >= x - r && b.min.x <= x + r && b.max.z >= z - r && b.min.z <= z + r) out.push(b);
    };
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.cells.get(this.key(i, j)); if (a) for (const id of a) take(id); }
    if (this.big) for (const id of this.big) take(id);
    return out;
  }
}
