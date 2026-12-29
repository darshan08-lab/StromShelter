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
      valSupplies: byId('val-supplies'),
      stormLabel: byId('storm-label'),
      stormDot: byId('storm-dot'),
      hudTime: byId('hud-time'),
      muteLabel: byId('mute-label'),
      btnMute: byId('btn-mute'),
      btnDebug: byId('btn-debug'),
      btnPause: byId('btn-pause'),
      interactionPrompt: byId('interaction-prompt'),
      interactionText: byId('interaction-text'),
      controlsBar: byId('controls-bar'),
      debugPanel: byId('debug-panel'),
      debugOutput: byId('debug-output'),
      overlayLoading: byId('overlay-loading'),
      loadingBar: byId('loading-bar'),
      loadingStatus: byId('loading-status'),
      overlayMenu: byId('overlay-menu'),
      btnPlay: byId('btn-play'),
      btnMenuAudio: byId('btn-menu-audio'),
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
