(function (ns) {
  'use strict';

  /**
   * Layered HTML5 Canvas 2D renderer with automatic DPR scaling, parallax sky,
   * terrain silhouettes, entity rendering, dynamic lighting, weather, and post-FX.
   */
  class Renderer {
    constructor(canvas, spriteRenderer) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.sprites = spriteRenderer;

      this.viewportWidth = 1280;
      this.viewportHeight = 720;
      this.dpr = 1;

      this._trees = this._buildTreeLine();
      this._resizeBound = this.resize.bind(this);
      window.addEventListener('resize', this._resizeBound);
      this.resize();
    }

    destroy() {
      window.removeEventListener('resize', this._resizeBound);
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.viewportWidth = Math.max(320, Math.floor(rect.width || window.innerWidth));
      this.viewportHeight = Math.max(240, Math.floor(rect.height || window.innerHeight));
      this.dpr = Math.min(window.devicePixelRatio || 1, ns.Config.RENDER.maxDpr);

      this.canvas.width = Math.floor(this.viewportWidth * this.dpr);
      this.canvas.height = Math.floor(this.viewportHeight * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    _buildTreeLine() {
      const trees = [];
      let x = 20;
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      while (x < ns.Config.WORLD.width) {
        // Keep clearing around shelter open
        const distFromShelter = Math.abs(x - ns.Config.SHELTER.x);
        if (distFromShelter > 220) {
          trees.push({
            x,
            height: 75 + rand() * 88,
            width: 34 + rand() * 26,
            swayOffset: rand() * Math.PI * 2,
            layer: rand() > 0.45 ? 1 : 0,
          });
        }
        x += 48 + rand() * 64;
      }
      return trees;
    }

    /**
     * Render a complete frame using the current game state.
     */
    renderFrame(scene) {
      const ctx = this.ctx;
      const vw = this.viewportWidth;
      const vh = this.viewportHeight;
      const { camera, weather, shelter, player, crates, particles, elapsedTime } = scene;
      const groundScreenY = Math.round(vh * 0.78);
      const worldOffsetY = groundScreenY - ns.Config.WORLD.groundY;

      ctx.save();

      // 1. Sky gradient + subtle lightning illumination
      this._drawSky(ctx, vw, vh, weather.flashAlpha, weather.intensity);

      // 2. Drifting storm clouds
      this._drawClouds(ctx, vw, vh, camera.x, elapsedTime, weather.intensity);

      // 3. Distant parallax mountains
      this._drawMountains(ctx, vw, groundScreenY, camera.x, weather.flashAlpha);

      // 4. Lightning bolt fork (behind foreground silhouettes)
      if (weather.activeBolt) {
        weather.drawBolt(ctx, camera.x, worldOffsetY, camera.shakeX, camera.shakeY);
      }

      // Apply world camera transform for grounded elements
      ctx.save();
      ctx.translate(
        Math.round(-camera.x + camera.shakeX),
        Math.round(worldOffsetY + camera.shakeY)
      );

      // 5. Pine tree line silhouettes swaying with storm wind
      this._drawTrees(ctx, elapsedTime, weather.wind, camera.x, vw);

      // 6. Ground terrain & wet puddle reflections
      this._drawGround(ctx, camera.x, vw, vh - worldOffsetY, weather.flashAlpha, shelter);

      // 7. Shelter structure
      shelter.draw(ctx, this.sprites, elapsedTime, weather.intensity);

      // 8. Supply crates
      for (const crate of crates) {
        if (!crate.collected) {
          this._drawCrate(ctx, crate, elapsedTime);
        }
      }

      // 9. Survivor character (hidden when inside shelter)
      if (!player.insideShelter) {
        player.draw(ctx, this.sprites, elapsedTime);
      }

      // 10. Pooled particles (chimney embers, rain splashes, sparks)
      particles.draw(ctx);

      ctx.restore();

      // 11. Screen-space atmospheric rain & subtle fog bank
      this._drawFog(ctx, vw, vh, groundScreenY);
      weather.drawRain(ctx, vw, vh);

      // 12. Subtle lightning flash wash
      if (weather.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(205, 228, 255, ${(weather.flashAlpha * 0.24).toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
      }

      // 13. Cinematic edge vignette
      this._drawVignette(ctx, vw, vh, player.insideShelter);

      ctx.restore();
    }

    _drawSky(ctx, vw, vh, flashAlpha, intensity) {
      const grad = ctx.createLinearGradient(0, 0, 0, vh);
      const brighten = flashAlpha * 28;
      const topR = Math.round(8 + brighten * 0.7);
      const topG = Math.round(16 + brighten * 0.9);
      const topB = Math.round(28 + brighten * 1.1);
      const midR = Math.round(20 + (1 - intensity) * 6 + brighten * 0.8);
      const midG = Math.round(35 + (1 - intensity) * 8 + brighten);
      const midB = Math.round(54 + (1 - intensity) * 10 + brighten * 1.1);

      grad.addColorStop(0, `rgb(${topR}, ${topG}, ${topB})`);
      grad.addColorStop(0.62, `rgb(${midR}, ${midG}, ${midB})`);
      grad.addColorStop(1, '#182633');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);
    }

    _drawClouds(ctx, vw, vh, cameraX, time, intensity) {
      ctx.save();
      const cloudCount = 8;
      for (let i = 0; i < cloudCount; i += 1) {
        const speed = 14 + (i % 3) * 7 + intensity * 12;
        const span = vw + 420;
        const rawX = (i * 290 - cameraX * 0.08 + time * speed) % span;
        const x = (rawX < 0 ? rawX + span : rawX) - 210;
        const y = 42 + (i % 3) * 52;
        const rx = 145 + (i % 4) * 38;
        const ry = 36 + (i % 2) * 16;

        ctx.fillStyle = `rgba(11, 20, 32, ${(0.28 + intensity * 0.14).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawMountains(ctx, vw, groundScreenY, cameraX, flashAlpha) {
      const drawRidge = (parallax, baseHeight, color, step, seedOffset) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, groundScreenY);
        for (let x = -step; x <= vw + step; x += step) {
          const worldSample = (x + cameraX * parallax) * 0.0045 + seedOffset;
          const peak =
            Math.abs(Math.sin(worldSample)) * baseHeight +
            Math.abs(Math.cos(worldSample * 2.3)) * (baseHeight * 0.35);
          ctx.lineTo(x, groundScreenY - 38 - peak);
        }
        ctx.lineTo(vw, groundScreenY);
        ctx.closePath();
        ctx.fill();
      };

      const ridgeColorFar = flashAlpha > 0.2 ? '#23354a' : '#132130';
      const ridgeColorNear = flashAlpha > 0.2 ? '#1c2b3d' : '#101b27';

      drawRidge(0.14, 155, ridgeColorFar, 56, 0.7);
      drawRidge(0.28, 95, ridgeColorNear, 42, 2.4);
    }

    _drawTrees(ctx, time, wind, cameraX, vw) {
      const groundY = ns.Config.WORLD.groundY;
      for (const tree of this._trees) {
        if (tree.x < cameraX - 100 || tree.x > cameraX + vw + 100) continue;

        const sway = Math.sin(time * 2.2 + tree.swayOffset) * (3.5 + Math.abs(wind) * 0.025);
        ctx.fillStyle = tree.layer === 1 ? '#0e1821' : '#14222f';

        // Stylized layered pine silhouette
        ctx.beginPath();
        ctx.moveTo(tree.x + sway, groundY - tree.height);
        ctx.lineTo(tree.x - tree.width * 0.52, groundY - 10);
        ctx.lineTo(tree.x + tree.width * 0.52, groundY - 10);
        ctx.closePath();
        ctx.fill();

        // Trunk
        ctx.fillRect(tree.x - 3, groundY - 14, 6, 16);
      }
    }

    _drawGround(ctx, cameraX, vw, maxWorldY, flashAlpha, shelter) {
      const groundY = ns.Config.WORLD.groundY;
      const startX = Math.max(0, cameraX - 40);
      const drawW = vw + 80;

      const grad = ctx.createLinearGradient(0, groundY, 0, Math.max(groundY + 180, maxWorldY));
      grad.addColorStop(0, flashAlpha > 0.25 ? '#263847' : ns.Config.RENDER.groundTopColor);
      grad.addColorStop(0.25, '#121c25');
      grad.addColorStop(1, ns.Config.RENDER.groundBottomColor);

      ctx.fillStyle = grad;
      ctx.fillRect(startX, groundY, drawW, Math.max(260, maxWorldY - groundY + 40));

      // Wet horizon rim highlight
      ctx.fillStyle = 'rgba(130, 172, 204, 0.14)';
      ctx.fillRect(startX, groundY, drawW, 2);

      // Subtle stone path leading away from shelter door
      ctx.fillStyle = 'rgba(72, 86, 99, 0.35)';
      ctx.beginPath();
      ctx.ellipse(shelter.x - 32, groundY + 12, 68, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm window reflection pool on wet ground
      const glow = ctx.createRadialGradient(
        shelter.x + 36,
        groundY + 8,
        10,
        shelter.x + 36,
        groundY + 8,
        190
      );
      glow.addColorStop(0, 'rgba(255, 184, 77, 0.24)');
      glow.addColorStop(0.6, 'rgba(255, 162, 56, 0.06)');
      glow.addColorStop(1, 'rgba(255, 162, 56, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(shelter.x - 160, groundY, 400, 120);
    }

    _drawCrate(ctx, crate, time) {
      const groundY = ns.Config.WORLD.groundY;
      const pulse = 0.55 + Math.sin(time * 3.4 + crate.x) * 0.25;

      // Subtle beacon glint so crates stand out in the dark rain
      const aura = ctx.createRadialGradient(crate.x, groundY - 18, 4, crate.x, groundY - 18, 38);
      aura.addColorStop(0, `rgba(255, 196, 92, ${(0.28 * pulse).toFixed(2)})`);
      aura.addColorStop(1, 'rgba(255, 196, 92, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(crate.x, groundY - 18, 38, 0, Math.PI * 2);
      ctx.fill();

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(crate.x, groundY + 2, 20, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      this.sprites.draw(ctx, 'crate', crate.x, groundY + 2, 42, 42, {
        fallback: (c, w, h) => {
          c.fillStyle = '#6f553d';
          c.fillRect(-w / 2, -h, w, h);
          c.strokeStyle = '#e0a444';
          c.lineWidth = 2;
          c.strokeRect(-w / 2 + 2, -h + 2, w - 4, h - 4);
        },
      });
    }

    _drawFog(ctx, vw, vh, groundScreenY) {
      const fog = ctx.createLinearGradient(0, groundScreenY - 90, 0, groundScreenY + 35);
      fog.addColorStop(0, 'rgba(130, 165, 195, 0)');
      fog.addColorStop(0.7, ns.Config.RENDER.fogColor);
      fog.addColorStop(1, 'rgba(130, 165, 195, 0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, groundScreenY - 90, vw, 130);
    }

    _drawVignette(ctx, vw, vh, insideShelter) {
      const radius = Math.max(vw, vh) * (insideShelter ? 0.65 : 0.78);
      const grad = ctx.createRadialGradient(vw / 2, vh / 2, radius * 0.35, vw / 2, vh / 2, radius);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, insideShelter ? 'rgba(5, 8, 12, 0.62)' : 'rgba(5, 10, 16, 0.48)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  ns.Renderer = Renderer;
})(window.StromShelter = window.StromShelter || {});
