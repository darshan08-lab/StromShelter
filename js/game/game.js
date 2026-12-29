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
      this.resources = [];
      this.switches = [];
      this.hazards = [];
      this.projectiles = [];
      this._projectileTimer = 2.2;
      this.popups = [];
      this.elapsedTime = 0;
      this.score = 0;
      this.gatherScore = 0;
      this.buildScore = 0;
      this.tutorialStep = 0;
      this.tutorialDismissed = false;

      // Constructible shelter components (each material combo provides a protection level)
      this.buildComponents = [
        {
          id: 'walls',
          name: 'Reinforced Walls',
          benefit: '+15% integrity & 22% rain protection.',
          cost: { wood: 2, stone: 1 },
          integrityBonus: 15,
          protectionBonus: 0.22,
          built: false,
        },
        {
          id: 'roof',
          name: 'Storm Roof',
          benefit: '+20% integrity & 18% overhead protection.',
          cost: { wood: 2, leaves: 2 },
          integrityBonus: 20,
          protectionBonus: 0.18,
          built: false,
        },
        {
          id: 'supports',
          name: 'Support Structures',
          benefit: '+25% integrity & 30% wind protection.',
          cost: { wood: 1, stone: 2 },
          integrityBonus: 25,
          protectionBonus: 0.30,
          built: false,
        },
      ];
      this.debugVisible = false;
      this._toastTimer = 0;
      this._hudSyncTimer = 0;

      // Six playable storm levels (2 Easy, 2 Medium, 2 Hard)
      this.levels = [
        {
          id: 0,
          name: 'Outer Ridge',
          difficulty: 'Easy',
          badgeClass: 'easy',
          description: 'Guided first level with extra time and generous materials to learn gathering, inventory, and building.',
          targetSeconds: 90,
          baseIntensity: 0.32,
          startingIntegrity: 100,
          crates: [360, 620, 860, 1520, 1790, 2060],
        },
        {
          id: 1,
          name: 'Timber Trail',
          difficulty: 'Easy',
          badgeClass: 'easy',
          description: 'Strict 5-item bag limit and a locked storm gate. Flip the switch to unlock bonus resources.',
          targetSeconds: 60,
          baseIntensity: 0.50,
          startingIntegrity: 92,
          bagLimit: 5,
          crates: [340, 680, 900, 1680, 1920, 2140],
        },
        {
          id: 2,
          name: 'Hollow Pines',
          difficulty: 'Medium',
          badgeClass: 'medium',
          description: 'Stronger winds and faster storm ramp. Construct at least 1 shelter component to survive.',
          targetSeconds: 50,
          baseIntensity: 0.62,
          windScale: 1.35,
          startingIntegrity: 85,
          bagLimit: 5,
          minBuilt: 1,
          crates: [320, 740, 1560, 1860, 2140],
        },
        {
          id: 3,
          name: 'Crag Watch',
          difficulty: 'Medium',
          badgeClass: 'medium',
          description: 'Charging winds, damaged tree hazards, locked eastern zone, and tight 4-item bag limit.',
          targetSeconds: 60,
          baseIntensity: 0.68,
          windScale: 1.5,
          startingIntegrity: 82,
          bagLimit: 4,
          minBuilt: 1,
          crates: [300, 710, 1580, 1900, 2160],
        },
        {
          id: 4,
          name: 'Iron Ravine',
          difficulty: 'Hard',
          badgeClass: 'hard',
          description: 'Relentless gale, tight 4-item limit, and 2 required shelter components to endure.',
          targetSeconds: 70,
          baseIntensity: 0.78,
          windScale: 1.65,
          startingIntegrity: 75,
          bagLimit: 4,
          minBuilt: 2,
          crates: [280, 760, 1620, 2100],
        },
        {
          id: 5,
          name: 'Eye of the Tempest',
          difficulty: 'Hard',
          badgeClass: 'hard',
          description: 'Final storm: extreme 1.85x winds, heavy rain, lightning hazards, and 2+ shelter builds required.',
          targetSeconds: 80,
          baseIntensity: 0.88,
          windScale: 1.85,
          startingIntegrity: 70,
          bagLimit: 4,
          minBuilt: 2,
          crates: [280, 790, 1620, 2120],
        },
      ];
      const progress = this._loadProgress();
      this.unlockedLevel = progress.unlockedLevel;
      this.completedLevels = new Set(progress.completedLevels);
      this.highScores = progress.highScores || {};
      this.levelStars = progress.levelStars || {};
      this.achievements = new Set(progress.achievements || []);
      this.selectedLevelIndex = 0;

      // User preferences (persisted in localStorage)
      this.settings = this._loadSettings();

      this.loop = new ns.GameLoop({
        update: (dt) => this.update(dt),
        render: () => this.render(),
        fixedDt: ns.Config.LOOP.fixedDt,
        maxFrameDt: ns.Config.LOOP.maxFrameDt,
      });

      this.weather.onLightning = (strength) => {
        if (this.settings.screenShake) {
          this.camera.shake(6 * strength, 0.36);
        }
        this.audio.playThunder(strength);
      };

      this.state.onChange((next) => this._syncOverlays(next));
    }

    _loadSettings() {
      const defaults = { audioEnabled: true, screenShake: true, rainDensity: 1 };
      try {
        const raw = window.localStorage.getItem('stromShelter.settings');
        if (!raw) return defaults;
        return { ...defaults, ...JSON.parse(raw) };
      } catch (_err) {
        return defaults;
      }
    }

    _saveSettings() {
      try {
        window.localStorage.setItem('stromShelter.settings', JSON.stringify(this.settings));
      } catch (_err) {
        // Ignore storage errors in restricted environments
      }
    }

    _applySettings() {
      this.audio.muted = !this.settings.audioEnabled;
      if (this.audio.masterGain && this.audio.ctx) {
        this.audio.masterGain.gain.setTargetAtTime(
          this.audio.muted ? 0 : 0.72,
          this.audio.ctx.currentTime,
          0.04
        );
      }
      if (this.ui.muteLabel) {
        this.ui.muteLabel.textContent = this.audio.muted ? 'SFX Off' : 'SFX On';
      }
      if (this.ui.settingAudio) this.ui.settingAudio.checked = this.settings.audioEnabled;
      if (this.ui.settingShake) this.ui.settingShake.checked = this.settings.screenShake;
      if (this.ui.settingRain) this.ui.settingRain.value = String(this.settings.rainDensity);
      this.weather.densityScale = this.settings.rainDensity;
    }

    _getCurrentLevel() {
      return this.levels[this.selectedLevelIndex] || this.levels[0];
    }

    _loadProgress() {
      const defaults = {
        unlockedLevel: 0,
        completedLevels: [],
        highScores: {},
        levelStars: {},
        achievements: [],
      };
      try {
        const raw = window.localStorage.getItem('stromShelter.progress');
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: Math.max(0, Math.min(this.levels.length - 1, Number(parsed.unlockedLevel) || 0)),
          completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
          highScores: parsed.highScores && typeof parsed.highScores === 'object' ? parsed.highScores : {},
          levelStars: parsed.levelStars && typeof parsed.levelStars === 'object' ? parsed.levelStars : {},
          achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
        };
      } catch (_err) {
        return defaults;
      }
    }

    _saveProgress() {
      try {
        window.localStorage.setItem(
          'stromShelter.progress',
          JSON.stringify({
            unlockedLevel: this.unlockedLevel,
            completedLevels: Array.from(this.completedLevels),
            highScores: this.highScores,
            levelStars: this.levelStars,
            achievements: Array.from(this.achievements),
          })
        );
      } catch (_err) {
        // Ignore storage errors
      }
    }

    _renderLevelGrid() {
      const grid = this.ui.levelGrid;
      if (!grid) return;
      grid.innerHTML = '';

      this.levels.forEach((lvl) => {
        const isUnlocked = lvl.id <= this.unlockedLevel;
        const isCompleted = this.completedLevels.has(lvl.id);
        const isSelected = lvl.id === this.selectedLevelIndex;

        const card = document.createElement('div');
        card.className = `level-card${isSelected && isUnlocked ? ' selected' : ''}${isUnlocked ? '' : ' locked'}`;
        card.setAttribute('role', 'listitem');
        card.setAttribute('data-level', String(lvl.id));

        const statusClass = isCompleted ? 'completed' : isUnlocked ? 'unlocked' : 'locked';
        const statusText = isCompleted ? 'Completed' : isUnlocked ? 'Unlocked' : 'Locked';
        const bestScore = this.highScores[lvl.id] || 0;
        const starsEarned = this.levelStars[lvl.id] || 0;
        const starText = '★'.repeat(starsEarned) + '☆'.repeat(3 - starsEarned);

        card.innerHTML = `
          <div class="level-card-head">
            <span class="level-title">${lvl.id + 1}. ${lvl.name}</span>
            <div class="level-badges">
              <span class="level-badge ${lvl.badgeClass}">${lvl.difficulty}</span>
              <span class="level-status ${statusClass}">${statusText}</span>
            </div>
          </div>
          <p class="level-desc">${lvl.description}</p>
          <div class="level-meta">
            <span>${starText}</span>
            <span>Best ${bestScore}</span>
            <span>Goal ${this._formatTime(lvl.targetSeconds)}</span>
          </div>
        `;

        if (isUnlocked) {
          card.style.cursor = 'pointer';
          card.addEventListener('click', () => {
            this.audio.unlock();
            this.audio.playClick();
            this.selectLevel(lvl.id);
          });
        }

        if (isCompleted) {
          const replayBtn = document.createElement('button');
          replayBtn.type = 'button';
          replayBtn.className = 'btn-replay';
          replayBtn.textContent = 'Replay Level';
          replayBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.selectLevel(lvl.id);
            this.closeModals();
            this.startGame();
          });
          card.appendChild(replayBtn);
        }

        grid.appendChild(card);
      });
    }

    selectLevel(index) {
      const clamped = Math.max(0, Math.min(this.levels.length - 1, Number(index) || 0));
      if (clamped > this.unlockedLevel) {
        this.showToast('Complete the previous level to unlock this zone.');
        return;
      }
      this.selectedLevelIndex = clamped;
      const lvl = this._getCurrentLevel();
      if (this.ui.menuLevelName) this.ui.menuLevelName.textContent = `${lvl.name} (${lvl.difficulty})`;
      this._renderLevelGrid();
    }

    openModal(modalEl) {
      this.audio.unlock();
      this.audio.playClick();
      this.closeModals();
      if (modalEl === this.ui.overlayLevels) {
        this._renderLevelGrid();
      }
      if (modalEl) modalEl.classList.remove('hidden');
      if (this.ui.overlayMenu) this.ui.overlayMenu.classList.add('hidden');
    }

    closeModals() {
      [
        this.ui.overlayLevels,
        this.ui.overlayHowTo,
        this.ui.overlaySettings,
        this.ui.overlayExit,
        this.ui.overlayVictory,
      ].forEach((el) => {
        if (el) el.classList.add('hidden');
      });
      if (this.state.is(ns.Config.STATES.MENU) && this.ui.overlayMenu) {
        this.ui.overlayMenu.classList.remove('hidden');
      }
    }

    exitGame() {
      this.audio.unlock();
      this.audio.playClick();
      this.closeModals();
      if (this.ui.overlayMenu) this.ui.overlayMenu.classList.add('hidden');
      if (this.ui.overlayExit) this.ui.overlayExit.classList.remove('hidden');
      try {
        window.close();
      } catch (_err) {
        // Browsers block closing tabs not opened via script; exit overlay handles it cleanly
      }
    }

    async init() {
      this.input.attach();
      this._bindUIEvents();
      this._applySettings();
      this.selectLevel(this.selectedLevelIndex);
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
      const positions = this._getCurrentLevel().crates;
      this.crates = positions.map((x, idx) => ({
        id: idx,
        x,
        collected: false,
      }));
      this._spawnResources();
    }

    _spawnResources() {
      const layout = [
        { type: 'wood', x: 260 },
        { type: 'leaves', x: 520 },
        { type: 'stone', x: 670 },
        { type: 'wood', x: 930 },
        { type: 'leaves', x: 1460 },
        { type: 'stone', x: 1640 },
        { type: 'wood', x: 1890 },
        { type: 'leaves', x: 2020 },
        { type: 'stone', x: 2260 },
      ];
      this.resources = layout.map((item, idx) => ({
        id: idx,
        type: item.type,
        x: item.x,
        collected: false,
      }));
    }

    _spawnPopup(x, y, text, color) {
      this.popups.push({
        x,
        y,
        text,
        color,
        life: 1.05,
        maxLife: 1.05,
      });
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
      this.settings.audioEnabled = !muted;
      this._saveSettings();
      if (this.ui.settingAudio) this.ui.settingAudio.checked = !muted;
      const label = muted ? 'SFX Off' : 'SFX On';
      if (this.ui.muteLabel) this.ui.muteLabel.textContent = label;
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
      const lvl = this._getCurrentLevel();
      this.elapsedTime = 0;
      this.score = 0;
      this.gatherScore = 0;
      this.buildScore = 0;
      this.tutorialStep = 0;
      this.tutorialDismissed = false;
      this.popups = [];
      this.projectiles = [];
      this._projectileTimer = 2.0;
      this.particles.clear();
      this.buildComponents.forEach((c) => {
        c.built = false;
      });
      this.weather.reset();
      this.weather.intensity = lvl.baseIntensity;
      this.shelter.reset();
      this.shelter.integrity = lvl.startingIntegrity;
      this.player.reset();
      this.player.inventoryCapacity = lvl.bagLimit || 8;
      this.switches = lvl.id >= 1
        ? [{ id: 0, x: 1410, gateX: 1510, activated: false, label: 'Flip Gate Switch' }]
        : [];
      this.hazards = lvl.id >= 5
        ? [
            { x: 460, radius: 56, dps: 16 },
            { x: 860, radius: 50, dps: 18 },
            { x: 1760, radius: 60, dps: 20 },
          ]
        : lvl.id >= 3
          ? [
              { x: 560, radius: 52, dps: 12 },
              { x: 1720, radius: 56, dps: 14 },
            ]
          : [];
      this._spawnCrates();
      this.camera.focusImmediate(this.player.x, this.renderer.viewportWidth);
    }

    _getTotalMaterial(type) {
      if (type === 'supplies') return (this.player.supplies || 0) + (this.player.storage.supplies || 0);
      return (this.player.inventory[type] || 0) + (this.player.storage[type] || 0);
    }

    _consumeMaterial(type, amount) {
      let remaining = amount;
      if (type === 'supplies') {
        const fromBag = Math.min(this.player.supplies, remaining);
        this.player.supplies -= fromBag;
        remaining -= fromBag;
        if (remaining > 0) this.player.storage.supplies = Math.max(0, this.player.storage.supplies - remaining);
      } else {
        const fromBag = Math.min(this.player.inventory[type] || 0, remaining);
        this.player.inventory[type] = (this.player.inventory[type] || 0) - fromBag;
        remaining -= fromBag;
        if (remaining > 0) this.player.storage[type] = Math.max(0, (this.player.storage[type] || 0) - remaining);
      }
    }

    _canAfford(cost) {
      return Object.entries(cost).every(([type, qty]) => this._getTotalMaterial(type) >= qty);
    }

    constructComponent(id) {
      const comp = this.buildComponents.find((c) => c.id === id);
      if (!comp || comp.built) return;
      if (!this._canAfford(comp.cost)) {
        this.showToast('Insufficient materials to construct this component.');
        return;
      }

      Object.entries(comp.cost).forEach(([type, qty]) => this._consumeMaterial(type, qty));
      comp.built = true;
      this.buildScore += 150;
      this.shelter.repair(comp.integrityBonus);
      this.shelter.triggerBuildPulse();
      this.audio.playDoor(true);
      this.particles.emitBurst(this.shelter.x, ns.Config.WORLD.groundY - 75, 22, '#6ad99b');
      this._spawnPopup(this.shelter.x, ns.Config.WORLD.groundY - 110, `${comp.name} Built!`, '#6ad99b');
      this.showToast(`Constructed ${comp.name} (+${comp.integrityBonus}% integrity)`);
      this._renderBuildPanel();
      this._renderInventoryPanel();
      this._syncHUD();
      this._advanceTutorial(3);
    }

    toggleBuild() {
      if (!this.ui.overlayBuild) return;
      const isOpen = !this.ui.overlayBuild.classList.contains('hidden');
      if (isOpen) {
        this.audio.playClick();
        this.ui.overlayBuild.classList.add('hidden');
      } else if (this.state.is(ns.Config.STATES.PLAYING) || this.state.is(ns.Config.STATES.PAUSED)) {
        this.audio.unlock();
        this.audio.playClick();
        if (this.ui.overlayInventory) this.ui.overlayInventory.classList.add('hidden');
        this._renderBuildPanel();
        this.ui.overlayBuild.classList.remove('hidden');
      }
    }

    _renderBuildPanel() {
      const grid = this.ui.buildGrid;
      if (!grid) return;

      const builtCount = this.buildComponents.filter((c) => c.built).length;
      const total = this.buildComponents.length;
      const pct = Math.round((builtCount / total) * 100);

      if (this.ui.buildProgressText) {
        this.ui.buildProgressText.textContent = `${builtCount} / ${total} Components (${pct}%)`;
      }
      if (this.ui.buildProgressBar) {
        this.ui.buildProgressBar.style.width = `${pct}%`;
      }

      const labels = { wood: 'Wood', stone: 'Stone', leaves: 'Leaves', supplies: 'Supplies' };
      grid.innerHTML = '';

      this.buildComponents.forEach((comp) => {
        const affordable = this._canAfford(comp.cost);
        const card = document.createElement('div');
        card.className = `build-card${comp.built ? ' built' : ''}`;
        card.setAttribute('role', 'listitem');

        const costHtml = Object.entries(comp.cost)
          .map(([type, qty]) => {
            const have = this._getTotalMaterial(type);
            const missing = !comp.built && have < qty;
            return `<span class="cost-pill${missing ? ' missing' : ''}">${qty} ${labels[type] || type} (${have})</span>`;
          })
          .join('');

        card.innerHTML = `
          <div>
            <div class="build-title">${comp.name}</div>
            <p class="build-benefit">${comp.benefit}</p>
          </div>
          <div class="build-cost">${costHtml}</div>
        `;

        const btn = document.createElement('button');
        btn.type = 'button';
        if (comp.built) {
          btn.className = 'btn btn-secondary btn-build-action';
          btn.textContent = 'Built ✓';
          btn.disabled = true;
        } else {
          btn.className = 'btn btn-primary btn-build-action';
          btn.textContent = affordable ? 'Construct' : 'Insufficient Materials';
          btn.disabled = !affordable;
          btn.addEventListener('click', () => this.constructComponent(comp.id));
        }

        card.appendChild(btn);
        grid.appendChild(card);
      });
    }

    toggleInventory() {
      if (!this.ui.overlayInventory) return;
      const isOpen = !this.ui.overlayInventory.classList.contains('hidden');
      if (isOpen) {
        this.audio.playClick();
        this.ui.overlayInventory.classList.add('hidden');
      } else if (this.state.is(ns.Config.STATES.PLAYING) || this.state.is(ns.Config.STATES.PAUSED)) {
        this.audio.unlock();
        this.audio.playClick();
        this._renderInventoryPanel();
        this.ui.overlayInventory.classList.remove('hidden');
        this._advanceTutorial(2);
      }
    }

    _renderInventoryPanel() {
      const grid = this.ui.inventoryGrid;
      if (!grid) return;

      const used = this.player.getBackpackCount();
      const max = this.player.inventoryCapacity;
      const pct = Math.min(100, Math.round((used / max) * 100));

      if (this.ui.invCapacityText) {
        this.ui.invCapacityText.textContent = `${used} / ${max}${used >= max ? ' (FULL)' : ''}`;
      }
      if (this.ui.invCapacityBar) {
        this.ui.invCapacityBar.style.width = `${pct}%`;
        this.ui.invCapacityBar.style.background =
          pct >= 100
            ? 'linear-gradient(90deg, #d9534f, #f08078)'
            : pct >= 75
              ? 'linear-gradient(90deg, #d97a26, #ffc45c)'
              : 'linear-gradient(90deg, #4b8ec2, #8fd0f2)';
      }

      const defs = [
        { key: 'wood', name: 'Wood', icon: '🪵', bag: this.player.inventory.wood || 0, reserve: this.player.storage.wood || 0 },
        { key: 'stone', name: 'Stone', icon: '🪨', bag: this.player.inventory.stone || 0, reserve: this.player.storage.stone || 0 },
        { key: 'leaves', name: 'Leaves', icon: '🍃', bag: this.player.inventory.leaves || 0, reserve: this.player.storage.leaves || 0 },
        { key: 'supplies', name: 'Supplies', icon: '📦', bag: this.player.supplies || 0, reserve: this.player.storage.supplies || 0 },
      ];

      grid.innerHTML = '';
      defs.forEach((item) => {
        const slot = document.createElement('div');
        slot.className = `inv-slot${item.reserve > 0 ? ' has-overflow' : ''}`;
        slot.setAttribute('role', 'listitem');
        slot.innerHTML = `
          <div class="inv-icon" aria-hidden="true">${item.icon}</div>
          <div class="inv-details">
            <span class="inv-name">${item.name}</span>
            <div class="inv-counts">
              <span>Bag: ${item.bag}</span>
              <span class="${item.reserve > 0 ? 'inv-overflow-badge' : ''}">Reserve: ${item.reserve}</span>
            </div>
          </div>
        `;
        grid.appendChild(slot);
      });
    }

    _advanceTutorial(completedStep) {
      if (this.tutorialDismissed || this._getCurrentLevel().id !== 0) return;
      if (this.tutorialStep === completedStep) {
        this.tutorialStep += 1;
        this._syncTutorial();
      }
    }

    _syncTutorial() {
      const banner = this.ui.tutorialBanner;
      if (!banner) return;
      const show =
        !this.tutorialDismissed &&
        this._getCurrentLevel().id === 0 &&
        this.state.is(ns.Config.STATES.PLAYING);
      banner.classList.toggle('hidden', !show);
      if (!show) return;

      const steps = [
        { label: 'Step 1/4', text: 'Use A / D or Arrow keys to move through the forest clearing.' },
        { label: 'Step 2/4', text: 'Walk near a glowing Wood, Stone, or Leaf pickup and press E to gather it.' },
        { label: 'Step 3/4', text: 'Press I (or click Inv) to manage your Backpack and Shelter Reserve.' },
        { label: 'Step 4/4', text: 'Press B (or click Build) to construct Walls, Roof, or Supports.' },
        { label: 'Ready!', text: 'Great job! Stay warm and survive until the storm countdown reaches 00:00.' },
      ];
      const current = steps[Math.min(this.tutorialStep, steps.length - 1)];
      if (this.ui.tutorialStepLabel) this.ui.tutorialStepLabel.textContent = current.label;
      if (this.ui.tutorialText) this.ui.tutorialText.textContent = current.text;
    }

    _bindUIEvents() {
      const on = (el, ev, fn) => {
        if (el) el.addEventListener(ev, fn);
      };

      on(this.ui.btnPlay, 'click', () => this.startGame());
      on(this.ui.btnTutorialDismiss, 'click', () => {
        this.tutorialDismissed = true;
        this._syncTutorial();
      });
      on(this.ui.btnBuild, 'click', () => this.toggleBuild());
      on(this.ui.btnBuildClose, 'click', () => this.toggleBuild());
      on(this.ui.btnInventory, 'click', () => this.toggleInventory());
      on(this.ui.btnInvClose, 'click', () => this.toggleInventory());
      on(this.ui.btnInvDeposit, 'click', () => {
        this.audio.playClick();
        const moved = this.player.getBackpackCount();
        this.player.depositAllToStorage();
        this._renderInventoryPanel();
        this._syncHUD();
        this.showToast(moved > 0 ? `Deposited ${moved} items into Shelter Reserve.` : 'Backpack is already empty.');
      });
      on(this.ui.btnLevels, 'click', () => this.openModal(this.ui.overlayLevels));
      on(this.ui.btnHowTo, 'click', () => this.openModal(this.ui.overlayHowTo));
      on(this.ui.btnSettings, 'click', () => this.openModal(this.ui.overlaySettings));
      on(this.ui.btnExit, 'click', () => this.exitGame());

      on(this.ui.btnLevelsBack, 'click', () => {
        this.audio.playClick();
        this.closeModals();
      });
      on(this.ui.btnLevelsPlay, 'click', () => {
        this.closeModals();
        this.startGame();
      });

      on(this.ui.btnVictoryNext, 'click', () => {
        const nextIndex = Math.min(this.levels.length - 1, this.selectedLevelIndex + 1);
        this.selectLevel(nextIndex);
        this.closeModals();
        this.startGame();
      });
      on(this.ui.btnVictoryReplay, 'click', () => {
        this.closeModals();
        this.restartGame();
      });
      on(this.ui.btnVictoryLevels, 'click', () => {
        this.state.setState(ns.Config.STATES.MENU);
        this.openModal(this.ui.overlayLevels);
      });

      on(this.ui.btnHowToBack, 'click', () => {
        this.audio.playClick();
        this.closeModals();
      });

      on(this.ui.settingAudio, 'change', () => {
        this.audio.unlock();
        this.settings.audioEnabled = this.ui.settingAudio.checked;
        this._applySettings();
        this._saveSettings();
      });
      on(this.ui.settingShake, 'change', () => {
        this.settings.screenShake = this.ui.settingShake.checked;
        this._saveSettings();
      });
      on(this.ui.settingRain, 'change', () => {
        this.settings.rainDensity = parseFloat(this.ui.settingRain.value) || 1;
        this._applySettings();
        this._saveSettings();
      });
      on(this.ui.btnSettingsReset, 'click', () => {
        this.audio.playClick();
        this.settings = { audioEnabled: true, screenShake: true, rainDensity: 1 };
        this._applySettings();
        this._saveSettings();
        this.showToast('Settings reset to defaults');
      });
      on(this.ui.btnSettingsBack, 'click', () => {
        this.audio.playClick();
        this.closeModals();
      });

      on(this.ui.btnExitReturn, 'click', () => {
        this.audio.playClick();
        this.closeModals();
      });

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

      for (const sw of this.switches) {
        if (!sw.activated && Math.abs(this.player.x - sw.x) < 58) {
          return { type: 'switch', target: sw, label: sw.label || 'Activate Switch' };
        }
      }

      // Pick the closest crate or resource pickup so nearby items never shadow each other
      let nearest = null;
      let nearestDist = Infinity;

      for (const crate of this.crates) {
        if (!crate.collected) {
          const d = Math.abs(this.player.x - crate.x);
          if (d < 58 && d < nearestDist) {
            nearestDist = d;
            nearest = { type: 'crate', target: crate, label: 'Collect Supplies' };
          }
        }
      }

      for (const res of this.resources) {
        if (!res.collected) {
          const d = Math.abs(this.player.x - res.x);
          if (d < 54 && d < nearestDist) {
            nearestDist = d;
            const names = { wood: 'Wood', stone: 'Stone', leaves: 'Leaves' };
            nearest = { type: 'resource', target: res, label: `Gather ${names[res.type] || 'Material'}` };
          }
        }
      }

      if (nearest) return nearest;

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

      if (interactable.type === 'switch') {
        const sw = interactable.target;
        sw.activated = true;
        this.audio.playDoor(true);
        this.particles.emitBurst(sw.gateX, ns.Config.WORLD.groundY - 48, 22, '#6ad99b');
        this._spawnPopup(sw.x, ns.Config.WORLD.groundY - 56, 'Gate Unlocked!', '#6ad99b');
        this.showToast('Gate unlocked! Eastern resource zone accessible.');
        return;
      }

      if (interactable.type === 'crate') {
        interactable.target.collected = true;
        this.gatherScore += 50;
        const { storedInOverflow } = this.player.addItem('supplies', 1);
        this.audio.playPickup();
        this.particles.emitBurst(interactable.target.x, ns.Config.WORLD.groundY - 20, 16, '#ffd275');
        this._spawnPopup(
          interactable.target.x,
          ns.Config.WORLD.groundY - 42,
          storedInOverflow ? '+1 Supplies (Reserve)' : '+1 Supplies',
          '#ffd275'
        );
        this.showToast(
          storedInOverflow
            ? 'Backpack full — stored +1 Supplies in Shelter Reserve.'
            : `Supply crate collected (${this.player.supplies})`
        );
        this._renderInventoryPanel();
        this._advanceTutorial(1);
        return;
      }

      if (interactable.type === 'resource') {
        const res = interactable.target;
        res.collected = true;
        this.gatherScore += 25;
        const { storedInOverflow } = this.player.addItem(res.type, 1);
        this.audio.playPickup();
        const meta = {
          wood: { label: 'Wood', color: '#d4955a' },
          stone: { label: 'Stone', color: '#b4c5d6' },
          leaves: { label: 'Leaves', color: '#7ee096' },
        }[res.type] || { label: 'Material', color: '#ffd275' };
        this.particles.emitBurst(res.x, ns.Config.WORLD.groundY - 14, 12, meta.color);
        this._spawnPopup(
          res.x,
          ns.Config.WORLD.groundY - 36,
          storedInOverflow ? `+1 ${meta.label} (Reserve)` : `+1 ${meta.label}`,
          meta.color
        );
        this.showToast(
          storedInOverflow
            ? `Backpack full — stored +1 ${meta.label} in Shelter Reserve.`
            : `Collected ${meta.label} (${this.player.inventory[res.type]})`
        );
        this._renderInventoryPanel();
        this._advanceTutorial(1);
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
      if (this.input.wasPressed('build')) this.toggleBuild();
      if (this.input.wasPressed('inventory')) this.toggleInventory();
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
        this._syncTutorial();
        if (Math.abs(this.player.vx) > 25) {
          this._advanceTutorial(0);
        }

        if (this.input.wasPressed('lantern') && !this.player.insideShelter) {
          const on = this.player.toggleLantern();
          this.audio.playClick();
          this.showToast(on ? 'Lantern lit' : 'Lantern dimmed', 1.4);
        }

        const interactable = this._getNearbyInteractable();
        if (this.input.wasPressed('interact') && interactable) {
          this._handleInteraction(interactable);
        }

        const obstacles = this.renderer.getSolidObstacles();
        for (const sw of this.switches) {
          if (!sw.activated) {
            obstacles.push({ type: 'gate', x: sw.gateX, halfWidth: 14 });
          }
        }
        this.player.update(
          dt,
          this.input,
          this.shelter,
          this.weather.intensity,
          this.audio,
          obstacles
        );

        // Environmental hazard damage (damaged trees / storm pockets on Level 4+)
        if (!this.player.insideShelter) {
          for (const hz of this.hazards) {
            if (Math.abs(this.player.x - hz.x) < hz.radius) {
              this.player.warmth = Math.max(0, this.player.warmth - hz.dps * dt);
            }
          }
        }

        // Dynamic falling branches (Level 3+) & flying wind debris (Level 4+)
        const lvlId = this._getCurrentLevel().id;
        if (lvlId >= 2) {
          this._projectileTimer -= dt;
          if (this._projectileTimer <= 0) {
            const interval = Math.max(1.1, 3.2 - lvlId * 0.35);
            this._projectileTimer = interval + Math.random() * 1.2;
            const isDebris = lvlId >= 3 && Math.random() < 0.5;
            if (isDebris) {
              const dir = this.weather.wind < 0 ? -1 : 1;
              this.projectiles.push({
                type: 'debris',
                x: dir < 0 ? this.camera.x + this.renderer.viewportWidth + 30 : this.camera.x - 30,
                y: ns.Config.WORLD.groundY - (26 + Math.random() * 44),
                vx: dir * (210 + lvlId * 28),
                vy: (Math.random() - 0.5) * 20,
                angle: 0,
                spin: dir * 6,
                damage: 8 + lvlId,
              });
            } else {
              this.projectiles.push({
                type: 'branch',
                x: this.player.x + (Math.random() - 0.5) * 340,
                y: ns.Config.WORLD.groundY - 260,
                vx: this.weather.wind * 0.25,
                vy: 150 + lvlId * 22,
                angle: Math.random() * Math.PI,
                spin: (Math.random() - 0.5) * 5,
                damage: 10 + lvlId,
              });
            }
          }
        }

        for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
          const p = this.projectiles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;

          // Collision with player outside shelter
          if (
            !this.player.insideShelter &&
            Math.abs(p.x - this.player.x) < 26 &&
            p.y > this.player.y - this.player.height &&
            p.y < this.player.y
          ) {
            this.player.warmth = Math.max(0, this.player.warmth - p.damage);
            if (this.settings.screenShake) this.camera.shake(6, 0.22);
            this.particles.emitBurst(p.x, p.y, 10, '#ff857a');
            this._spawnPopup(p.x, p.y - 12, `-${p.damage} ${p.type === 'branch' ? 'Branch' : 'Debris'}`, '#ff857a');
            this.projectiles.splice(i, 1);
            continue;
          }

          if (p.y > ns.Config.WORLD.groundY + 12 || p.x < -80 || p.x > ns.Config.WORLD.width + 80) {
            this.projectiles.splice(i, 1);
          }
        }
        const protection = this.buildComponents
          .filter((c) => c.built)
          .reduce((sum, c) => sum + (c.protectionBonus || 0), 0);
        const windScale = this._getCurrentLevel().windScale || 1;
        this.shelter.update(dt, this.weather.intensity, this.particles, this.weather.wind * windScale, true, protection);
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

        // Check level completion (unlock next level & show victory screen)
        const currentLvl = this._getCurrentLevel();
        const builtCount = this.buildComponents.filter((c) => c.built).length;
        const requiredBuilt = currentLvl.minBuilt || 0;
        if (this.elapsedTime >= currentLvl.targetSeconds) {
          if (builtCount < requiredBuilt) {
            if (this.ui.gameOverSummary) {
              this.ui.gameOverSummary.textContent =
                `Your shelter wasn't durable enough (${builtCount}/${requiredBuilt} components built). Reinforce it before the storm hits!`;
            }
            this.state.setState(S.GAMEOVER);
            return;
          }
          this.completedLevels.add(currentLvl.id);
          const stars =
            this.shelter.integrity >= 80 && builtCount >= 2
              ? 3
              : this.shelter.integrity >= 60 || builtCount >= 1
                ? 2
                : 1;
          this.levelStars[currentLvl.id] = Math.max(this.levelStars[currentLvl.id] || 0, stars);
          this.highScores[currentLvl.id] = Math.max(this.highScores[currentLvl.id] || 0, this.score);
          if (currentLvl.id === 0) this.achievements.add('first_shelter');
          if (builtCount === this.buildComponents.length) this.achievements.add('master_builder');
          if (this.completedLevels.size >= this.levels.length) this.achievements.add('storm_survivor');

          const hasNext = currentLvl.id + 1 < this.levels.length;
          if (hasNext && this.unlockedLevel < currentLvl.id + 1) {
            this.unlockedLevel = currentLvl.id + 1;
          }
          this._saveProgress();
          this._renderLevelGrid();

          if (this.ui.victoryTitle) {
            this.ui.victoryTitle.textContent = `${currentLvl.name} Complete!`;
          }
          if (this.ui.victorySummary) {
            const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
            this.ui.victorySummary.textContent = hasNext
              ? `${starStr} • Score ${this.score} • Best ${this.highScores[currentLvl.id]}. Level ${currentLvl.id + 2} (${this.levels[currentLvl.id + 1].name}) is now unlocked!`
              : `${starStr} • Final Score ${this.score}. You conquered all 6 levels of Strom Shelter!`;
          }
          if (this.ui.btnVictoryNext) {
            this.ui.btnVictoryNext.classList.toggle('hidden', !hasNext);
          }
          this.audio.playPickup();
          this.state.setState(S.PAUSED);
          if (this.ui.overlayPause) this.ui.overlayPause.classList.add('hidden');
          if (this.ui.overlayVictory) this.ui.overlayVictory.classList.remove('hidden');
          return;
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
        const countdownProgress = isPlaying
          ? Math.min(1, this.elapsedTime / Math.max(1, this._getCurrentLevel().targetSeconds))
          : null;
        this.weather.update(
          dt,
          this.elapsedTime,
          this.renderer.viewportWidth,
          this.renderer.viewportHeight,
          this.particles,
          this.camera.x,
          isPlaying,
          countdownProgress
        );
        this.particles.update(dt);
        for (let i = this.popups.length - 1; i >= 0; i -= 1) {
          const p = this.popups[i];
          p.life -= dt;
          p.y -= 34 * dt;
          if (p.life <= 0) this.popups.splice(i, 1);
        }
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
        resources: this.resources,
        switches: this.switches,
        hazards: this.hazards,
        projectiles: this.projectiles,
        popups: this.popups,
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

      if (this.ui.barIntegrity) {
        this.ui.barIntegrity.style.width = `${integrity}%`;
        this.ui.barIntegrity.style.background =
          integrity < 30
            ? 'linear-gradient(90deg, #b83232, #f07171)'
            : integrity < 60
              ? 'linear-gradient(90deg, #d97a26, #ffc45c)'
              : 'linear-gradient(90deg, #3ea36d, #6ad99b)';
      }
      if (this.ui.valIntegrity) this.ui.valIntegrity.textContent = `${integrity}%`;

      if (this.ui.barWarmth) this.ui.barWarmth.style.width = `${warmth}%`;
      if (this.ui.valWarmth) this.ui.valWarmth.textContent = `${warmth}%`;

      if (this.ui.barStamina) this.ui.barStamina.style.width = `${stamina}%`;
      if (this.ui.valStamina) this.ui.valStamina.textContent = `${stamina}%`;

      if (this.ui.valWood) this.ui.valWood.textContent = String((this.player.inventory.wood || 0) + (this.player.storage.wood || 0));
      if (this.ui.valStone) this.ui.valStone.textContent = String((this.player.inventory.stone || 0) + (this.player.storage.stone || 0));
      if (this.ui.valLeaves) this.ui.valLeaves.textContent = String((this.player.inventory.leaves || 0) + (this.player.storage.leaves || 0));
      if (this.ui.valSupplies) this.ui.valSupplies.textContent = String((this.player.supplies || 0) + (this.player.storage.supplies || 0));
      if (this.ui.buildBtnLabel) {
        const built = this.buildComponents.filter((c) => c.built).length;
        this.ui.buildBtnLabel.textContent = `Build ${built}/${this.buildComponents.length}`;
      }
      if (this.ui.invBtnLabel) {
        const used = this.player.getBackpackCount();
        const max = this.player.inventoryCapacity;
        this.ui.invBtnLabel.textContent = `Inv ${used}/${max}`;
      }
      if (this.ui.stormLabel) this.ui.stormLabel.textContent = this.weather.getSeverityLabel();
      if (this.ui.stormDot) {
        this.ui.stormDot.classList.toggle('severe', this.weather.intensity >= 0.72);
      }
      if (this.ui.hudLevel) {
        const lvl = this._getCurrentLevel();
        this.ui.hudLevel.textContent = `Lv ${lvl.id + 1}`;
      }
      if (this.ui.hudScore) {
        const survivalPts = Math.floor(this.elapsedTime * 10);
        this.score = this.gatherScore + this.buildScore + survivalPts;
        this.ui.hudScore.textContent = `Score ${this.score}`;
      }
      if (this.ui.hudTime) {
        const lvl = this._getCurrentLevel();
        const remaining = Math.max(0, lvl.targetSeconds - this.elapsedTime);
        this.ui.hudTime.textContent = `Storm in ${this._formatTime(remaining)}`;
        this.ui.hudTime.style.color = remaining <= 10 ? '#ff9c9c' : '';
      }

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
