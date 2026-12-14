// Fish: hidden underwater, holding in a lie, rising now and then.

class Fish {
  constructor(lie, hatch, now) {
    this.lie = lie;
    const options = SPECIES.filter(s => s.lies.includes(lie.type));
    this.species = U.weightedPick(options.length ? options : SPECIES, s => s.abundance);
    const [wmin, wmax] = this.species.weight;
    const r = Math.pow(Math.random(), this.species.weightSkew); // many small, few big
    this.weight = wmin + (wmax - wmin) * r;
    this.sizeShare = r; // 0 = smallest of its species, 1 = biggest
    this.wariness = U.clamp(this.species.wariness + CONFIG.fish.warinessPerSize * r + U.rand(-0.05, 0.05), 0.05, 0.95);
    this.x = lie.x; this.y = lie.y;
    this.eating = hatch.insect;
    this.spookedUntil = 0;
    this.nextRise = now + U.rand(1, 10);
    this.hooked = false;
    this.phase = Math.random() * 10;
    this.takeRate = 0; // last computed, for the debug view
  }

  isSpooked(t) { return t < this.spookedUntil; }

  update(dt, t, hatch, onRise) {
    if (this.hooked) return;
    this.x = this.lie.x + Math.sin(t * 0.7 + this.phase) * CONFIG.fish.holdWobble;
    this.y = this.lie.y + Math.cos(t * 0.5 + this.phase) * CONFIG.fish.holdWobble * 0.6;
    if (this.isSpooked(t)) { this.nextRise = t + U.rand(3, 8); return; }
    if (t >= this.nextRise) {
      onRise(this);
      const [a, b] = CONFIG.fish.riseInterval;
      this.nextRise = t + U.rand(a, b) / (this.species.riseRate * hatch.riseFactor);
    }
  }

  spook(t, duration) {
    this.spookedUntil = t + (duration ?? U.randRange(CONFIG.spook.duration));
  }

  // Takes per second for this fly at this position. Every factor is 0..1-ish and multiplied.
  computeTakeRate(fly, flyPos, naturalness, tippet, t) {
    const T = CONFIG.take;
    if (this.hooked || this.isSpooked(t)) return (this.takeRate = 0);
    const dx = flyPos.x - this.x, dy = flyPos.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d > T.feedRadius * 2.5) return (this.takeRate = 0);
    let distF = Math.exp(-(d * d) / (T.feedRadius * T.feedRadius));
    if (dx < 0) distF *= T.upstreamBonus;
    const match = fly.imitates === this.eating
      ? T.match.exact * (1 + (fly.bigFishBonus || 0) * this.sizeShare)
      : T.match.none;
    const seen = 1 - (1 - naturalness) * (1 - (fly.dragForgiveness || 0)); // drag as the fish sees it
    const drift = Math.pow(seen, T.dragExponent);
    const wary = 1 - T.warinessWeight * this.wariness;
    const tippetF = U.lerp(1, tippet.stealth, this.wariness);
    let flyF = fly.takeMultiplier || 1;
    if (fly.smallFishBonus && (!fly.bonusSpecies || fly.bonusSpecies.includes(this.species.id))) {
      flyF *= 1 + fly.smallFishBonus * (1 - this.sizeShare);
    }
    return (this.takeRate = T.baseRate * distF * match * drift * wary * tippetF * flyF);
  }
}
