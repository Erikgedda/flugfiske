// The fly line on the water: a chain of points carried by the current, held at the rod tip.
// When faster water pulls the line tight, the line drags the fly faster than the water around it.

class FlyLine {
  constructor(tip, fly, length) {
    const D = CONFIG.drift;
    this.n = D.nodes;
    this.seg = (length * D.slack) / (this.n - 1);
    this.p = []; this.v = [];
    for (let i = 0; i < this.n; i++) {
      const k = i / (this.n - 1);
      // a little waviness so the line lands with some slack
      const wob = i > 0 && i < this.n - 1 ? U.rand(-3, 3) : 0;
      const x = U.lerp(tip.x, fly.x, k) + wob, y = U.lerp(tip.y, fly.y, k) + wob;
      this.p.push({ x, y });
      const f = River.flowAt(x, y);
      this.v.push({ x: f.x, y: f.y });
    }
    this.flyVel = { ...this.v[this.n - 1] };
  }

  get fly() { return this.p[this.n - 1]; }

  update(dt, tip) {
    const D = CONFIG.drift, n = this.n;
    const before = this.p.map(q => ({ x: q.x, y: q.y }));
    const grip = Math.min(1, D.waterGrip * dt);
    for (let i = 1; i < n; i++) {
      const q = this.p[i], v = this.v[i];
      const f = River.flowAt(q.x, q.y);
      const g = River.inWater(q.x, q.y) ? grip : Math.min(1, 12 * dt); // line on land just lies there
      v.x += (f.x - v.x) * g; v.y += (f.y - v.y) * g;
      q.x += v.x * dt; q.y += v.y * dt;
    }
    for (let it = 0; it < D.constraintIterations; it++) {
      this.p[0].x = tip.x; this.p[0].y = tip.y;
      for (let i = 0; i < n - 1; i++) {
        const a = this.p[i], b = this.p[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d <= this.seg || d === 0) continue; // slack segments are free
        const diff = (d - this.seg) / d;
        if (i === 0) { b.x -= dx * diff; b.y -= dy * diff; }
        else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
      }
    }
    for (let i = 1; i < n; i++) {
      this.v[i].x = (this.p[i].x - before[i].x) / dt;
      this.v[i].y = (this.p[i].y - before[i].y) / dt;
    }
    this.flyVel = this.v[n - 1];
  }

  // Throw the belly of the line upstream, feeding enough slack that the fly is not pulled.
  mend(factor = 1) {
    const D = CONFIG.drift, n = this.n;
    const length = this.seg * (n - 1);
    const amt = D.mendStrength * factor * Math.min(1, length / 200);
    for (let i = 1; i < n - 1; i++) {
      this.p[i].x -= amt * Math.sin(Math.PI * i / (n - 1));
    }
    let path = 0;
    for (let i = 0; i < n - 1; i++) path += U.dist(this.p[i], this.p[i + 1]);
    this.seg = Math.max(this.seg, (path * 1.02) / (n - 1));
  }
}
