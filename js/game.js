// Game state machine, input, rendering and HUD.
// States: idle -> charging -> casting -> drifting -> take -> fight -> idle

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = CONFIG.world.width, H = CONFIG.world.height;
// Touch screen (phone, tablet): bigger on-canvas text and touch wording in the hints.
const TOUCH = window.matchMedia('(pointer: coarse)').matches;
if (TOUCH) document.documentElement.classList.add('touch');

const Game = {
  time: 0,
  state: 'idle',
  fish: [], lies: [], rings: [], effects: [], naturals: [], respawns: [],
  flyIdx: 0, tippetIdx: 0,
  nextFlyIdx: null, // fly chosen while the line is out: tied on at the next cast
  hatchIdx: 0, hatchTimer: 0,
  angler: { x: CONFIG.angler.startX },
  mouse: { x: W / 2, y: 300, down: false },
  keys: {},
  power: 0, cast: null, line: null, take: null, fight: null,
  naturalness: 1, dragSpeed: 0, mendTimer: 0, driftTime: 0, splashTimer: 0,
  player: null,              // saved player object from Store; null while the name screen is up
  stretch: STRETCHES[0],
  message: null, msgQueue: [], debug: false,

  get stats() { return this.player ? this.player.stats : { casts: 0, takes: 0, landed: 0, lost: 0 }; },
  get catches() { return this.player ? this.player.catches : []; },

  get fly() { return FLIES[this.flyIdx]; },
  get tippet() { return GEAR.tippets[this.tippetIdx]; },
  // Best unlocked rod and line: upgrades replace the old gear.
  get rod() { return this.bestGear(GEAR.rods); },
  get flyLine() { return this.bestGear(GEAR.lines); },
  bestGear(list) { return list.filter(g => this.isUnlocked(g)).pop() || list[0]; },
  nextGear(list) { return list.find(g => !this.isUnlocked(g)) || null; },
  get hatch() { return HATCHES[this.hatchIdx]; },

  init() {
    River.init();
    this.lies = River.findLies();
    const start = U.shuffle([...this.lies]).slice(0, CONFIG.fish.count);
    for (const lie of start) this.fish.push(new Fish(lie, this.hatch, 0));
    for (let i = 0; i < CONFIG.hatch.naturalsOnWater; i++) this.naturals.push(this.newNatural(true));
    Store.init();
    HUD.init();
    Shared.start(this.stretch.id);
    Login.resume();
  },

  // ---------- players ----------
  // Guest: a local player saved only in this browser.
  login(name) {
    const isNew = !Store.findPlayer(name);
    this.start(Store.getOrCreatePlayer(name), isNew);
  },
  // Start fishing as this player (local guest or account). extra: a line added to the welcome.
  start(player, isNew, extra) {
    this.player = player;
    this.checkUnlocks(false); // flies whose rule is already met (e.g. rules added later)
    this.flyIdx = 0; this.tippetIdx = 0; this.nextFlyIdx = null;
    this.resetTackle();
    this.message = null; this.msgQueue = [];
    const n = this.player.stats.landed;
    this.say(isNew
      ? `Välkommen till ${this.stretch.name}, ${this.player.name}! Läs vattnet och leta efter vak.`
      : `Välkommen tillbaka, ${this.player.name}! ${n} ${n === 1 ? 'fisk' : 'fiskar'} landade hittills.`, '#fff', 4.5);
    if (extra) this.say(extra, '#ffe678', 4.5, true);
    HUD.update();
  },
  logout() {
    Menu.close();
    this.resetTackle();
    if (this.player && this.player.account) Account.signOut(this.player);
    this.player = null;
    HUD.update();
    Login.show();
  },
  // Take the line in and release any hooked fish.
  resetTackle() {
    if (this.fight) { this.fight.fish.hooked = false; this.fight = null; }
    this.take = null; this.line = null; this.cast = null;
    this.state = 'idle'; this.mouse.down = false; this.keys = {};
  },

  // ---------- geometry ----------
  anglerPos() { return { x: this.angler.x, y: River.bottomEdge(this.angler.x) + CONFIG.angler.yOffset }; },
  rodTip(toward) {
    const a = this.anglerPos();
    const dx = toward.x - a.x, dy = toward.y - a.y, d = Math.hypot(dx, dy) || 1;
    return { x: a.x + (dx / d) * CONFIG.angler.rodLength, y: a.y + (dy / d) * CONFIG.angler.rodLength };
  },
  castDistance() { const C = CONFIG.cast; return U.lerp(C.minDist, this.rod.maxCast, this.power); },
  scatterSd(dist) {
    const C = CONFIG.cast;
    return C.scatterBase + (C.scatterAtMax - C.scatterBase) * Math.pow(dist / this.rod.maxCast, C.scatterExponent);
  },
  aimDir() {
    const tip = this.rodTip(this.mouse);
    const dx = this.mouse.x - tip.x, dy = Math.min(this.mouse.y - tip.y, -5);
    const d = Math.hypot(dx, dy);
    return { x: dx / d, y: dy / d };
  },

  // ---------- effects ----------
  // queue = true waits for the current message instead of replacing it.
  say(text, color = '#fff', time = CONFIG.ui.messageTime, queue = false) {
    const m = { text, color, t: 0, time };
    if (queue && this.message) this.msgQueue.push(m); else this.message = m;
  },
  addRing(x, y, maxR, life, alpha = 0.8, width = 2) { this.rings.push({ x, y, r: 1, maxR, t: 0, life, alpha, width }); },
  addRise(f) {
    const big = 10 + 8 * Math.sqrt(f.weight);
    this.addRing(f.x + 5, f.y, big * 1.6, 2.4, 0.75, 2);
    this.addRing(f.x + 5, f.y, big, 1.8, 0.6, 1.5);
  },
  addBolt(f) {
    this.effects.push({ type: 'bolt', x: f.x, y: f.y, vx: -260 + U.rand(-40, 40), vy: U.rand(-60, 60), t: 0, life: 0.7 });
  },
  addSplash(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = U.rand(30, 90);
      this.effects.push({ type: 'drop', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: U.rand(0.3, 0.6) });
    }
    this.addRing(x, y, 26, 1.0, 0.9, 2.5);
  },
  newNatural(anywhere) {
    const p = anywhere ? River.randomWaterPoint() : River.randomWaterPoint(0, 60);
    return { x: p.x, y: p.y, age: 0, life: U.rand(8, 16), insect: this.hatch, phase: Math.random() * 6 };
  },

  // ---------- input ----------
  press() {
    if (this.state === 'idle') { this.state = 'charging'; this.power = 0; }
    else if (this.state === 'drifting') { this.line = null; this.state = 'charging'; this.power = 0; }
    else if (this.state === 'take') this.strike();
  },
  release() {
    if (this.state === 'charging') this.startCast();
  },
  strikeKey() { if (this.state === 'take') this.strike(); },
  mend() {
    if (this.state !== 'drifting' || this.mendTimer > 0) return;
    this.line.mend(this.flyLine.mendFactor);
    this.mendTimer = CONFIG.drift.mendCooldown * this.flyLine.mendCooldownFactor;
  },
  canChangeTackle() {
    if (this.state === 'idle' || this.state === 'charging') return true;
    this.say('Ta in linan innan du byter.', '#ffd27a');
    return false;
  },
  isUnlocked(fly) { return !fly.unlock || (!!this.player && this.player.unlocked.includes(fly.id)); },
  selectFly(i) {
    if (i >= FLIES.length) return;
    const fly = FLIES[i];
    if (!this.isUnlocked(fly)) { this.say(`${fly.name} låses upp när du har landat ${fly.unlock.landed} fiskar.`, '#ffd27a'); return; }
    if (this.state === 'idle' || this.state === 'charging') { this.flyIdx = i; this.nextFlyIdx = null; }
    else if (i === this.flyIdx) { this.nextFlyIdx = null; this.say(`Du behåller ${fly.name}.`, '#ffd27a'); }
    else { this.nextFlyIdx = i; this.say(`${fly.name} knyts på inför nästa kast.`, '#ffd27a'); }
    HUD.update();
  },
  // Unlock (and save) flies, rods and lines whose rule the player now meets.
  checkUnlocks(announce = true) {
    for (const fly of FLIES) {
      if (!fly.unlock || this.isUnlocked(fly) || this.stats.landed < fly.unlock.landed) continue;
      this.player.unlocked.push(fly.id);
      if (announce) this.say(`Ny fluga upplåst: ${fly.name}! ${fly.note}.`, '#ffe678', 4.5, true);
    }
    for (const [list, kind] of [[GEAR.rods, 'Nytt spö'], [GEAR.lines, 'Ny lina']]) {
      for (const g of list) {
        if (!g.unlock || this.isUnlocked(g) || this.stats.landed < g.unlock.landed) continue;
        this.player.unlocked.push(g.id);
        if (announce) { this.say(`${kind}: ${g.name} – ${g.note}!`, '#ffe678', 5, true); Catch.showGear(g, kind); }
      }
    }
    Store.save();
  },
  toggleTippet() { if (this.canChangeTackle()) { this.tippetIdx = (this.tippetIdx + 1) % GEAR.tippets.length; HUD.update(); } },

  // ---------- cast ----------
  startCast() {
    if (this.nextFlyIdx !== null) { this.flyIdx = this.nextFlyIdx; this.nextFlyIdx = null; HUD.update(); }
    const tip = this.rodTip(this.mouse);
    const dir = this.aimDir();
    const dist = this.castDistance();
    const sd = this.scatterSd(dist);
    const to = { x: tip.x + dir.x * dist + U.gauss() * sd, y: tip.y + dir.y * dist + U.gauss() * sd };
    this.cast = { from: tip, to, t: 0, dist };
    this.state = 'casting';
  },

  land() {
    const p = this.cast.to;
    this.stats.casts++;
    Store.save();
    HUD.update();
    if (!River.inWater(p.x, p.y)) {
      this.say(River.stoneAt(p.x, p.y) ? 'Flugan slog i en sten.' : 'Flugan hamnade på land.', '#ffd27a');
      this.cast = null; this.state = 'idle';
      return;
    }
    this.addRing(p.x, p.y, 9, 0.6, 0.5, 1.5);
    const tip = this.rodTip(p);
    const S = CONFIG.spook;
    for (const f of this.fish) {
      if (f.hooked || f.isSpooked(this.time)) continue;
      const seg = U.segDist(f, tip, p);
      if (U.dist(f, p) < S.flyTooCloseRadius) {
        if (Math.random() < S.flyTooCloseChance * (0.5 + f.wariness)) {
          f.spook(this.time); this.addBolt(f);
          this.say('Flugan landade rakt på fiskens huvud – den skrämdes.', '#ff9a7a');
        }
      } else if (seg.t < S.leaderFraction && seg.d < S.lineRadius) {
        if (Math.random() < S.lineOverChance * (0.5 + f.wariness) * this.flyLine.spookFactor) {
          f.spook(this.time); this.addBolt(f);
          this.say('Linan landade över en fisk – den skrämdes. Kasta så att bara tafsen passerar fisken.', '#ff9a7a', 3.5);
        }
      }
    }
    this.line = new FlyLine(tip, p, U.dist(tip, p));
    this.cast = null;
    this.state = 'drifting';
    this.driftTime = 0;
    this.naturalness = 1;
  },

  // ---------- drift ----------
  updateDrift(dt) {
    const D = CONFIG.drift, S = CONFIG.spook;
    const tip = this.rodTip(this.line.fly);
    this.line.update(dt, tip);
    const fly = this.line.fly, fv = this.line.flyVel;
    const flow = River.flowAt(fly.x, fly.y);
    this.dragSpeed = Math.hypot(fv.x - flow.x, fv.y - flow.y);
    const raw = U.clamp(1 - this.dragSpeed / D.dragTolerance, 0, 1);
    this.naturalness += (raw - this.naturalness) * Math.min(1, D.dragSmoothing * dt);
    this.driftTime += dt;

    const seen = 1 - (1 - this.naturalness) * (1 - (this.fly.dragForgiveness || 0)); // drag as the fish see it
    for (const f of this.fish) {
      const rate = f.computeTakeRate(this.fly, fly, this.naturalness, this.tippet, this.time);
      if (rate > 0 && Math.random() < 1 - Math.exp(-rate * dt)) { this.startTake(f); return; }
      if (!f.hooked && !f.isSpooked(this.time) && seen < 0.5 &&
          U.dist(f, fly) < CONFIG.take.feedRadius * 1.5 &&
          Math.random() < S.dragSpookRate * f.wariness * (1 - seen) * dt) {
        f.spook(this.time); this.addBolt(f);
        this.say('Fisken såg att flugan draggade och skrämdes.', '#ff9a7a');
      }
    }

    if (!River.inWater(fly.x, fly.y) || fly.x > W + 10 || this.driftTime > D.maxTime ||
        U.dist(fly, tip) < D.endNearAngler) {
      this.line = null;
      this.state = 'idle';
    }
  },

  // ---------- take and strike ----------
  startTake(f) {
    const St = CONFIG.strike;
    const fly = this.line.fly;
    this.take = { fish: f, t: 0, delay: St.delayBase + St.delayPerKg * f.weight, window: St.window,
                  x: fly.x, y: fly.y, gone: false };
    this.state = 'take';
    this.stats.takes++;
    Store.save();
    this.addRing(fly.x, fly.y, 10, 0.5, 0.6, 1.5);
    HUD.update();
  },

  updateTake(dt) {
    const k = this.take;
    k.t += dt;
    if (!k.gone && k.t >= k.delay) {
      k.gone = true;
      this.addRing(k.x, k.y, 22 + 8 * Math.sqrt(k.fish.weight), 1.6, 0.9, 2.5);
      this.addRing(k.x, k.y, 12, 1.0, 0.7, 1.5);
    }
    if (k.t > k.delay + k.window) this.missStrike('För sent – fisken spottade ut flugan.');
  },

  strike() {
    const k = this.take;
    if (k.t < k.delay) { this.missStrike('För tidigt – du drog flugan ur munnen på fisken. Vänta tills flugan försvinner.'); return; }
    k.fish.hooked = true;
    this.fight = new Fight(k.fish, this.rodTip(k.fish), this.tippet);
    this.take = null;
    this.line = null;
    this.state = 'fight';
    this.say(`Krokad! Håll in för att veva, släpp när fisken rusar.`, '#9fe39a');
  },

  missStrike(text) {
    const f = this.take.fish;
    f.wariness = Math.min(0.95, f.wariness + CONFIG.spook.warinessAfterMiss);
    f.spook(this.time, CONFIG.spook.missedStrikeDuration);
    this.say(text, '#ffd27a', 3.2);
    this.take = null; this.line = null;
    this.state = 'idle';
  },

  // ---------- fight ----------
  updateFight(dt) {
    const fg = this.fight;
    const reeling = this.mouse.down || !!this.keys[' '];
    const result = fg.update(dt, reeling, this.rodTip(fg.pos));
    for (const ev of fg.events) {
      if (ev === 'jump') { this.addSplash(fg.pos.x, fg.pos.y, 10); this.say('Den hoppar!', '#fff', 1.2); }
      else if (ev === 'lastRun') { this.addSplash(fg.pos.x, fg.pos.y, 14); this.say('Den gör en rejäl rusning – släpp och ge lina!', '#ff9a7a', 2.2); }
      else this.addRing(fg.pos.x, fg.pos.y, 18, 0.8, 0.8, 2);
    }
    fg.events.length = 0;
    this.splashTimer -= dt;
    if (fg.run && this.splashTimer <= 0) { this.addRing(fg.pos.x, fg.pos.y, 12, 0.7, 0.6, 1.5); this.splashTimer = 0.15; }
    if (result) this.endFight(result);
  },

  endFight(result) {
    const f = this.fight.fish;
    if (result === 'landed') {
      const date = new Date().toISOString();
      this.catches.unshift({ species: f.species.name, weight: f.weight, fly: this.fly.name, stretch: this.stretch.id, date });
      this.stats.landed++;
      this.fish = this.fish.filter(x => x !== f);
      this.respawns.push({ at: this.time + CONFIG.fish.respawnTime });
      this.addSplash(this.fight.pos.x, this.fight.pos.y, 8);
      this.say(`I håven! ${f.species.name}, ${U.kg(f.weight)} kg`, '#9fe39a', 3.5);
      const entry = { name: this.player.name, player: this.player.key, species: f.species.name, weight: f.weight, fly: this.fly.name, date };
      const localPlace = Store.addRecord(this.stretch.id, { ...entry });
      const stretch = this.stretch;
      const announce = place => {
        const text = recordText(place, entry.species, stretch);
        if (!text) return;
        this.say(text, '#ffe678', 4, true);
        if (Catch.kind === 'fish') Catch.setRecord(text);
      };
      Catch.show(f, this.fly);
      if (Shared.enabled && this.player.account) Shared.submit(stretch.id, entry).then(p => announce(p === null ? localPlace : p));
      else announce(localPlace);
      this.checkUnlocks(true);
    } else {
      this.stats.lost++;
      f.hooked = false;
      f.wariness = Math.min(0.95, f.wariness + CONFIG.spook.warinessAfterLost);
      f.spook(this.time);
      const why = {
        snapped: 'Tafsen brast – för hög spänning. Släpp när fisken rusar.',
        thrown: 'Fisken slet sig – linan var för slak. Veva mellan rusningarna.',
        spooled: 'Fisken tog all lina och tafsen brast.',
      }[result];
      this.say(why, '#ff9a7a', 3.5);
    }
    this.fight = null;
    this.state = 'idle';
    Store.save();
    HUD.update();
  },

  // ---------- world ----------
  updateWorld(dt) {
    River.updateParticles(dt);
    for (const f of this.fish) f.update(dt, this.time, this.hatch, fish => this.addRise(fish));

    for (const r of this.rings) {
      const v = River.flowAt(r.x, r.y);
      r.x += v.x * dt; r.y += v.y * dt; r.t += dt;
      r.r = 1 + (r.maxR - 1) * Math.sqrt(r.t / r.life);
    }
    this.rings = this.rings.filter(r => r.t < r.life);
    for (const e of this.effects) { e.x += e.vx * dt; e.y += e.vy * dt; e.t += dt; }
    this.effects = this.effects.filter(e => e.t < e.life);

    for (let i = 0; i < this.naturals.length; i++) {
      const n = this.naturals[i];
      const v = River.flowAt(n.x, n.y);
      n.x += v.x * dt; n.y += v.y * dt; n.age += dt;
      if (n.age > n.life || !River.inWater(n.x, n.y)) this.naturals[i] = this.newNatural(false);
    }

    // hatch changes
    this.hatchTimer += dt;
    if (this.hatchTimer > CONFIG.hatch.duration) {
      this.hatchTimer = 0;
      this.hatchIdx = (this.hatchIdx + 1) % HATCHES.length;
      for (const f of this.fish) f.eating = this.hatch.insect;
      this.say(`Kläckningen skiftar: nu ${this.hatch.name.toLowerCase()} på vattnet.`, '#cfe8ff', 4);
      HUD.update();
    }

    // respawn fish in a free lie
    for (const r of this.respawns) {
      if (this.time < r.at) continue;
      const free = this.lies.filter(l => this.fish.every(f => Math.hypot(f.lie.x - l.x, f.lie.y - l.y) > 30));
      if (free.length) {
        this.fish.push(new Fish(free[Math.floor(Math.random() * free.length)], this.hatch, this.time));
        r.done = true;
      } else r.at = this.time + 10;
    }
    this.respawns = this.respawns.filter(r => !r.done);

    if (this.message) { this.message.t += dt; if (this.message.t > this.message.time) this.message = this.msgQueue.shift() || null; }
  },

  update(dt) {
    this.time += dt;
    if (!this.player) { this.updateWorld(dt); return; } // name screen: the river keeps flowing
    this.mendTimer = Math.max(0, this.mendTimer - dt);
    if (this.state === 'idle' || this.state === 'charging' || this.state === 'drifting') {
      const dir = (this.keys['d'] || this.keys['arrowright'] ? 1 : 0) - (this.keys['a'] || this.keys['arrowleft'] ? 1 : 0);
      const A = CONFIG.angler;
      this.angler.x = U.clamp(this.angler.x + dir * A.speed * dt, A.minX, A.maxX);
    }
    if (this.state === 'charging') this.power = Math.min(1, this.power + dt / CONFIG.cast.chargeTime);
    if (this.state === 'casting') {
      this.cast.t += dt;
      if (this.cast.t >= CONFIG.cast.flightTime) this.land();
    }
    if (this.state === 'drifting') this.updateDrift(dt);
    if (this.state === 'take') this.updateTake(dt);
    if (this.state === 'fight') this.updateFight(dt);
    this.updateWorld(dt);
  },
};

