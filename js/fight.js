// Fighting a hooked fish. Tension is in tippet-strength units: 1.0 / tippet.strength = breaking point.
// Hold to reel (tension up, line in), release to give line (tension down, fish takes line).

class Fight {
  constructor(fish, tip, tippet) {
    const F = CONFIG.fight;
    this.fish = fish;
    this.tippet = tippet;
    this.base = fish.species.power * F.pullScale * Math.pow(fish.weight, F.pullExponent);
    this.staminaScale = fish.species.stamina * (1 + F.staminaPerKg * fish.weight);
    this.stamina = 1;
    this.tension = this.base;
    this.dist = Math.max(40, U.dist(tip, fish));
    this.angle = Math.atan2(fish.y - tip.y, fish.x - tip.x);
    this.pos = { x: fish.x, y: fish.y };
    this.run = null;
    this.slackTime = 0;
    this.overTime = 0;
    this.t = 0;
    this.events = []; // 'jump', 'run' – read by the game for effects
    this.firstRunAt = F.firstRunDelay; // the fish feels the hook, then bolts
    this.lastRunChecked = false;       // big fish may make one hard run near land
  }

  get tensionNorm() { return this.tension / this.tippet.strength; }

  startRun(boost = 1) {
    const F = CONFIG.fight;
    const dur = U.randRange(F.runDuration) * (0.7 + 0.3 * Math.sqrt(this.fish.weight));
    // angle: 0 = downstream along the bank, -PI/2 = straight out, -PI = upstream. Slight downstream bias.
    const angleTarget = U.clamp(this.angle + U.rand(-0.9, 0.9) + 0.2, -Math.PI + 0.2, -0.2);
    this.run = { t: 0, dur, force: U.randRange(F.runForce) * boost, angleTarget };
    this.events.push(Math.random() < this.fish.species.jumpChance ? 'jump' : 'run');
  }

  // One hard run straight out, building up over a short ramp. Reeling through it breaks thin tippet.
  startLastRun() {
    const L = CONFIG.fight.lastRun;
    this.run = { t: 0, dur: U.randRange(L.duration), force: L.force, ramp: L.ramp, vigorFloor: L.vigorFloor,
                 angleTarget: -Math.PI / 2 + U.rand(-0.5, 0.5), last: true };
    this.events.push('lastRun');
  }

  maybeLastRun() {
    const L = CONFIG.fight.lastRun, w = this.fish.weight;
    if (this.lastRunChecked || this.dist > L.distance) return;
    this.lastRunChecked = true;
    if (w < L.minWeight) return;
    if (Math.random() < Math.min(0.9, L.chance + L.chancePerKg * (w - L.minWeight))) this.startLastRun();
  }

  update(dt, reeling, tip) {
    const F = CONFIG.fight;
    this.t += dt;
    if (this.run) {
      this.run.t += dt;
      if (this.run.t > this.run.dur) this.run = null;
    } else if (this.firstRunAt != null) {
      if (this.t >= this.firstRunAt) { this.firstRunAt = null; this.startRun(1.1); }
    } else if (Math.random() < F.runRate * this.stamina * dt) {
      this.startRun();
    }

    this.maybeLastRun();
    const vigor = Math.max(0.35 + 0.65 * this.stamina, (this.run && this.run.vigorFloor) || 0);
    const ramp = this.run && this.run.ramp ? Math.min(1, this.run.t / this.run.ramp) : 1;
    const pull = this.run
      ? this.base * this.run.force * vigor * ramp
      : this.base * F.idlePull * vigor * (1 + 0.5 * Math.sin(this.t * 13)); // head shakes
    const reelExtra = F.reelPull * (this.run && this.run.last ? F.lastRun.reelPenalty : 1);
    const target = reeling ? pull + reelExtra : pull * F.reelDragFactor;
    this.tension += (target - this.tension) * Math.min(1, F.tensionResponse * dt);
    const tn = this.tensionNorm;

    // Line in or out.
    const runSpeed = this.run ? F.runSpeed * vigor * (this.run.force / 1.6) : 0;
    const dD = reeling ? runSpeed * 0.2 - F.reelSpeed * (this.run ? 0.15 : 1) : runSpeed;
    this.dist = Math.max(20, this.dist + dD * dt);
    if (this.run) {
      this.angle += (this.run.angleTarget - this.angle) * Math.min(1, 0.8 * dt);
    }

    // Pulling against tension tires the fish; slack lets it recover a little.
    this.stamina -= (F.staminaDrain * (0.3 + tn) * dt) / this.staminaScale;
    if (tn < F.slackThreshold) this.stamina += 0.02 * dt;
    this.stamina = U.clamp(this.stamina, 0, 1);

    // Position, kept inside the river.
    let x = tip.x + Math.cos(this.angle) * this.dist;
    let y = tip.y + Math.sin(this.angle) * this.dist;
    x = U.clamp(x, 15, CONFIG.world.width - 15);
    y = U.clamp(y, River.topEdge(x) + 10, River.bottomEdge(x) - 6);
    this.pos = { x, y };
    const realDist = U.dist(tip, this.pos);
    if (realDist < this.dist - 1) { this.dist = realDist; this.angle = Math.atan2(y - tip.y, x - tip.x); }

    // Outcomes.
    if (tn > 1) this.overTime += dt; else this.overTime = Math.max(0, this.overTime - dt * 2);
    if (this.overTime > F.snapGrace) return 'snapped';
    if (tn < F.slackThreshold) this.slackTime += dt; else this.slackTime = Math.max(0, this.slackTime - dt * 2);
    if (this.slackTime > F.slackGrace) return 'thrown';
    if (this.dist > F.maxLine) return 'spooled';
    if (this.dist < F.netDistance) {
      if (this.stamina < F.landStamina) return 'landed';
      if (!this.run) this.startRun(1.2); // fresh fish bolts at the sight of the net
    }
    return null;
  }
}
