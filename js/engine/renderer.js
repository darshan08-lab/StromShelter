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
      this._rocks = this._buildRocks();
      this._grass = this._buildGrass();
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

    _buildRocks() {
      const rocks = [];
      const positions = [180, 440, 710, 960, 1420, 1690, 1940, 2220];
      positions.forEach((x, i) => {
        rocks.push({
          x,
          rx: 18 + (i % 3) * 9,
          ry: 11 + (i % 2) * 5,
          shade: i % 2 === 0 ? '#2b3642' : '#242e38',
        });
      });
      return rocks;
    }

    _buildGrass() {
      const tufts = [];
      let x = 24;
      let seed = 4242;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      while (x < ns.Config.WORLD.width) {
        tufts.push({
          x,
          height: 8 + rand() * 9,
          blades: 3 + (rand() > 0.5 ? 2 : 0),
          phase: rand() * Math.PI * 2,
        });
        x += 22 + rand() * 28;
      }
      return tufts;
    }

    /**
     * Render a complete frame using the current game state.
     */
    renderFrame(scene) {
      const ctx = this.ctx;
      const vw = this.viewportWidth;
      const vh = this.viewportHeight;
      const { camera, weather, shelter, player, crates, resources, switches, hazards, projectiles, popups, particles, elapsedTime } = scene;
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

      // 6b. Environment details: rocks, swaying grass tufts & forest campsite
      this._drawRocks(ctx, camera.x, vw);
      this._drawGrass(ctx, elapsedTime, weather.wind, camera.x, vw);
      this._drawCampsite(ctx, shelter.x + 178, elapsedTime, weather.wind);

      // 7. Shelter structure
      shelter.draw(ctx, this.sprites, elapsedTime, weather.intensity);

      // 8. Supply crates & survival resource pickups (wood, stone, leaves)
      for (const crate of crates) {
        if (!crate.collected) {
          this._drawCrate(ctx, crate, elapsedTime);
        }
      }
      if (resources) {
        for (const res of resources) {
          if (!res.collected) {
            this._drawResource(ctx, res, elapsedTime);
          }
        }
      }
      if (switches) {
        for (const sw of switches) {
          this._drawSwitchAndGate(ctx, sw, elapsedTime);
        }
      }
      if (hazards) {
        for (const hz of hazards) {
          this._drawHazard(ctx, hz, elapsedTime);
        }
      }

      // 9. Survivor character (hidden when inside shelter)
      if (!player.insideShelter) {
        player.draw(ctx, this.sprites, elapsedTime);
      }

      // 10. Pooled particles (chimney embers, rain splashes, sparks)
      particles.draw(ctx);

      // 10a. Falling branches & flying wind debris
      if (projectiles) {
        this._drawProjectiles(ctx, projectiles);
      }

      // 10b. Floating collection popups (+1 Wood, +1 Stone, etc.)
      if (popups) {
        this._drawPopups(ctx, popups);
      }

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
      grad.addColorStop(0.55, `rgb(${midR}, ${midG}, ${midB})`);
      grad.addColorStop(0.76, `rgb(${Math.min(255, Math.round(38 + brighten))}, ${Math.min(255, Math.round(52 + brighten))}, ${Math.min(255, Math.round(70 + brighten))})`);
      grad.addColorStop(1, '#182633');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);

      // Subtle visible storm horizon haze band
      const horizonY = Math.round(vh * 0.72);
      const haze = ctx.createLinearGradient(0, horizonY - 90, 0, horizonY + 30);
      haze.addColorStop(0, 'rgba(92, 128, 160, 0)');
      haze.addColorStop(0.6, `rgba(92, 128, 160, ${(0.12 + flashAlpha * 0.14).toFixed(3)})`);
      haze.addColorStop(1, 'rgba(20, 32, 46, 0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, horizonY - 90, vw, 120);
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

    getSolidObstacles() {
      const obstacles = [];
      for (const rock of this._rocks) {
        obstacles.push({
          type: 'rock',
          x: rock.x,
          halfWidth: rock.rx * 0.85,
        });
      }
      for (const tree of this._trees) {
        if (tree.layer === 1) {
          obstacles.push({
            type: 'tree',
            x: tree.x,
            halfWidth: 10,
          });
        }
      }
      return obstacles;
    }

    _drawRocks(ctx, cameraX, vw) {
      const groundY = ns.Config.WORLD.groundY;
      for (const rock of this._rocks) {
        if (rock.x < cameraX - 60 || rock.x > cameraX + vw + 60) continue;
        // Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.beginPath();
        ctx.ellipse(rock.x, groundY + 3, rock.rx * 1.15, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Boulder body
        ctx.fillStyle = rock.shade;
        ctx.beginPath();
        ctx.ellipse(rock.x, groundY, rock.rx, rock.ry, 0, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();

        // Subtle wet rim highlight
        ctx.strokeStyle = 'rgba(155, 192, 224, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(rock.x, groundY, rock.rx - 1, rock.ry - 1, 0, Math.PI * 1.12, Math.PI * 1.82);
        ctx.stroke();
      }
    }

    _drawGrass(ctx, time, wind, cameraX, vw) {
      const groundY = ns.Config.WORLD.groundY;
      const windLean = wind * 0.022;
      ctx.save();
      ctx.strokeStyle = '#243c3a';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const tuft of this._grass) {
        if (tuft.x < cameraX - 24 || tuft.x > cameraX + vw + 24) continue;
        const sway = Math.sin(time * 3.1 + tuft.phase) * 2.2 + windLean;
        for (let b = 0; b < tuft.blades; b += 1) {
          const offset = (b - (tuft.blades - 1) / 2) * 3.4;
          const h = tuft.height * (b % 2 === 0 ? 1 : 0.78);
          ctx.beginPath();
          ctx.moveTo(tuft.x + offset, groundY + 2);
          ctx.quadraticCurveTo(
            tuft.x + offset + sway * 0.5,
            groundY - h * 0.55,
            tuft.x + offset + sway,
            groundY - h
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawCampsite(ctx, cx, time, wind) {
      const groundY = ns.Config.WORLD.groundY;
      const flicker = 0.85 + Math.sin(time * 9.5) * 0.1 + Math.sin(time * 16.3) * 0.05;

      // Warm campfire light pool
      const glow = ctx.createRadialGradient(cx, groundY - 8, 6, cx, groundY - 8, 130 * flicker);
      glow.addColorStop(0, 'rgba(255, 168, 62, 0.36)');
      glow.addColorStop(0.55, 'rgba(255, 118, 36, 0.12)');
      glow.addColorStop(1, 'rgba(255, 118, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, groundY - 8, 130 * flicker, 0, Math.PI * 2);
      ctx.fill();

      // Fallen log seat beside campfire
      ctx.fillStyle = '#3b2d22';
      ctx.beginPath();
      ctx.roundRect(cx + 34, groundY - 11, 44, 12, 5);
      ctx.fill();
      ctx.fillStyle = '#5c4635';
      ctx.beginPath();
      ctx.ellipse(cx + 36, groundY - 5, 4, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stone fire ring
      ctx.fillStyle = '#38414d';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.ellipse(cx + i * 9, groundY + 1, 6, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crossed firewood logs
      ctx.strokeStyle = '#4a3525';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 12, groundY - 1);
      ctx.lineTo(cx + 12, groundY - 7);
      ctx.moveTo(cx + 12, groundY - 1);
      ctx.lineTo(cx - 12, groundY - 7);
      ctx.stroke();

      // Animated flames leaning with wind
      const lean = Math.max(-6, Math.min(6, wind * 0.018));
      ctx.fillStyle = '#ff7b29';
      ctx.beginPath();
      ctx.moveTo(cx - 10, groundY - 3);
      ctx.quadraticCurveTo(cx + lean, groundY - 26 * flicker, cx + 10, groundY - 3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffd26a';
      ctx.beginPath();
      ctx.moveTo(cx - 5, groundY - 4);
      ctx.quadraticCurveTo(cx + lean * 0.7, groundY - 18 * flicker, cx + 5, groundY - 4);
      ctx.closePath();
      ctx.fill();
    }

    _drawProjectiles(ctx, projectiles) {
      ctx.save();
      for (const proj of projectiles) {
        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(proj.angle || 0);
        if (proj.type === 'branch') {
          ctx.strokeStyle = '#6e4c30';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-14, 0);
          ctx.lineTo(14, 0);
          ctx.moveTo(2, 0);
          ctx.lineTo(9, -7);
          ctx.stroke();
        } else {
          // Flying debris splinter
          ctx.fillStyle = '#9aa8b8';
          ctx.fillRect(-9, -3, 18, 6);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    _drawHazard(ctx, hz, time) {
      const groundY = ns.Config.WORLD.groundY;
      const pulse = 0.55 + Math.sin(time * 5.2 + hz.x) * 0.35;

      // Ground warning zone beneath damaged tree / storm pocket
      const glow = ctx.createRadialGradient(hz.x, groundY - 4, 6, hz.x, groundY - 4, hz.radius);
      glow.addColorStop(0, `rgba(228, 92, 92, ${(0.38 * pulse).toFixed(2)})`);
      glow.addColorStop(0.7, `rgba(228, 92, 92, ${(0.12 * pulse).toFixed(2)})`);
      glow.addColorStop(1, 'rgba(228, 92, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(hz.x, groundY, hz.radius, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tilted damaged tree trunk silhouette
      ctx.save();
      ctx.strokeStyle = '#3b2c25';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hz.x - 6, groundY + 2);
      ctx.lineTo(hz.x + 14, groundY - 58);
      ctx.stroke();

      // Warning marker triangle
      ctx.fillStyle = `rgba(255, 130, 110, ${(0.75 * pulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(hz.x, groundY - 76);
      ctx.lineTo(hz.x - 8, groundY - 62);
      ctx.lineTo(hz.x + 8, groundY - 62);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawSwitchAndGate(ctx, sw, time) {
      const groundY = ns.Config.WORLD.groundY;
      const pulse = 0.7 + Math.sin(time * 4.5) * 0.3;
      const activeColor = sw.activated ? '#6ad99b' : '#ffba49';

      // Environmental lever switch pedestal
      ctx.save();
      ctx.fillStyle = '#253240';
      ctx.fillRect(sw.x - 10, groundY - 26, 20, 28);
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sw.x, groundY - 22);
      ctx.lineTo(sw.x + (sw.activated ? 12 : -12), groundY - 40);
      ctx.stroke();

      // Switch beacon orb
      ctx.fillStyle = activeColor;
      ctx.shadowBlur = 12 * pulse;
      ctx.shadowColor = activeColor;
      ctx.beginPath();
      ctx.arc(sw.x + (sw.activated ? 12 : -12), groundY - 40, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Locked wooden/steel barricade gate
      if (!sw.activated) {
        ctx.save();
        ctx.fillStyle = '#2d3748';
        ctx.fillRect(sw.gateX - 10, groundY - 92, 20, 94);
        ctx.strokeStyle = '#ffba49';
        ctx.lineWidth = 2;
        ctx.strokeRect(sw.gateX - 10, groundY - 92, 20, 94);
        // Hazard stripes
        ctx.strokeStyle = 'rgba(255, 186, 73, 0.6)';
        ctx.beginPath();
        ctx.moveTo(sw.gateX - 9, groundY - 70);
        ctx.lineTo(sw.gateX + 9, groundY - 56);
        ctx.moveTo(sw.gateX - 9, groundY - 44);
        ctx.lineTo(sw.gateX + 9, groundY - 30);
        ctx.stroke();
        ctx.restore();
      } else {
        // Raised open gate indicator
        ctx.fillStyle = 'rgba(106, 217, 155, 0.25)';
        ctx.fillRect(sw.gateX - 4, groundY - 92, 8, 92);
      }
    }

    _drawResource(ctx, res, time) {
      const groundY = ns.Config.WORLD.groundY;
      const bob = Math.sin(time * 3.8 + res.x * 0.05) * 2.5;
      const py = groundY - 8 + bob;

      // Subtle glowing halo
      const colors = {
        wood: 'rgba(200, 134, 75, 0.3)',
        stone: 'rgba(159, 176, 196, 0.3)',
        leaves: 'rgba(103, 194, 124, 0.3)',
      };
      const aura = ctx.createRadialGradient(res.x, py, 2, res.x, py, 26);
      aura.addColorStop(0, colors[res.type] || colors.wood);
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(res.x, py, 26, 0, Math.PI * 2);
      ctx.fill();

      if (res.type === 'wood') {
        ctx.fillStyle = '#9c6234';
        ctx.beginPath();
        ctx.roundRect(res.x - 12, py - 4, 24, 8, 3);
        ctx.fill();
        ctx.strokeStyle = '#4a2b14';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#d4a373';
        ctx.beginPath();
        ctx.arc(res.x - 10, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (res.type === 'stone') {
        ctx.fillStyle = '#7f92a6';
        ctx.beginPath();
        ctx.ellipse(res.x, py + 1, 10, 7, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#b4c5d6';
        ctx.beginPath();
        ctx.ellipse(res.x - 2, py - 1, 5, 3, -0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (res.type === 'leaves') {
        ctx.fillStyle = '#4ea664';
        ctx.beginPath();
        ctx.ellipse(res.x - 4, py, 7, 4.5, -0.5, 0, Math.PI * 2);
        ctx.ellipse(res.x + 4, py - 2, 7, 4.5, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7ee096';
        ctx.beginPath();
        ctx.ellipse(res.x, py + 2, 6, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawPopups(ctx, popups) {
      ctx.save();
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const p of popups) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillText(p.text, p.x + 1, p.y + 1);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.restore();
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
