(function (ns) {
  'use strict';

  /**
   * Smooth follow camera with world-bounds clamping and decaying thunder shake.
   */
  class Camera {
    constructor(worldWidth) {
      this.worldWidth = worldWidth;
      this.x = 0;
      this.targetX = 0;

      this.shakeTime = 0;
      this.shakeDuration = 0.01;
      this.shakeStrength = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    focusImmediate(worldX, viewportWidth) {
      const maxScroll = Math.max(0, this.worldWidth - viewportWidth);
      this.x = Math.max(0, Math.min(maxScroll, worldX - viewportWidth / 2));
      this.targetX = this.x;
    }

    shake(strength = 8, duration = 0.4) {
      this.shakeStrength = Math.max(this.shakeStrength, strength);
      this.shakeDuration = Math.max(0.05, duration);
      this.shakeTime = duration;
    }

    update(dt, targetWorldX, viewportWidth) {
      const maxScroll = Math.max(0, this.worldWidth - viewportWidth);
      this.targetX = Math.max(0, Math.min(maxScroll, targetWorldX - viewportWidth / 2));

      const smoothing = 1 - Math.exp(-5.5 * dt);
      this.x += (this.targetX - this.x) * smoothing;

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        const decay = this.shakeTime / this.shakeDuration;
        const mag = this.shakeStrength * decay;
        this.shakeX = (Math.random() * 2 - 1) * mag;
        this.shakeY = (Math.random() * 2 - 1) * mag;
        if (this.shakeTime === 0) {
          this.shakeStrength = 0;
        }
      } else {
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }
  }

  ns.Camera = Camera;
})(window.StromShelter = window.StromShelter || {});
