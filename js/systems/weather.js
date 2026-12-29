(function (ns) {
  'use strict';

  /**
   * Dynamic storm weather system controlling gusting wind, slanted rain streaks,
   * ground splashes, periodic lightning forks, sky flashes, and thunder hooks.
   */
  class WeatherSystem {
    constructor(config = ns.Config.WEATHER) {
      this.config = config;
      this.intensity = config.baseIntensity;
      this.densityScale = 1;
      this.wind = -150;
      this.targetWind = -160;
      this._windTimer = 0;

      this.flashAlpha = 0;
      this.activeBolt = null;
      this._boltTimer = 0;
      this._nextLightning = this._randomLightningDelay();

      this.rainDrops = [];
      for (let i = 0; i < config.maxRainDrops; i += 1) {
        this.rainDrops.push(this._createDrop(true));
      }

      this.onLightning = null;
    }

    reset() {
      this.intensity = this.config.baseIntensity;
      this.wind = -150;
      this.targetWind = -160;
      this.flashAlpha = 0;
      this.activeBolt = null;
      this._boltTimer = 0;
      this._nextLightning = this._randomLightningDelay();
    }

    _randomLightningDelay() {
      const span = this.config.maxLightningDelay - this.config.minLightningDelay;
      const scale = Math.max(0.55, 1.25 - this.intensity * 0.65);
      return (this.config.minLightningDelay + Math.random() * span) * scale;
    }

    _createDrop(randomY = false) {
      return {
        x: Math.random(),
        y: randomY ? Math.random() : -Math.random() * 0.2,
        speed: 0.95 + Math.random() * 0.55,
        length: 14 + Math.random() * 18,
        alpha: 0.16 + Math.random() * 0.34,
      };
    }

    getSeverityLabel() {
      if (this.intensity >= 0.8) return 'Tempest';
      if (this.intensity >= 0.58) return 'Gale';
      return 'Squall';
    }

    update(dt, elapsedTime, viewportWidth, viewportHeight, particles, cameraX, activeStorm, countdownProgress = null) {
      // Storm ramps dynamically toward peak tempest as the countdown approaches zero
      if (activeStorm) {
        if (countdownProgress !== null) {
          const p = Math.max(0, Math.min(1, countdownProgress));
          this.intensity = Math.min(1, this.config.baseIntensity + (1 - this.config.baseIntensity) * p);
        } else {
          this.intensity = Math.min(1, this.config.baseIntensity + elapsedTime * 0.0045);
        }
      } else {
        this.intensity = this.config.baseIntensity;
      }

      // Wind gusts
      this._windTimer -= dt;
      if (this._windTimer <= 0) {
        this._windTimer = 2.4 + Math.random() * 3.2;
        const direction = Math.random() > 0.2 ? -1 : 1;
        this.targetWind = direction * (110 + this.intensity * 210);
      }
      this.wind += (this.targetWind - this.wind) * (1 - Math.exp(-1.4 * dt));

      // Rain drop updates (normalized 0..1 screen coords for effortless resizing)
      const activeCount = Math.floor(this.config.maxRainDrops * (0.42 + this.intensity * 0.58));
      const windNorm = this.wind / Math.max(640, viewportWidth);
      const groundNorm = 0.78;

      for (let i = 0; i < activeCount; i += 1) {
        const drop = this.rainDrops[i];
        drop.x += windNorm * dt * drop.speed * 1.4;
        drop.y += dt * drop.speed * (0.9 + this.intensity * 0.65);

        if (drop.x < -0.05) drop.x += 1.1;
        if (drop.x > 1.05) drop.x -= 1.1;

        if (drop.y > groundNorm) {
          if (particles && Math.random() < 0.14) {
            particles.emitSplash(cameraX + drop.x * viewportWidth, ns.Config.WORLD.groundY + 2);
          }
          drop.y = -0.04;
          drop.x = Math.random();
        }
      }

      // Lightning countdown & flash decay
      if (this.flashAlpha > 0) {
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);
      }
      if (this._boltTimer > 0) {
        this._boltTimer -= dt;
        if (this._boltTimer <= 0) {
          this.activeBolt = null;
        }
      }

      this._nextLightning -= dt;
      if (this._nextLightning <= 0) {
        this.triggerLightning(cameraX + viewportWidth * (0.18 + Math.random() * 0.64));
        this._nextLightning = this._randomLightningDelay();
      }
    }

    triggerLightning(worldX) {
      const points = [];
      let cx = worldX;
      let cy = -20;
      const targetY = ns.Config.WORLD.groundY - 40;
      const segments = 9;
      for (let i = 0; i <= segments; i += 1) {
        points.push({ x: cx, y: cy });
        cx += (Math.random() - 0.5) * 64;
        cy += (targetY + 20) / segments;
      }

      this.activeBolt = { points };
      this._boltTimer = 0.18;
      this.flashAlpha = 0.92;

      if (typeof this.onLightning === 'function') {
        this.onLightning(0.6 + this.intensity * 0.4);
      }
    }

    drawBolt(ctx, cameraX, worldOffsetY, shakeX, shakeY) {
      if (!this.activeBolt) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(218, 240, 255, 0.95)';
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#9bd4ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      this.activeBolt.points.forEach((pt, idx) => {
        const sx = pt.x - cameraX + shakeX;
        const sy = pt.y + worldOffsetY + shakeY;
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
      ctx.restore();
    }

    drawRain(ctx, viewportWidth, viewportHeight) {
      const density = this.densityScale !== undefined ? this.densityScale : 1;
      const activeCount = Math.floor(
        this.config.maxRainDrops * (0.42 + this.intensity * 0.58) * density
      );
      const slantX = this.wind * 0.042;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.25;

      for (let i = 0; i < activeCount; i += 1) {
        const drop = this.rainDrops[i];
        const px = drop.x * viewportWidth;
        const py = drop.y * viewportHeight;

        ctx.strokeStyle = `rgba(176, 214, 240, ${(drop.alpha * (0.75 + this.intensity * 0.3)).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + slantX, py + drop.length);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ns.WeatherSystem = WeatherSystem;
})(window.StromShelter = window.StromShelter || {});
