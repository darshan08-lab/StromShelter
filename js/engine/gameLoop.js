(function (ns) {
  'use strict';

  /**
   * Fixed-timestep game loop powered by requestAnimationFrame.
   * Clamps large frame deltas (e.g., tab switches) to keep physics stable.
   */
  class GameLoop {
    constructor({ update, render, fixedDt = 1 / 60, maxFrameDt = 0.1 }) {
      this.update = update;
      this.render = render;
      this.fixedDt = fixedDt;
      this.maxFrameDt = maxFrameDt;

      this._rafId = null;
      this._running = false;
      this._lastTime = 0;
      this._accumulator = 0;

      // Telemetry
      this.fps = 60;
      this.frameTimeMs = 16.6;
      this._fpsTimer = 0;
      this._frameCount = 0;

      this._tickBound = this._tick.bind(this);
    }

    start() {
      if (this._running) return;
      this._running = true;
      this._lastTime = performance.now();
      this._accumulator = 0;
      this._rafId = requestAnimationFrame(this._tickBound);
    }

    stop() {
      if (!this._running) return;
      this._running = false;
      if (this._rafId !== null) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    _tick(now) {
      if (!this._running) return;

      const rawDt = Math.max(0, (now - this._lastTime) / 1000);
      this._lastTime = now;
      const clampedDt = Math.min(rawDt, this.maxFrameDt);

      this.frameTimeMs = rawDt * 1000;
      this._frameCount += 1;
      this._fpsTimer += rawDt;
      if (this._fpsTimer >= 0.5) {
        this.fps = Math.round(this._frameCount / this._fpsTimer);
        this._frameCount = 0;
        this._fpsTimer = 0;
      }

      this._accumulator += clampedDt;
      let steps = 0;
      while (this._accumulator >= this.fixedDt && steps < 6) {
        this.update(this.fixedDt);
        this._accumulator -= this.fixedDt;
        steps += 1;
      }

      const alpha = this._accumulator / this.fixedDt;
      this.render(alpha, clampedDt);

      this._rafId = requestAnimationFrame(this._tickBound);
    }
  }

  ns.GameLoop = GameLoop;
})(window.StromShelter = window.StromShelter || {});
