// The river: banks, stones, the invisible current map, fish lies and the flow streaks.
// Water flows from left (upstream) to right (downstream).

const River = {
  particles: [],
  waterLayer: null,
  heatLayer: null,

  topEdge(x) { const r = CONFIG.river; return r.topBank + r.topBankWave * Math.sin(x / 180); },
  bottomEdge(x) { const r = CONFIG.river; return r.bottomBank + r.bottomBankWave * Math.sin(x / 210 + 1); },
  channelCenter(x) {
    const r = CONFIG.river;
    return r.channelCenter + r.channelMeander * Math.sin(x / r.channelMeanderLength + 0.5);
  },

  stoneAt(x, y) { return CONFIG.stones.find(s => Math.hypot(x - s.x, y - s.y) < s.r); },

  inWater(x, y) {
    return x >= 0 && x <= CONFIG.world.width && y > this.topEdge(x) && y < this.bottomEdge(x) && !this.stoneAt(x, y);
  },

  // Surface current (px/s) at a point. Zero on land and inside stones.
  flowAt(x, y) {
    const top = this.topEdge(x), bot = this.bottomEdge(x);
    if (y <= top || y >= bot) return { x: 0, y: 0 };
    const f = CONFIG.flow, r = CONFIG.river;
    const u = (y - this.channelCenter(x)) / r.channelHalfWidth;
    let speed = f.minSpeed + (f.maxSpeed - f.minSpeed) * Math.exp(-u * u * 1.4);
    const bankDist = Math.min(y - top, bot - y);
    speed *= Math.sqrt(U.clamp(bankDist / f.bankSlowZone, 0, 1));
    // Current follows the meander of the channel.
    const slope = (r.channelMeander / r.channelMeanderLength) * Math.cos(x / r.channelMeanderLength + 0.5);
    let vx = speed, vy = speed * slope * 0.6;
    for (const s of CONFIG.stones) {
      const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy);
      if (d < s.r) return { x: 0, y: 0 };
      // Slack water behind the stone (and a small cushion in front of it).
      const lateral = Math.exp(-(dy * dy) / (s.r * s.r * 1.6));
      const along = dx > 0 ? Math.exp(-dx / (s.r * f.stoneWakeLength)) : Math.exp(-(dx * dx) / (s.r * s.r * 1.5));
      const wake = lateral * along * f.stoneWakeStrength;
      vx *= 1 - wake; vy *= 1 - wake;
      // Water is pushed around the front of the stone.
      const front = U.clamp((s.r - dx) / (2 * s.r), 0, 1);
      vy += Math.sign(dy || 1) * speed * 0.5 * front * Math.exp(-(d * d) / (s.r * s.r * 4));
    }
    return { x: vx, y: vy };
  },

  speedAt(x, y) { const v = this.flowAt(x, y); return Math.hypot(v.x, v.y); },

  randomWaterPoint(xMin = 0, xMax = CONFIG.world.width) {
    for (let i = 0; i < 50; i++) {
      const x = U.rand(xMin, xMax);
      const y = U.rand(this.topEdge(x) + 2, this.bottomEdge(x) - 2);
      if (this.inWater(x, y)) return { x, y };
    }
    return { x: CONFIG.world.width / 2, y: CONFIG.river.channelCenter };
  },

  // Good lies: moderate current next to faster water (seams), and the pockets behind stones.
  findLies() {
    const f = CONFIG.flow, W = CONFIG.world.width;
    const cands = [];
    for (let x = 40; x < W - 40; x += 10) {
      for (let y = this.topEdge(x) + 15; y < this.bottomEdge(x) - 15; y += 10) {
        if (!this.inWater(x, y)) continue;
        const vr = this.speedAt(x, y) / f.maxSpeed;
        const grad = Math.abs(this.speedAt(x, y - 8) - this.speedAt(x, y + 8)) / 16;
        let score = Math.exp(-((vr - 0.35) ** 2) / (2 * 0.15 ** 2)) * Math.min(1, grad / 0.8);
        let type = vr > 0.6 ? 'fast' : 'seam';
        for (const s of CONFIG.stones) {
          const dx = x - s.x, dy = y - s.y;
          if (dx > s.r * 1.5 && dx < s.r * 5 && Math.abs(dy) < s.r * 0.8) { score += 0.8; type = 'stone'; }
        }
        cands.push({ x, y, score, type });
      }
    }
    cands.sort((a, b) => b.score - a.score);
    const lies = [];
    for (const c of cands) {
      if (lies.length >= CONFIG.fish.lieCount) break;
      if (lies.every(l => Math.hypot(l.x - c.x, l.y - c.y) > CONFIG.fish.lieSpacing)) lies.push(c);
    }
    return lies;
  },

  init() {
    this.buildLayers();
    this.particles = [];
    for (let i = 0; i < CONFIG.flow.particles; i++) this.particles.push(this.newParticle(true));
  },

  newParticle(anywhere) {
    const p = anywhere || Math.random() < 0.6 ? this.randomWaterPoint() : this.randomWaterPoint(0, 30);
    return { x: p.x, y: p.y, age: 0, life: U.rand(2, 5) };
  },

  updateParticles(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const v = this.flowAt(p.x, p.y);
      p.x += v.x * dt; p.y += v.y * dt; p.age += dt;
      if (p.age > p.life || !this.inWater(p.x, p.y)) this.particles[i] = this.newParticle(false);
    }
  },

  drawParticles(ctx) {
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (const p of this.particles) {
      const v = this.flowAt(p.x, p.y);
      const sp = Math.hypot(v.x, v.y) / CONFIG.flow.maxSpeed;
      const fade = Math.min(1, p.age / 0.5, (p.life - p.age) / 0.5);
      ctx.strokeStyle = `rgba(255,255,255,${(0.06 + 0.3 * sp) * fade})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - v.x * 0.18, p.y - v.y * 0.18);
      ctx.stroke();
    }
  },

  // Pre-render the static water (with subtle depth shading: faster = darker) and a debug heat map.
  buildLayers() {
    const W = CONFIG.world.width, H = CONFIG.world.height, cell = 4;
    const water = document.createElement('canvas'); water.width = W; water.height = H;
    const heat = document.createElement('canvas'); heat.width = W; heat.height = H;
    const wc = water.getContext('2d'), hc = heat.getContext('2d');
    wc.fillStyle = '#6f8f55'; wc.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += cell) {
      for (let y = 0; y < H; y += cell) {
        const cx = x + cell / 2, cy = y + cell / 2;
        if (cy <= this.topEdge(cx) || cy >= this.bottomEdge(cx)) continue;
        const s = U.clamp(this.speedAt(cx, cy) / CONFIG.flow.maxSpeed, 0, 1);
        wc.fillStyle = `rgb(${Math.round(U.lerp(84, 46, s))},${Math.round(U.lerp(150, 104, s))},${Math.round(U.lerp(200, 166, s))})`;
        wc.fillRect(x, y, cell, cell);
        hc.fillStyle = `hsla(${Math.round(220 - 220 * s)},85%,50%,0.55)`;
        hc.fillRect(x, y, cell, cell);
      }
    }
    // bank edges
    wc.strokeStyle = 'rgba(230,220,170,0.6)'; wc.lineWidth = 3;
    for (const edge of [x => this.topEdge(x), x => this.bottomEdge(x)]) {
      wc.beginPath();
      for (let x = 0; x <= W; x += 8) x === 0 ? wc.moveTo(x, edge(x)) : wc.lineTo(x, edge(x));
      wc.stroke();
    }
    for (const s of CONFIG.stones) {
      wc.fillStyle = '#8b8b84'; wc.beginPath(); wc.arc(s.x, s.y, s.r, 0, Math.PI * 2); wc.fill();
      wc.strokeStyle = 'rgba(255,255,255,0.35)'; wc.lineWidth = 2;
      wc.beginPath(); wc.arc(s.x, s.y, s.r + 2, Math.PI * 0.6, Math.PI * 1.4); wc.stroke();
    }
    this.waterLayer = water;
    this.heatLayer = heat;
  },
};
