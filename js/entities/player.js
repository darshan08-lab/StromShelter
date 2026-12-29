(function (ns) {
  'use strict';

  /**
   * Playable Survivor entity with smooth horizontal acceleration, sprinting,
   * stamina & warmth survival stats, toggleable brass lantern, and bobbing walk cycle.
   */
  class Player extends ns.Entity {
    constructor() {
      const cfg = ns.Config.PLAYER;
      super(ns.Config.SHELTER.x - 135, ns.Config.WORLD.groundY, cfg.width, cfg.height);
      this.facing = 1; // 1 = right, -1 = left
      this.lanternOn = true;
      this.insideShelter = false;

      this.stamina = 100;
      this.warmth = 100;
      this.supplies = 0;
      this.inventory = {
        wood: 0,
        stone: 0,
        leaves: 0,
      };
      this.inventoryCapacity = 8;
      this.storage = {
        wood: 0,
        stone: 0,
        leaves: 0,
        supplies: 0,
      };

      this._walkCycle = 0;
      this._stepTimer = 0;
    }

    getBackpackCount() {
      return (
        (this.inventory.wood || 0) +
        (this.inventory.stone || 0) +
        (this.inventory.leaves || 0) +
        (this.supplies || 0)
      );
    }

    addItem(type, amount = 1) {
      const current = this.getBackpackCount();
      if (current < this.inventoryCapacity) {
        const fit = Math.min(amount, this.inventoryCapacity - current);
        const overflow = amount - fit;
        if (type === 'supplies') this.supplies += fit;
        else this.inventory[type] = (this.inventory[type] || 0) + fit;
        if (overflow > 0) this.storage[type] = (this.storage[type] || 0) + overflow;
        return { storedInOverflow: overflow > 0 };
      }
      this.storage[type] = (this.storage[type] || 0) + amount;
      return { storedInOverflow: true };
    }

    depositAllToStorage() {
      this.storage.wood += this.inventory.wood || 0;
      this.storage.stone += this.inventory.stone || 0;
      this.storage.leaves += this.inventory.leaves || 0;
      this.storage.supplies += this.supplies || 0;
      this.inventory.wood = 0;
      this.inventory.stone = 0;
      this.inventory.leaves = 0;
      this.supplies = 0;
    }

    reset() {
      this.x = ns.Config.SHELTER.x - 135;
      this.y = ns.Config.WORLD.groundY;
      this.vx = 0;
      this.facing = 1;
      this.lanternOn = true;
      this.insideShelter = false;
      this.stamina = 100;
      this.warmth = 100;
      this.supplies = 0;
      this.inventory = {
        wood: 0,
        stone: 0,
        leaves: 0,
      };
      this.storage = {
        wood: 0,
        stone: 0,
        leaves: 0,
        supplies: 0,
      };
      this._walkCycle = 0;
      this._stepTimer = 0;
    }

    toggleLantern() {
      this.lanternOn = !this.lanternOn;
      return this.lanternOn;
    }

    update(dt, input, shelter, stormIntensity, audio, obstacles = []) {
      const cfg = ns.Config.PLAYER;

      if (this.insideShelter) {
        this.vx = 0;
        this.stamina = Math.min(100, this.stamina + cfg.staminaRegenRate * 1.4 * dt);
        this.warmth = Math.min(100, this.warmth + cfg.warmthRegenInside * dt);
        return;
      }

      const axis = input.getHorizontalAxis();
      const wantsSprint = input.isDown('sprint') && axis !== 0 && this.stamina > 2;
      const maxSpeed = wantsSprint ? cfg.sprintSpeed : cfg.walkSpeed;

      if (axis !== 0) {
        this.facing = axis;
        this.vx += axis * cfg.acceleration * dt;
        if (Math.abs(this.vx) > maxSpeed) {
          this.vx = Math.sign(this.vx) * maxSpeed;
        }
      } else {
        const drop = cfg.friction * dt;
        if (Math.abs(this.vx) <= drop) this.vx = 0;
        else this.vx -= Math.sign(this.vx) * drop;
      }

      const prevX = this.x;
      const nextX = Math.max(
        ns.Config.WORLD.leftBound,
        Math.min(ns.Config.WORLD.rightBound, this.x + this.vx * dt)
      );

      // Solid-object collision detection (prevents walking through rocks & foreground trees)
      const playerHalfW = this.width * 0.36;
      let resolvedX = nextX;
      for (const obs of obstacles) {
        const minDist = playerHalfW + obs.halfWidth;
        const dist = resolvedX - obs.x;
        if (Math.abs(dist) < minDist) {
          const pushDir = prevX <= obs.x ? -1 : 1;
          resolvedX = obs.x + pushDir * minDist;
          this.vx = 0;
        }
      }

      this.x = Math.max(
        ns.Config.WORLD.leftBound,
        Math.min(ns.Config.WORLD.rightBound, resolvedX)
      );

      // Stamina
      if (wantsSprint) {
        this.stamina = Math.max(0, this.stamina - cfg.staminaDrainRate * dt);
      } else {
        this.stamina = Math.min(100, this.stamina + cfg.staminaRegenRate * dt);
      }

      // Warmth exposure
      const nearShelter = shelter.isPlayerInWarmthRange(this.x);
      if (nearShelter) {
        this.warmth = Math.min(100, this.warmth + cfg.warmthRegenInside * 0.45 * dt);
      } else {
        const drain = cfg.warmthDrainOutside * (0.65 + stormIntensity * 0.9);
        const lanternSave = this.lanternOn ? cfg.warmthRegenNearLantern : 0;
        this.warmth = Math.max(0, this.warmth - Math.max(0.25, drain - lanternSave) * dt);
      }

      // Walk cycle bob & wet footsteps
      const speed = Math.abs(this.vx);
      if (speed > 18) {
        this._walkCycle += dt * (speed / 34);
        this._stepTimer -= dt;
        if (this._stepTimer <= 0) {
          this._stepTimer = wantsSprint ? 0.25 : 0.38;
          if (audio) audio.playFootstep();
        }
      } else {
        this._walkCycle = 0;
        this._stepTimer = 0.08;
      }
    }

    draw(ctx, sprites, elapsedTime) {
      const bobY = Math.abs(this.vx) > 18 ? Math.abs(Math.sin(this._walkCycle * 1.4)) * -3.5 : Math.sin(elapsedTime * 2) * 0.8;
      const lanternX = this.x + this.facing * 18;
      const lanternY = this.y - 26 + bobY;

      // Dynamic brass lantern light pool
      if (this.lanternOn) {
        const flicker = 0.92 + Math.sin(elapsedTime * 11 + this.x * 0.05) * 0.06;
        const radius = 155 * flicker;
        const light = ctx.createRadialGradient(lanternX, lanternY, 4, lanternX, lanternY, radius);
        light.addColorStop(0, 'rgba(255, 214, 118, 0.42)');
        light.addColorStop(0.45, 'rgba(255, 174, 66, 0.14)');
        light.addColorStop(1, 'rgba(255, 174, 66, 0)');
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.arc(lanternX, lanternY, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + 2, 16, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Draw survivor sprite (flipped when facing left)
      sprites.draw(ctx, 'player', this.x, this.y + 3 + bobY, 56, 84, {
        flipX: this.facing < 0,
        fallback: (c, w, h) => {
          c.fillStyle = '#2f5661';
          c.fillRect(-w * 0.25, -h * 0.72, w * 0.5, h * 0.56);
          c.fillStyle = '#d8b499';
          c.beginPath();
          c.arc(0, -h * 0.8, 9, 0, Math.PI * 2);
          c.fill();
        },
      });
    }
  }

  ns.Player = Player;
})(window.StromShelter = window.StromShelter || {});