// ---------- rendering ----------
const Render = {
  frame() {
    ctx.drawImage(River.waterLayer, 0, 0);
    if (Game.debug) ctx.drawImage(River.heatLayer, 0, 0);
    River.drawParticles(ctx);
    this.naturals();
    this.fishShadows();
    this.rings();
    this.effects();
    if (Game.debug) this.debug();
    this.angler();
    if (Game.state === 'idle' || Game.state === 'charging') this.aim();
    if (Game.state === 'casting') this.casting();
    if (Game.state === 'drifting' || Game.state === 'take') this.line();
    if (Game.state === 'fight') this.fight();
    this.hint();
    this.message();
  },

  naturals() {
    for (const n of Game.naturals) {
      const fade = Math.min(1, n.age / 0.6, (n.life - n.age) / 0.6);
      ctx.globalAlpha = fade;
      ctx.fillStyle = n.insect.color;
      const kind = n.insect.insect;
      if (kind === 'mayfly') {
        ctx.beginPath(); ctx.ellipse(n.x, n.y, 3, 1.3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(n.x - 1, n.y); ctx.lineTo(n.x + 1, n.y - 5); ctx.lineTo(n.x + 2, n.y); ctx.fill();
      } else if (kind === 'caddis') {
        ctx.beginPath(); ctx.ellipse(n.x, n.y, 4, 2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(n.x - 4, n.y); ctx.lineTo(n.x + 4, n.y); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(n.x, n.y, 1.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  },

  fishShape(x, y, len, angle, color, alpha) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    ctx.globalAlpha = alpha; ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, len / 2, len / 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-len / 2 + 2, 0); ctx.lineTo(-len / 2 - len / 5, -len / 7); ctx.lineTo(-len / 2 - len / 5, len / 7); ctx.fill();
    ctx.restore();
  },

  // Fish close to the angler can be seen as shadows (polarised glasses).
  fishShadows() {
    const a = Game.anglerPos(), C = CONFIG.fish;
    for (const f of Game.fish) {
      if (f.hooked || f.isSpooked(Game.time)) continue;
      const d = U.dist(a, f);
      if (d > C.shadowRange) continue;
      const alpha = C.shadowAlpha * Math.min(1, (C.shadowRange - d) / 40);
      this.fishShape(f.x, f.y, 16 + 10 * Math.sqrt(f.weight), Math.PI, '#1d2a33', alpha); // facing upstream
    }
  },

  rings() {
    for (const r of Game.rings) {
      const a = r.alpha * (1 - r.t / r.life);
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = r.width;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r * 1.15, r.r, 0, 0, Math.PI * 2); ctx.stroke();
    }
  },

  effects() {
    for (const e of Game.effects) {
      const a = 1 - e.t / e.life;
      if (e.type === 'bolt') {
        // a fleeing fish leaves a bow wave
        const sp = Math.hypot(e.vx, e.vy), ux = e.vx / sp, uy = e.vy / sp;
        ctx.strokeStyle = `rgba(255,255,255,${0.7 * a})`; ctx.lineWidth = 2;
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x - ux * 26 - uy * 12 * s, e.y - uy * 26 + ux * 12 * s); ctx.stroke();
        }
        this.fishShape(e.x, e.y, 22, Math.atan2(e.vy, e.vx), '#1d2a33', 0.35 * a);
      } else if (e.type === 'drop') {
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath(); ctx.arc(e.x, e.y, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
  },

  angler() {
    const a = Game.anglerPos();
    let toward = Game.mouse;
    if (Game.line) toward = Game.line.fly;
    if (Game.fight) toward = Game.fight.pos;
    if (Game.cast) toward = Game.cast.to;
    const tip = Game.rodTip(toward);
    ctx.fillStyle = '#e2c46c'; ctx.strokeStyle = '#3a3320'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(a.x, a.y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
  },

  aim() {
    const tip = Game.rodTip(Game.mouse);
    const dir = Game.aimDir();
    const max = Game.rod.maxCast;
    ctx.setLineDash([4, 8]); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tip.x + dir.x * max, tip.y + dir.y * max); ctx.stroke();
    ctx.setLineDash([]);
    if (Game.state !== 'charging') return;
    const dist = Game.castDistance();
    const p = { x: tip.x + dir.x * dist, y: tip.y + dir.y * dist };
    const sd = Game.scatterSd(dist);
    ctx.strokeStyle = 'rgba(255,230,120,0.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(4, sd * 2), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffe678'; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    // power bar
    const a = Game.anglerPos();
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(a.x - 32, a.y + 18, 64, 7);
    ctx.fillStyle = '#ffe678'; ctx.fillRect(a.x - 32, a.y + 18, 64 * Game.power, 7);
  },

  casting() {
    const c = Game.cast;
    const k = Math.min(1, c.t / CONFIG.cast.flightTime);
    const dx = c.to.x - c.from.x, dy = c.to.y - c.from.y, d = Math.hypot(dx, dy) || 1;
    const lift = Math.sin(Math.PI * k) * 30 * (c.dist / Game.rod.maxCast);
    const fx = c.from.x + dx * k - (dy / d) * lift, fy = c.from.y + dy * k + (dx / d) * lift;
    ctx.strokeStyle = 'rgba(250,245,220,0.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(c.from.x, c.from.y);
    ctx.quadraticCurveTo(c.from.x + dx * k * 0.5 - (dy / d) * lift * 2, c.from.y + dy * k * 0.5 + (dx / d) * lift * 2, fx, fy);
    ctx.stroke();
    this.flyDot(fx, fy, false);
  },

  line() {
    const L = Game.line;
    if (!L) return;
    ctx.strokeStyle = 'rgba(250,245,220,0.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(L.p[0].x, L.p[0].y);
    for (let i = 1; i < L.n - 2; i++) ctx.lineTo(L.p[i].x, L.p[i].y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(250,245,220,0.45)'; ctx.lineWidth = 0.8; // tippet
    ctx.beginPath(); ctx.moveTo(L.p[L.n - 3].x, L.p[L.n - 3].y);
    for (let i = L.n - 2; i < L.n; i++) ctx.lineTo(L.p[i].x, L.p[i].y);
    ctx.stroke();

    const fly = L.fly;
    if (Game.state === 'take') {
      if (!Game.take.gone) {
        const k = Game.take.t / Game.take.delay;
        ctx.fillStyle = `rgba(20,35,45,${0.5 * k})`; // a nose coming up under the fly
        ctx.beginPath(); ctx.ellipse(fly.x, fly.y + 2, 6 + 4 * k, 4 + 2 * k, 0, 0, Math.PI * 2); ctx.fill();
        this.flyDot(fly.x, fly.y, false);
      }
      return;
    }
    const dragging = Game.naturalness < CONFIG.drift.dragShowAt;
    if (dragging) {
      // V-wake trailing behind the fly, relative to the water
      const flow = River.flowAt(fly.x, fly.y);
      const rx = L.flyVel.x - flow.x, ry = L.flyVel.y - flow.y, rs = Math.hypot(rx, ry) || 1;
      const ux = rx / rs, uy = ry / rs, len = U.clamp(rs * 0.5, 10, 34);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(fly.x, fly.y);
        ctx.lineTo(fly.x - ux * len - uy * len * 0.45 * s, fly.y - uy * len + ux * len * 0.45 * s); ctx.stroke();
      }
    }
    this.flyDot(fly.x, fly.y, dragging);
  },

  flyDot(x, y, dragging) {
    if (dragging) {
      ctx.strokeStyle = '#ff7a3c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ff7a3c'; ctx.font = 'bold 11px system-ui'; ctx.fillText('DRAG', x + 10, y - 8);
    }
    ctx.fillStyle = Game.fly.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  },

  fight() {
    const fg = Game.fight, tip = Game.rodTip(fg.pos), tn = fg.tensionNorm;
    // line: sags when slack, goes red when close to breaking
    const sag = (1 - U.clamp(tn / 0.4, 0, 1)) * 40;
    const col = tn > 0.85 ? '#ff5a4a' : tn > 0.6 ? '#ffd27a' : 'rgba(250,245,220,0.9)';
    ctx.strokeStyle = col; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + fg.pos.x) / 2 + sag, (tip.y + fg.pos.y) / 2 + sag * 0.5, fg.pos.x, fg.pos.y);
    ctx.stroke();
    const len = 16 + 10 * Math.sqrt(fg.fish.weight);
    this.fishShape(fg.pos.x, fg.pos.y, len, Math.atan2(fg.pos.y - tip.y, fg.pos.x - tip.x), fg.fish.species.color, 0.85);

    // tension meter
    // The meter shows real force on a fixed scale, so the thin tippet's breaking point sits lower (more red).
    const F = CONFIG.fight, mx = W - 130, my = 110, mh = 330, mw = 26;
    const str = fg.tippet.strength;
    const scale = Math.max(...GEAR.tippets.map(t => t.strength)) * F.meterHeadroom;
    const yAt = v => my + mh - (v / scale) * mh;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(mx - 10, my - 34, mw + 92, mh + 70);
    ctx.fillStyle = '#5a6b7a'; ctx.fillRect(mx, yAt(F.slackThreshold * str), mw, yAt(0) - yAt(F.slackThreshold * str));
    ctx.fillStyle = '#3f9a52'; ctx.fillRect(mx, yAt(0.85 * str), mw, yAt(F.slackThreshold * str) - yAt(0.85 * str));
    ctx.fillStyle = '#d9a23a'; ctx.fillRect(mx, yAt(str), mw, yAt(0.85 * str) - yAt(str));
    ctx.fillStyle = '#c0392b'; ctx.fillRect(mx, yAt(scale), mw, yAt(str) - yAt(scale));
    const ty = yAt(U.clamp(fg.tension, 0, scale));
    ctx.fillStyle = '#fff'; ctx.fillRect(mx - 6, ty - 2, mw + 12, 4);
    ctx.fillStyle = '#fff'; ctx.font = '12px system-ui';
    ctx.fillText('Spänning', mx - 4, my - 18);
    ctx.fillText('brister', mx + mw + 4, yAt((str + scale) / 2) + 4);
    ctx.fillText('slak', mx + mw + 4, yAt(F.slackThreshold * str / 2) + 4);
    ctx.fillStyle = '#cfd8df'; ctx.fillText(fg.tippet.name.replace('Tafs ', ''), mx - 4, my + mh + 16);
    // stamina
    const sx = mx + mw + 56;
    ctx.fillStyle = '#333'; ctx.fillRect(sx, my, 10, mh);
    ctx.fillStyle = '#7fb6e6'; ctx.fillRect(sx, my + mh * (1 - fg.stamina), 10, mh * fg.stamina);
    ctx.fillText('Ork', sx - 4, my + mh + 16);
    ctx.fillText(`${(fg.dist / CONFIG.world.pxPerMetre).toFixed(0)} m lina`, mx - 4, my + mh + 30);
    if (fg.slackTime > 0.3) { ctx.fillStyle = '#ffd27a'; ctx.fillText('SLAKT!', mx - 4, my - 4); }
    if (fg.overTime > 0) { ctx.fillStyle = '#ff5a4a'; ctx.fillText('BRISTER!', mx - 4, my - 4); }
  },

  hint() {
    const hints = TOUCH ? {
      idle: 'Håll fingret där flugan ska landa, släpp för att kasta. ◀ ▶ går längs stranden.',
      charging: 'Dra för att sikta, släpp när ringen ligger rätt.',
      casting: '',
      drifting: 'Mända: knappen Mända. Tryck när flugan försvinner = mothugg.',
      take: 'Tryck när flugan försvinner i ett vak!',
      fight: 'Håll fingret = veva. Släpp = ge lina när fisken rusar.',
    } : {
      idle: 'Sikta med musen. Håll in vänster knapp för att ladda kastet, släpp för att kasta. A/D: gå längs stranden.',
      charging: 'Släpp när den gula ringen ligger där du vill. Längre kast sprider mer.',
      casting: '',
      drifting: 'Högerklick eller M: mända linan uppströms. Vänsterklick: ta upp och kasta om. Mothugg (klick/space) när flugan försvinner i ett vak.',
      take: 'Mothugg (klick/space) när flugan försvinner i ett vak.',
      fight: 'Håll vänster knapp eller space: veva in. Släpp: ge lina när fisken rusar.',
    };
    const bh = TOUCH ? 40 : 26;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, H - bh, W, bh);
    ctx.fillStyle = '#e8eef2'; ctx.font = TOUCH ? '21px system-ui' : '13px system-ui';
    ctx.fillText(hints[Game.state] || '', 12, H - (TOUCH ? 13 : 9));
    ctx.font = '13px system-ui';
    if (Game.state === 'drifting') {
      const x = W - 220, y = H - 20;
      ctx.fillStyle = '#e8eef2'; ctx.fillText('Drift', x - 40, y + 10);
      ctx.fillStyle = '#333'; ctx.fillRect(x, y, 200, 12);
      ctx.fillStyle = Game.naturalness > CONFIG.drift.dragShowAt ? '#5fbf6a' : '#ff7a3c';
      ctx.fillRect(x, y, 200 * Game.naturalness, 12);
    }
  },

  message() {
    const m = Game.message;
    if (!m) return;
    const a = Math.min(1, (m.time - m.t) / 0.5);
    const fs = TOUCH ? 26 : 16;
    ctx.font = `600 ${fs}px system-ui`;
    const w = Math.min(W - 20, ctx.measureText(m.text).width + 28);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(W / 2 - w / 2, 14, w, fs * 2);
    ctx.fillStyle = m.color; ctx.textAlign = 'center'; ctx.fillText(m.text, W / 2, 14 + fs * 1.35, W - 40);
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  },

  debug() {
    ctx.font = '11px system-ui';
    for (const l of Game.lies) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
      ctx.strokeRect(l.x - 3, l.y - 3, 6, 6);
    }
    for (const f of Game.fish) {
      if (f.hooked) continue;
      const spooked = f.isSpooked(Game.time);
      ctx.fillStyle = spooked ? 'rgba(120,120,120,0.7)' : f.species.color;
      ctx.beginPath(); ctx.arc(f.x, f.y, 5 + 4 * Math.sqrt(f.weight), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.arc(f.x, f.y, CONFIG.take.feedRadius, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(`${f.species.name} ${U.kg(f.weight)} kg  vaksam ${f.wariness.toFixed(2)}`, f.x + 12, f.y - 4);
      ctx.fillText(spooked ? `skrämd ${(f.spookedUntil - Game.time).toFixed(0)} s` : `hugg/s ${f.takeRate.toFixed(2)}`, f.x + 12, f.y + 9);
    }
    if (Game.state === 'drifting') {
      ctx.fillStyle = '#fff';
      ctx.fillText(`drag ${Game.dragSpeed.toFixed(0)} px/s  naturlighet ${Game.naturalness.toFixed(2)}`, 12, H - 36);
    }
  },
};

// ---------- HUD (side panel) ----------
const HUD = {
  init() {
    const flies = document.getElementById('flies');
    FLIES.forEach((f, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<span class="swatch" style="background:${f.color}"></span>${i + 1}. ${f.name}<small>${f.note}</small>`;
      b.onclick = () => Game.selectFly(i);
      flies.appendChild(b);
    });
    const tips = document.getElementById('tippets');
    GEAR.tippets.forEach((t, i) => {
      const b = document.createElement('button');
      b.innerHTML = `${t.name}<small>${i === 0 ? 'svår att se, brister lättare' : 'stark men syns för skygga fiskar'}</small>`;
      b.onclick = () => { if (Game.tippetIdx !== i) Game.toggleTippet(); };
      tips.appendChild(b);
    });
    this.update();
  },
  update() {
    [...document.getElementById('flies').children].forEach((b, i) => {
      const fly = FLIES[i], open = Game.isUnlocked(fly);
      const next = i === Game.nextFlyIdx;
      b.classList.toggle('active', i === Game.flyIdx);
      b.classList.toggle('pending', next);
      b.classList.toggle('locked', !open);
      b.querySelector('small').textContent = !open ? `Låst: landa ${fly.unlock.landed} fiskar (${Game.stats.landed}/${fly.unlock.landed})`
        : next ? 'Knyts på vid nästa kast' : fly.note;
    });
    [...document.getElementById('tippets').children].forEach((b, i) => b.classList.toggle('active', i === Game.tippetIdx));
    const h = Game.hatch;
    document.getElementById('hatch').innerHTML =
      `<span class="swatch" style="background:${h.color}"></span><b>${h.name}</b><br><small>${h.hint}. Fiskarna äter det som kläcker – matcha med rätt fluga.</small>`;
    document.getElementById('player-name').textContent = Game.player ? Game.player.name : '–';
    document.documentElement.classList.toggle('no-player', !Game.player); // no game buttons on the name screen
    const gearLine = (label, list, have) => {
      const cur = have(), next = Game.nextGear(list);
      const left = next ? next.unlock.landed - Game.stats.landed : 0;
      return `<div class="gear-row"><b>${label}:</b> ${U.esc(cur.name)}` +
        (next ? `<small>${U.esc(next.name)} om ${left} ${left === 1 ? 'fisk' : 'fiskar'} till</small>` : '<small>Bästa du kan få</small>') + '</div>';
    };
    document.getElementById('gear').innerHTML =
      gearLine('Spö', GEAR.rods, () => Game.rod) + gearLine('Lina', GEAR.lines, () => Game.flyLine);
    const s = Game.stats;
    document.getElementById('stats').textContent = `Kast ${s.casts} · Hugg ${s.takes} · Landade ${s.landed} · Tappade ${s.lost}`;
    document.getElementById('catches').innerHTML = Game.catches.length
      ? Game.catches.map(c => `<li><b>${c.species}</b> ${U.kg(c.weight)} kg<small>${U.esc(c.fly)} · ${U.shortDate(c.date)}</small></li>`).join('')
      : '<li class="empty">Inga fiskar än.</li>';
    const shared = Shared.enabled && Shared.lists && !Shared.failed;
    const cat = HUD.recordList || 'all';
    document.querySelectorAll('#record-tabs button').forEach(b => {
      b.classList.toggle('active', b.dataset.list === cat); b.setAttribute('aria-pressed', b.dataset.list === cat);
    });
    const recs = shared ? (Shared.lists[cat] || []) : Store.records(Game.stretch.id, cat);
    document.getElementById('records-note').textContent = !Shared.enabled ? 'Sparas bara i den här webbläsaren.'
      : shared ? 'Gemensam för alla som spelar.'
      : Shared.failed ? 'Når inte den gemensamma listan just nu – visar din lokala.' : 'Hämtar den gemensamma listan…';
    document.getElementById('records').innerHTML = recs.length
      ? recs.map(r => `<li class="${Game.player && r.player === Game.player.key ? 'mine' : ''}"><b>${U.esc(r.species)}</b> ${U.kg(r.weight)} kg` +
          `<small>${U.esc(r.name)} · ${U.esc(r.fly)} · ${U.shortDate(r.date)}</small></li>`).join('')
      : `<li class="empty">${cat === 'all' ? 'Ingen fisk fångad här än.' : `Ingen ${cat.toLowerCase()} fångad här än.`}</li>`;
  },
};
// Top-list category tabs in the menu. Created here if the page is an older cached copy without them,
// so a stale index.html can never stop the game from starting.
let recordTabs = document.getElementById('record-tabs');
if (!recordTabs) {
  recordTabs = document.createElement('div'); recordTabs.id = 'record-tabs'; recordTabs.className = 'tabs';
  document.getElementById('records').before(recordTabs);
}
recordTabs.innerHTML = RECORD_LISTS.map(l => `<button type="button" data-list="${l.id}">${l.label}</button>`).join('');
recordTabs.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  HUD.recordList = b.dataset.list; HUD.update();
});

// "Topplistan! Plats 2 …" for a catch's places { all, species }, or '' if it made neither list.
function recordText(place, species, stretch) {
  if (place.all >= 0) return `Topplistan! Plats ${place.all + 1} bland de största fiskarna i ${stretch.name}.`;
  const list = RECORD_LISTS.find(l => l.id === species);
  if (list && place.species >= 0) return `${list.label}listan! Plats ${place.species + 1} bland de största ${list.plural}.`;
  return '';
}

// ---------- catch card: a picture of the landed fish ----------
const Catch = {
  el: document.getElementById('catch'),
  queue: [],        // cards waiting while another one is open (e.g. an upgrade right after a catch)
  kind: null,       // 'fish' or 'gear': what the open card shows
  get open() { return !this.el.hidden; },
  show(fish, fly) {
    this.present({ kind: 'fish', art: fishSVG(fish.species.id), title: 'I håven!',
      what: `${fish.species.name}, ${U.kg(fish.weight)} kg`, sub: `Tagen på ${fly.name}`, record: '' });
  },
  // An upgraded rod or line. kind is 'Nytt spö' or 'Ny lina'.
  showGear(gear, kind) {
    const art = kind === 'Nytt spö' ? rodSVG(true) : lineSVG(true);
    const note = gear.note.charAt(0).toUpperCase() + gear.note.slice(1) + '.';
    this.present({ kind: 'gear', art, title: `${kind}!`, what: gear.name, sub: note, record: '' });
  },
  present(card) {
    if (this.open) { this.queue.push(card); return; }
    this.kind = card.kind;
    document.getElementById('catch-art').innerHTML = card.art;
    document.getElementById('catch-title').textContent = card.title;
    document.getElementById('catch-what').textContent = card.what;
    document.getElementById('catch-fly').textContent = card.sub;
    this.setRecord(card.record);
    this.el.hidden = false;
    this.shownAt = performance.now();
  },
  setRecord(text) {
    const rec = document.getElementById('catch-record');
    rec.hidden = !text;
    rec.textContent = text || '';
  },
  close() {
    // A finger still held from reeling must not close the card the instant it appears.
    if (performance.now() - this.shownAt < 400) return;
    this.el.hidden = true;
    if (this.queue.length) this.present(this.queue.shift());
  },
};
document.getElementById('catch-close').addEventListener('click', () => Catch.close());
Catch.el.addEventListener('click', e => { if (e.target === Catch.el) Catch.close(); });

// ---------- menu: player, gear, top list, catch log and controls over the whole screen ----------
const Menu = {
  el: document.getElementById('menu'),
  get open() { return !this.el.hidden; },
  show() { HUD.update(); this.el.hidden = false; document.getElementById('menu-close').focus(); },
  close() { this.el.hidden = true; },
};
document.getElementById('menu-open').addEventListener('click', () => { if (Game.player) Menu.show(); });
document.getElementById('menu-close').addEventListener('click', () => Menu.close());
document.getElementById('menu-done').addEventListener('click', () => Menu.close());
Menu.el.addEventListener('click', e => { if (e.target === Menu.el) Menu.close(); });

// ---------- login screen: account (username + password) or guest ----------
const Login = {
  el: document.getElementById('login'),
  input: document.getElementById('login-name'),
  $: id => document.getElementById(id),
  busy: false,

  // On page load: continue a saved session, otherwise show the form.
  async resume() {
    if (!Account.available) { this.show(true); return; }
    this.show();
    this.setBusy(true, 'Loggar in…');
    try {
      const player = await Account.resume();
      if (player) { this.el.hidden = true; Game.start(player, false); }
    } catch (e) { this.error(Account.explain(e).message); }
    finally { this.setBusy(false); }
  },

  show(guestOnly) {
    this.guest(!!guestOnly || !Account.available);
    this.$('login-back').hidden = !Account.available;
    this.$('login-password').value = '';
    this.error('');
    this.el.hidden = false;
    (this.$('login-account').hidden ? this.$('login-guestname') : this.input).focus();
  },

  guest(on) {
    this.$('login-account').hidden = on;
    this.$('login-guestbox').hidden = !on;
    if (!on) return;
    const known = this.$('login-known');
    known.innerHTML = '';
    const players = Store.players();
    this.$('login-known-wrap').hidden = !players.length;
    for (const p of players) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${p.name} (${p.stats.landed} ${p.stats.landed === 1 ? 'fisk' : 'fiskar'})`;
      b.onclick = () => this.submit(p.name);
      known.appendChild(b);
    }
    this.$('login-guestname').value = '';
    this.$('login-guestname').focus();
  },

  error(text) { const e = this.$('login-error'); e.textContent = text; e.hidden = !text; },

  setBusy(on, text) {
    this.busy = on;
    for (const id of ['login-signin', 'login-signup', 'login-guest']) this.$(id).disabled = on;
    if (on) this.error('');
    this.$('login-signin').textContent = on && text ? text : 'Logga in';
  },

  async account(mode) {
    if (this.busy) return;
    const name = this.input.value.trim().replace(/\s+/g, ' ');
    const pw = this.$('login-password').value;
    if (!name) { this.error('Skriv ett användarnamn.'); this.input.focus(); return; }
    if (pw.length < 6) { this.error('Lösenordet måste vara minst 6 tecken.'); this.$('login-password').focus(); return; }
    this.setBusy(true, mode === 'signup' ? 'Skapar konto…' : 'Loggar in…');
    try {
      if (mode === 'signup') {
        const { player, imported } = await Account.signUp(name, pw, Store.findPlayer(name));
        this.el.hidden = true;
        Game.start(player, !imported, imported
          ? `Dina ${imported} ${imported === 1 ? 'fisk' : 'fiskar'} från den här enheten följde med till kontot.` : null);
      } else {
        const player = await Account.signIn(name, pw);
        this.el.hidden = true;
        Game.start(player, false);
      }
    } catch (e) { this.error(e.message); }
    this.setBusy(false);
  },

  // Guest: play under a name saved only in this browser.
  submit(name) {
    if (!name || !name.trim()) { this.$('login-guestname').focus(); return; }
    this.el.hidden = true;
    Game.login(name.slice(0, 24));
  },
};
document.getElementById('login-form').addEventListener('submit', e => { e.preventDefault(); Login.account('signin'); });
document.getElementById('login-signup').addEventListener('click', () => Login.account('signup'));
document.getElementById('login-guest').addEventListener('click', () => Login.guest(true));
document.getElementById('login-back').addEventListener('click', () => Login.show());
document.getElementById('login-guestgo').addEventListener('click', () => Login.submit(document.getElementById('login-guestname').value));
document.getElementById('login-guestname').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); Login.submit(e.target.value); } });
document.getElementById('switch-player').addEventListener('click', () => Game.logout());
window.addEventListener('pagehide', () => Account.flush());

