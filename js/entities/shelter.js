(function (ns) {
  'use strict';

  /**
   * The Strom Shelter structure: provides warmth, protection from storm exposure,
   * an animated chimney ember emitter, warm beacon lighting, and repairable integrity.
   */
  class Shelter extends ns.Entity {
    constructor() {
      const cfg = ns.Config.SHELTER;
      super(cfg.x, ns.Config.WORLD.groundY, cfg.width, cfg.height);
      this.maxIntegrity = cfg.maxIntegrity;
      this.integrity = cfg.maxIntegrity;
      this.doorX = this.x - 24;
      this.chimneyX = this.x - 66;
      this.chimneyY = this.y - this.height + 28;
      this._emberTimer = 0;
      this._buildPulse = 0;
    }

    reset() {
      this.integrity = this.maxIntegrity;
      this._emberTimer = 0;
      this._buildPulse = 0;
    }

    triggerBuildPulse() {
      this._buildPulse = 1;
    }

    isPlayerInWarmthRange(playerX) {
      return Math.abs(playerX - this.x) <= ns.Config.SHELTER.warmthRadius;
    }

    isPlayerAtDoor(playerX) {
      return Math.abs(playerX - this.doorX) <= ns.Config.SHELTER.interactRadius;
    }

    repair(amount) {
      const before = this.integrity;
      this.integrity = Math.min(this.maxIntegrity, this.integrity + amount);
      return Math.round(this.integrity - before);
    }

    update(dt, stormIntensity, particles, wind, isPlaying, protection = 0) {
      if (isPlaying) {
        const windFactor = 0.75 + Math.min(1, Math.abs(wind) / 280) * 0.65;
        const rainFactor = 0.45 + stormIntensity * 1.15;
        const mitigation = 1 - Math.max(0, Math.min(0.75, protection));
        const damage = ns.Config.SHELTER.stormDamageBase * rainFactor * windFactor * mitigation;
        this.integrity = Math.max(0, this.integrity - damage * dt);
      }

      if (this._buildPulse > 0) {
        this._buildPulse = Math.max(0, this._buildPulse - dt * 3.2);
      }

      // Emit drifting chimney embers
      this._emberTimer -= dt;
      if (this._emberTimer <= 0 && particles) {
        this._emberTimer = 0.14 + Math.random() * 0.16;
        particles.emitEmber(this.chimneyX, this.chimneyY, wind);
      }
    }

    draw(ctx, sprites, elapsedTime, stormIntensity) {
      const flicker = 0.88 + Math.sin(elapsedTime * 7.5) * 0.06 + Math.sin(elapsedTime * 13.2) * 0.04;
      const healthRatio = this.integrity / this.maxIntegrity;

      // Soft ambient hearth glow cast around the shelter
      const glowRadius = 210 + healthRatio * 90;
      const glow = ctx.createRadialGradient(
        this.x + 24,
        this.y - 78,
        16,
        this.x + 24,
        this.y - 78,
        glowRadius
      );
      glow.addColorStop(0, `rgba(255, 186, 73, ${(0.34 * flicker * (0.5 + healthRatio * 0.5)).toFixed(3)})`);
      glow.addColorStop(0.55, `rgba(255, 150, 48, ${(0.12 * flicker).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 150, 48, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(this.x + 24, this.y - 78, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Shelter contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + 4, this.width * 0.48, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Render SVG sprite (with construction bounce pulse & procedural fallback)
      const bounce = this._buildPulse > 0 ? Math.sin(this._buildPulse * Math.PI) * 6 : 0;
      sprites.draw(ctx, 'shelter', this.x, this.y + 4 - bounce, this.width + bounce * 1.4, this.height + bounce, {
        fallback: (c, w, h) => {
          c.fillStyle = '#3d332d';
          c.fillRect(-w * 0.4, -h * 0.55, w * 0.8, h * 0.55);
          c.fillStyle = '#293542';
          c.beginPath();
          c.moveTo(-w * 0.48, -h * 0.52);
          c.lineTo(0, -h * 0.85);
          c.lineTo(w * 0.48, -h * 0.52);
          c.closePath();
          c.fill();
          c.fillStyle = '#ffb84d';
          c.fillRect(w * 0.08, -h * 0.4, w * 0.16, h * 0.18);
        },
      });

      // Subtle blinking warning beacon on the antenna mast during heavy storms
      const beaconPulse = Math.max(0, Math.sin(elapsedTime * (2.4 + stormIntensity * 2.5)));
      if (beaconPulse > 0.25) {
        const bx = this.x + 92;
        const by = this.y - this.height + 11;
        ctx.save();
        ctx.fillStyle = `rgba(255, 158, 74, ${(beaconPulse * 0.9).toFixed(2)})`;
        ctx.shadowBlur = 16;
        ctx.shadowColor = '#ff8c2b';
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Visible structural damage cracks when shelter is weak
      if (healthRatio < 0.6) {
        ctx.save();
        ctx.strokeStyle = healthRatio < 0.3 ? 'rgba(228, 92, 92, 0.85)' : 'rgba(25, 18, 14, 0.72)';
        ctx.lineWidth = healthRatio < 0.3 ? 2.4 : 1.8;
        ctx.beginPath();
        ctx.moveTo(this.x - 42, this.y - 105);
        ctx.lineTo(this.x - 28, this.y - 82);
        ctx.lineTo(this.x - 36, this.y - 58);
        if (healthRatio < 0.35) {
          ctx.moveTo(this.x + 48, this.y - 118);
          ctx.lineTo(this.x + 34, this.y - 90);
          ctx.lineTo(this.x + 44, this.y - 68);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Diegetic shelter health bar above roof when damaged
      if (healthRatio < 0.995) {
        const barW = 112;
        const barH = 7;
        const bx = this.x - barW / 2;
        const by = this.y - this.height - 14;
        ctx.fillStyle = 'rgba(8, 14, 22, 0.82)';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        ctx.fillStyle = healthRatio < 0.3 ? '#e45c5c' : healthRatio < 0.6 ? '#ffba49' : '#58c28a';
        ctx.fillRect(bx, by, barW * healthRatio, barH);
      }
    }
  }

  ns.Shelter = Shelter;
})(window.StromShelter = window.StromShelter || {});
