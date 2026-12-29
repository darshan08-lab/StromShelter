(function (ns) {
  'use strict';

  /**
   * Application entry point. Wires DOM references to the Game coordinator
   * and starts initialization once the document is ready.
   */
  function collectUI() {
    const byId = (id) => document.getElementById(id);
    return {
      hud: byId('hud'),
      barIntegrity: byId('bar-integrity'),
      valIntegrity: byId('val-integrity'),
      barWarmth: byId('bar-warmth'),
      valWarmth: byId('val-warmth'),
      barStamina: byId('bar-stamina'),
      valStamina: byId('val-stamina'),
      valWood: byId('val-wood'),
      valStone: byId('val-stone'),
      valLeaves: byId('val-leaves'),
      valSupplies: byId('val-supplies'),
      btnInventory: byId('btn-inventory'),
      invBtnLabel: byId('inv-btn-label'),
      btnBuild: byId('btn-build'),
      buildBtnLabel: byId('build-btn-label'),
      overlayBuild: byId('overlay-build'),
      buildProgressText: byId('build-progress-text'),
      buildProgressBar: byId('build-progress-bar'),
      buildGrid: byId('build-grid'),
      btnBuildClose: byId('btn-build-close'),
      overlayInventory: byId('overlay-inventory'),
      invCapacityText: byId('inv-capacity-text'),
      invCapacityBar: byId('inv-capacity-bar'),
      inventoryGrid: byId('inventory-grid'),
      btnInvDeposit: byId('btn-inv-deposit'),
      btnInvClose: byId('btn-inv-close'),
      hudLevel: byId('hud-level'),
      hudScore: byId('hud-score'),
      stormLabel: byId('storm-label'),
      stormDot: byId('storm-dot'),
      hudTime: byId('hud-time'),
      muteLabel: byId('mute-label'),
      btnMute: byId('btn-mute'),
      btnDebug: byId('btn-debug'),
      btnPause: byId('btn-pause'),
      interactionPrompt: byId('interaction-prompt'),
      interactionText: byId('interaction-text'),
      tutorialBanner: byId('tutorial-banner'),
      tutorialStepLabel: byId('tutorial-step-label'),
      tutorialText: byId('tutorial-text'),
      btnTutorialDismiss: byId('btn-tutorial-dismiss'),
      controlsBar: byId('controls-bar'),
      debugPanel: byId('debug-panel'),
      debugOutput: byId('debug-output'),
      overlayLoading: byId('overlay-loading'),
      loadingBar: byId('loading-bar'),
      loadingStatus: byId('loading-status'),
      overlayMenu: byId('overlay-menu'),
      menuLevelName: byId('menu-level-name'),
      btnPlay: byId('btn-play'),
      btnLevels: byId('btn-levels'),
      btnHowTo: byId('btn-howto'),
      btnSettings: byId('btn-settings'),
      btnExit: byId('btn-exit'),
      overlayLevels: byId('overlay-levels'),
      levelGrid: byId('level-grid'),
      btnLevelsBack: byId('btn-levels-back'),
      btnLevelsPlay: byId('btn-levels-play'),
      overlayVictory: byId('overlay-victory'),
      victoryTitle: byId('victory-title'),
      victorySummary: byId('victory-summary'),
      btnVictoryNext: byId('btn-victory-next'),
      btnVictoryReplay: byId('btn-victory-replay'),
      btnVictoryLevels: byId('btn-victory-levels'),
      overlayHowTo: byId('overlay-howto'),
      btnHowToBack: byId('btn-howto-back'),
      overlaySettings: byId('overlay-settings'),
      settingAudio: byId('setting-audio'),
      settingShake: byId('setting-shake'),
      settingRain: byId('setting-rain'),
      btnSettingsReset: byId('btn-settings-reset'),
      btnSettingsBack: byId('btn-settings-back'),
      overlayExit: byId('overlay-exit'),
      btnExitReturn: byId('btn-exit-return'),
      overlayPause: byId('overlay-pause'),
      btnResume: byId('btn-resume'),
      btnRestart: byId('btn-restart'),
      btnQuit: byId('btn-quit'),
      overlayGameOver: byId('overlay-gameover'),
      gameOverSummary: byId('gameover-summary'),
      btnRetry: byId('btn-retry'),
      btnGameOverMenu: byId('btn-gameover-menu'),
      toast: byId('toast'),
    };
  }

  function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
      console.error('[StromShelter] Missing #game-canvas element.');
      return;
    }

    const game = new ns.Game(canvas, collectUI());
    ns.instance = game;
    game.init().catch((err) => {
      console.error('[StromShelter] Initialization error:', err);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window.StromShelter = window.StromShelter || {});
