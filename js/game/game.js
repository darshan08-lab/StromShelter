(function (ns) {
  'use strict';

  /**
   * Top-level game coordinator connecting the StateMachine, GameLoop, Renderer,
   * Input, Audio, Entities, Weather, Particles, Camera, and DOM HUD.
   */
  class Game {
    constructor(canvas, ui) {
      this.canvas = canvas;
      this.ui = ui;

      const S = ns.Config.STATES;
      this.state = new ns.StateMachine(S.LOADING);
      this.assets = new ns.AssetLoader();
      this.sprites = new ns.SpriteRenderer(this.assets);
      this.renderer = new ns.Renderer(canvas, this.sprites);
      this.input = new ns.InputManager(canvas);
      this.audio = new ns.AudioManager();
      this.camera = new ns.Camera(ns.Config.WORLD.width);
      this.particles = new ns.ParticleSystem(240);
      this.weather = new ns.WeatherSystem(ns.Config.WEATHER);
      this.shelter = new ns.Shelter();
      this.player = new ns.Player();

      this.crates = [];
      this.elapsedTime = 0;
      this.debugVisible = false;
      this._toastTimer = 0;
      this._hudSyncTimer = 0;

      this.loop = new ns.GameLoop({
        update: (dt) => this.update(dt),
        render: () => this.render(),
        fixedDt: ns.Config.LOOP.fixedDt,
        maxFrameDt: ns.Config.LOOP.maxFrameDt,
      });

      this.weather.onLightning = (strength) => {
        this.camera.shake(6 * strength, 0.36);
        this.audio.playThunder(strength);
      };

      this.state.onChange((next) => this._syncOverlays(next));
    }

    async init() {
      this.input.attach();
      this._bindUIEvents();
      this._spawnCrates();
      this.camera.focusImmediate(this.shelter.x, this.renderer.viewportWidth);

      await this.assets.loadAll(ns.AssetLoader.DEFAULT_MANIFEST, (ratio, label) => {
        if (this.ui.loadingBar) {
          this.ui.loadingBar.style.width = `${Math.max(12, Math.round(ratio * 100))}%`;
        }
        if (this.ui.loadingStatus) {
          this.ui.loadingStatus.textContent = label;
        }
      });

      this.state.setState(ns.Config.STATES.MENU);
      this._syncHUD(true);
      this.loop.start();
    }

    _spawnCrates() {
      const positions = [360, 620, 860, 1520, 1790, 2060];
      this.crates = positions.map((x, idx) => ({
        id: idx,
        x,
        collected: false,
      }));
    }

    startGame() {
      this.audio.unlock();
      this.audio.playClick();
      this._resetRun();
      this.state.setState(ns.Config.STATES.PLAYING);
      this._syncHUD(true);
      this.showToast('Storm incoming — gather crates to reinforce the shelter.');
    }

    restartGame() {
      this.audio.unlock();
      this.audio.playClick();
      this._resetRun();
      this.state.setState(ns.Config.STATES.PLAYING);
      this._syncHUD(true);
    }

    togglePause() {
      const S = ns.Config.STATES;
      if (this.state.is(S.PLAYING)) {
        this.audio.playClick();
        this.state.setState(S.PAUSED);
      } else if (this.state.is(S.PAUSED)) {
        this.audio.playClick();
        this.state.setState(S.PLAYING);
      }
    }

    returnToMenu() {
      this.audio.playClick();
      this._resetRun();
      this.state.setState(ns.Config.STATES.MENU);
      this.camera.focusImmediate(this.shelter.x, this.renderer.viewportWidth);
    }

    toggleMute() {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      const label = muted ? 'SFX Off' : 'SFX On';
      if (this.ui.muteLabel) this.ui.muteLabel.textContent = label;
      if (this.ui.btnMenuAudio) {
        this.ui.btnMenuAudio.textContent = muted ? 'Audio: Off' : 'Audio: On';
      }
      this.showToast(muted ? 'Audio muted' : 'Audio enabled');
    }

    toggleDebug() {
      this.debugVisible = !this.debugVisible;
      if (this.ui.debugPanel) {
        this.ui.debugPanel.classList.toggle('hidden', !this.debugVisible);
      }
    }

    showToast(message, duration = 2.6) {
      if (!this.ui.toast) return;
      this.ui.toast.textContent = message;
      this.ui.toast.classList.remove('hidden');
      this._toastTimer = duration;
    }

    _resetRun() {
      this.elapsedTime = 0;
      this.particles.clear();
      this.weather.reset();
      this.shelter.reset();
      this.player.reset();
      this._spawnCrates();
      this.camera.focusImmediate(this.player.x, this.renderer.viewportWidth);
    }

    _bindUIEvents() {
      const on = (el, ev, fn) => {
        if (el) el.addEventListener(ev, fn);
      };

      on(this.ui.btnPlay, 'click', () => this.startGame());
      on(this.ui.btnMenuAudio, 'click', () => this.toggleMute());
      on(this.ui.btnMute, 'click', () => this.toggleMute());
      on(this.ui.btnDebug, 'click', () => this.toggleDebug());
      on(this.ui.btnPause, 'click', () => this.togglePause());
      on(this.ui.btnResume, 'click', () => this.togglePause());
      on(this.ui.btnRestart, 'click', () => this.restartGame());
      on(this.ui.btnQuit, 'click', () => this.returnToMenu());
      on(this.ui.btnRetry, 'click', () => this.restartGame());
      on(this.ui.btnGameOverMenu, 'click', () => this.returnToMenu());

      // Bind touch controls if present
      document.querySelectorAll('[data-touch]').forEach((btn) => {
        const action = btn.getAttribute('data-touch');
        this.input.bindTouchButton(btn, action);
      });

      // Pause cleanly if tab is hidden during gameplay
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.state.is(ns.Config.STATES.PLAYING)) {
          this.state.setState(ns.Config.STATES.PAUSED);
        }
      });
    }

    _syncOverlays(state) {
      const S = ns.Config.STATES;
      const toggle = (el, show) => {
        if (el) el.classList.toggle('hidden', !show);
      };

      toggle(this.ui.overlayLoading, state === S.LOADING);
      toggle(this.ui.overlayMenu, state === S.MENU);
      toggle(this.ui.overlayPause, state === S.PAUSED);
      toggle(this.ui.overlayGameOver, state === S.GAMEOVER);
      toggle(this.ui.hud, state === S.PLAYING || state === S.PAUSED);
      toggle(this.ui.controlsBar, state === S.PLAYING);
      if (state !== S.PLAYING) {
        toggle(this.ui.interactionPrompt, false);
      }
    }

    _getNearbyInteractable() {
      if (this.player.insideShelter) {
        return { type: 'exit', label: 'Step Outside' };
      }

      for (const crate of this.crates) {
        if (!crate.collected && Math.abs(this.player.x - crate.x) < 58) {
          return { type: 'crate', target: crate, label: 'Collect Supplies' };
        }
      }

      if (this.shelter.isPlayerAtDoor(this.player.x)) {
        if (this.player.supplies > 0 && this.shelter.integrity < this.shelter.maxIntegrity) {
          return { type: 'repair', label: 'Repair & Enter Shelter' };
        }
        return { type: 'enter', label: 'Enter Shelter' };
      }

      return null;
    }

    _handleInteraction(interactable) {
      if (!interactable) return;
      this.audio.unlock();

      if (interactable.type === 'crate') {
        interactable.target.collected = true;
        this.player.supplies += 1;
        this.audio.playPickup();
        this.particles.emitBurst(interactable.target.x, ns.Config.WORLD.groundY - 20, 16, '#ffd275');
        this.showToast(`Supply crate collected (${this.player.supplies})`);
        return;
      }

      if (interactable.type === 'repair') {
        const gained = this.shelter.repair(ns.Config.SHELTER.repairPerSupply);
        this.player.supplies -= 1;
        this.player.insideShelter = true;
        this.audio.playDoor(true);
        this.particles.emitBurst(this.shelter.doorX, ns.Config.WORLD.groundY - 58, 12, '#6ad99b');
        this.showToast(`Shelter reinforced (+${gained}% integrity)`);
        return;
      }

      if (interactable.type === 'enter') {
        this.player.insideShelter = true;
        this.audio.playDoor(true);
        this.showToast('Warming up inside the shelter…');
        return;
      }

      if (interactable.type === 'exit') {
        this.player.insideShelter = false;
        this.player.x = this.shelter.doorX - 18;
        this.audio.playDoor(false);
        this.showToast('Back out into the storm.');
      }
    }

    update(dt) {
      const S = ns.Config.STATES;

      // Global shortcuts
      if (this.input.wasPressed('mute')) this.toggleMute();
      if (this.input.wasPressed('debug')) this.toggleDebug();
      if (this.input.wasPressed('pause')) {
        if (this.state.is(S.PLAYING) || this.state.is(S.PAUSED)) {
          this.togglePause();
        }
      }

      // Toast decay
      if (this._toastTimer > 0) {
        this._toastTimer -= dt;
        if (this._toastTimer <= 0 && this.ui.toast) {
          this.ui.toast.classList.add('hidden');
        }
      }

      const isPlaying = this.state.is(S.PLAYING);
      const isMenu = this.state.is(S.MENU);

      if (isPlaying) {
        this.elapsedTime += dt;

        if (this.input.wasPressed('lantern') && !this.player.insideShelter) {
          const on = this.player.toggleLantern();
          this.audio.playClick();
          this.showToast(on ? 'Lantern lit' : 'Lantern dimmed', 1.4);
        }

        const interactable = this._getNearbyInteractable();
        if (this.input.wasPressed('interact') && interactable) {
          this._handleInteraction(interactable);
        }

        this.player.update(dt, this.input, this.shelter, this.weather.intensity, this.audio);
        this.shelter.update(dt, this.weather.intensity, this.particles, this.weather.wind, true);
        this.camera.update(
          dt,
          this.player.insideShelter ? this.shelter.x : this.player.x,
          this.renderer.viewportWidth
        );
        this.audio.setAmbience(this.weather.intensity, this.player.insideShelter);

        // Respawn distant crates if all collected so sandbox stays lively
        if (this.crates.every((c) => c.collected)) {
          this._spawnCrates();
          this.showToast('Fresh supplies washed into the clearing!');
        }

        // Check game over conditions
        if (this.player.warmth <= 0 || this.shelter.integrity <= 0) {
          if (this.ui.gameOverSummary) {
            const reason =
              this.shelter.integrity <= 0
                ? 'The shelter collapsed under the storm'
                : 'The freezing gale claimed your warmth';
            this.ui.gameOverSummary.textContent = `${reason} after ${this._formatTime(this.elapsedTime)}.`;
          }
          this.state.setState(S.GAMEOVER);
        }

        // Update interaction prompt
        if (this.ui.interactionPrompt && this.ui.interactionText) {
          if (interactable) {
            this.ui.interactionText.textContent = interactable.label;
            this.ui.interactionPrompt.classList.remove('hidden');
          } else {
            this.ui.interactionPrompt.classList.add('hidden');
          }
        }
      } else if (isMenu) {
        // Keep the title backdrop alive with drifting storm rain and glowing shelter
        this.elapsedTime += dt;
        this.shelter.update(dt, this.weather.intensity, this.particles, this.weather.wind, false);
        const menuFocusX = this.shelter.x - Math.min(180, this.renderer.viewportWidth * 0.14);
        this.camera.update(dt, menuFocusX, this.renderer.viewportWidth);
      }

      if (isPlaying || isMenu) {
        this.weather.update(
          dt,
          this.elapsedTime,
          this.renderer.viewportWidth,
          this.renderer.viewportHeight,
          this.particles,
          this.camera.x,
          isPlaying
        );
        this.particles.update(dt);
      }

      this._hudSyncTimer -= dt;
      if (this._hudSyncTimer <= 0) {
        this._hudSyncTimer = 0.08;
        this._syncHUD(false);
      }

      this.input.endFrame();
    }

    render() {
      this.renderer.renderFrame({
        camera: this.camera,
        weather: this.weather,
        shelter: this.shelter,
        player: this.player,
        crates: this.crates,
        particles: this.particles,
        elapsedTime: this.elapsedTime,
      });
    }

    _formatTime(seconds) {
      const total = Math.max(0, Math.floor(seconds));
      const m = String(Math.floor(total / 60)).padStart(2, '0');
      const s = String(total % 60).padStart(2, '0');
      return `${m}:${s}`;
    }

    _syncHUD() {
      const integrity = Math.round(this.shelter.integrity);
      const warmth = Math.round(this.player.warmth);
      const stamina = Math.round(this.player.stamina);

      if (this.ui.barIntegrity) this.ui.barIntegrity.style.width = `${integrity}%`;
      if (this.ui.valIntegrity) this.ui.valIntegrity.textContent = `${integrity}%`;

      if (this.ui.barWarmth) this.ui.barWarmth.style.width = `${warmth}%`;
      if (this.ui.valWarmth) this.ui.valWarmth.textContent = `${warmth}%`;

      if (this.ui.barStamina) this.ui.barStamina.style.width = `${stamina}%`;
      if (this.ui.valStamina) this.ui.valStamina.textContent = `${stamina}%`;

      if (this.ui.valSupplies) this.ui.valSupplies.textContent = String(this.player.supplies);
      if (this.ui.stormLabel) this.ui.stormLabel.textContent = this.weather.getSeverityLabel();
      if (this.ui.stormDot) {
        this.ui.stormDot.classList.toggle('severe', this.weather.intensity >= 0.72);
      }
      if (this.ui.hudTime) this.ui.hudTime.textContent = this._formatTime(this.elapsedTime);

      if (this.debugVisible && this.ui.debugOutput) {
        this.ui.debugOutput.textContent = [
          `State     : ${this.state.current}`,
          `FPS       : ${this.loop.fps} (${this.loop.frameTimeMs.toFixed(1)} ms)`,
          `Viewport  : ${this.renderer.viewportWidth}x${this.renderer.viewportHeight} @${this.renderer.dpr}x`,
          `Player X  : ${this.player.x.toFixed(1)} (${this.player.insideShelter ? 'inside' : 'outside'})`,
          `Storm     : ${(this.weather.intensity * 100).toFixed(0)}% | Wind ${this.weather.wind.toFixed(0)}`,
          `Particles : ${this.particles.items.length}`,
          `Sprites   : ${this.assets.loadedCount - this.assets.failed.size}/${this.assets.totalCount} loaded`,
        ].join('\n');
      }
    }
  }

  ns.Game = Game;
})(window.StromShelter = window.StromShelter || {});
