// The viewer can review a completed trace without running another ping.
export class Replay {
  start = -Infinity;
  held = null;

  play(now, age = 0) {
    this.held = null;
    this.start = now - age;
  }

  position(now) {
    return this.held ?? (now - this.start) / 0.6;
  }

  toggle(now, count) {
    if (this.held !== null) this.play(now, this.held * 0.6);
    else if (this.position(now) >= count) this.play(now);
    else this.held = this.position(now);
  }

  step(now, count, direction) {
    const current = Math.floor(this.position(now));
    const next =
      current >= count ? (direction > 0 ? 0 : count - 1) : current + direction;
    this.held = Math.max(0, Math.min(count - 1, next)) + 0.5;
  }
}
