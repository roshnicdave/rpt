export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  reset() {
    this.x = this.y = 0;
    this.zoom = 1;
  }
  // Offsets are fractions of the viewport. The inspector can change its width.
  update(dx, dy, factor, u = 0.5, v = 0.5) {
    const next = Math.min(3, Math.max(0.25, this.zoom * factor));
    const ratio = next / this.zoom;
    this.x = dx + this.x * ratio + (u - 0.5) * (1 - ratio);
    this.y = dy + this.y * ratio + (v - 0.5) * (1 - ratio);
    this.zoom = next;
  }
  project(device, w, h) {
    return [
      w * (0.5 + this.x + this.zoom * (device.x / 100 - 0.5)),
      h * (0.5 + this.y + this.zoom * (device.y / 100 - 0.5)),
    ];
  }
}
