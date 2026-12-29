(function (ns) {
  'use strict';

  /**
   * Lightweight particle system for chimney embers, rain ground splashes,
   * repair sparks, and supply pickup bursts.
   */
  class ParticleSystem {
    constructor(maxParticles = 240) {
      this.maxParticles = maxParticles;
      this.items = [];
    }

    clear() {
      this.items.length = 0;
    }

    spawn(options) {
      if (this.items.length >= this.maxParticles) {
        this.items.shift();
      }
      this.items.push({
        x: options.x || 0,
        y: options.y || 0,
        vx: options.vx || 0,
        vy: options.vy || 0,
        size: options.size || 2.5,
        life: options.life || 0.6,
        maxLife: options.life || 0.6,
        gravity: options.gravity !== undefined ? options.gravity : 0,
        color: options.color || '#ffd275',
        glow: Boolean(options.glow),
      });
    }

    emitEmber(x, y, wind) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 10,
        y,
        vx: wind * 0.25 + (Math.random() - 0.5) * 28,
        vy: -32 - Math.random() * 44,
        size: 1.8 + Math.random() * 2.2,
        life: 1.0 + Math.random() * 1.1,
        gravity: -8,
        color: Math.random() > 0.35 ? '#ffb347' : '#ff7b29',
        glow: true,
      });
    }

    emitBurst(x, y, count = 12, color = '#ffd275') {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 45 + Math.random() * 95;
        this.spawn({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          size: 2 + Math.random() * 2.2,
          life: 0.35 + Math.random() * 0.4,
          gravity: 220,
          color,
          glow: true,
        });
      }
    }

    emitSplash(x, y) {
      this.spawn({
        x,
        y,
        vx: (Math.random() - 0.5) * 38,
        vy: -28 - Math.random() * 34,
        size: 1.5,
        life: 0.16 + Math.random() * 0.12,
        gravity: 240,
        color: 'rgba(176, 214, 240, 0.72)',
        glow: false,
      });
    }

    update(dt) {
      for (let i = this.items.length - 1; i >= 0; i -= 1) {
        const p = this.items[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.items.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    draw(ctx) {
      for (const p of this.items) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (p.glow) {
          ctx.shadowBlur = 8;
          ctx.shadowColor = p.color;
        }
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.55 + alpha * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  ns.ParticleSystem = ParticleSystem;
})(window.StromShelter = window.StromShelter || {});