// ---------- input wiring ----------
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
// Pointer events cover mouse and touch alike: a finger down is a left-button press at that spot.
let activePointer = null;
canvas.addEventListener('pointermove', e => {
  if (activePointer !== null && e.pointerId !== activePointer) return;
  if (e.pointerType !== 'mouse' && activePointer === null) return;
  const p = toCanvas(e); Game.mouse.x = p.x; Game.mouse.y = p.y;
});
canvas.addEventListener('pointerdown', e => {
  if (activePointer !== null) return; // ignore a second finger
  const p = toCanvas(e); Game.mouse.x = p.x; Game.mouse.y = p.y;
  if (!Game.player) return;
  if (e.button === 0) {
    e.preventDefault();
    activePointer = e.pointerId;
    Game.mouse.down = true; Game.press();
  } else if (e.button === 2) Game.mend();
});
function pointerEnd(e) {
  if (e.pointerId !== activePointer) return;
  activePointer = null;
  if (!Game.player) return;
  Game.mouse.down = false; Game.release();
}
window.addEventListener('pointerup', pointerEnd);
window.addEventListener('pointercancel', pointerEnd);

// On-screen buttons for touch screens: hold ◀ ▶ to walk, tap Mända to mend.
function holdKey(id, key) {
  const b = document.getElementById(id);
  const on = e => { e.preventDefault(); Game.keys[key] = true; };
  const off = () => { Game.keys[key] = false; };
  b.addEventListener('pointerdown', on);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, off);
}
holdKey('walk-left', 'a');
holdKey('walk-right', 'd');
document.getElementById('touch-mend').addEventListener('click', () => { if (Game.player) Game.mend(); });
document.getElementById('touch-tippet').addEventListener('click', () => { if (Game.player) Game.toggleTippet(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (!Game.player || e.target.tagName === 'INPUT') return; // typing a name is not playing
  if (Menu.open) {
    if (e.key === 'Escape') Menu.close();
    return;
  }
  if (Catch.open) {
    if (['Enter', ' ', 'Escape'].includes(e.key) && !e.repeat) { e.preventDefault(); Catch.close(); }
    return;
  }
  const k = e.key.toLowerCase();
  if (k === ' ') {
    e.preventDefault();
    if (!e.repeat) { Game.keys[' '] = true; Game.strikeKey(); }
    return;
  }
  Game.keys[k] = true;
  if (e.repeat) return;
  if (k >= '1' && k <= '9') Game.selectFly(+k - 1);
  if (k === 't') Game.toggleTippet();
  if (k === 'm') Game.mend();
  if (k === 'i') Game.debug = !Game.debug;
});
window.addEventListener('keyup', e => { Game.keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { Game.keys = {}; Game.mouse.down = false; activePointer = null; });

// ---------- main loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    Game.update(dt);
    Render.frame();
  } catch (err) {
    // Never let one error freeze the game: log it, take the line in and keep the river running.
    console.error(err);
    Game.resetTackle();
    Game.say(`Något gick fel och linan togs in (${err.message}).`, '#ff9a7a', 5);
  }
  requestAnimationFrame(loop);
}
Game.init();
requestAnimationFrame(loop);
