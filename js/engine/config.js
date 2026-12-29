(function (ns) {
  'use strict';

  /**
   * Central configuration and tuning constants for Strom Shelter.
   * Adjust world dimensions, physics, weather, and palette values here.
   */
  ns.Config = Object.freeze({
    TITLE: 'Strom Shelter',

    // Virtual world coordinates (world Y = 0 is top of sky, groundY is terrain surface)
    WORLD: Object.freeze({
      width: 2400,
      height: 760,
      groundY: 575,
      leftBound: 70,
      rightBound: 2330,
    }),

    // Fixed-timestep simulation settings
    LOOP: Object.freeze({
      fixedDt: 1 / 60,
      maxFrameDt: 0.1,
    }),

    // Renderer settings
    RENDER: Object.freeze({
      maxDpr: 2,
      backgroundColor: '#0b1420',
      groundTopColor: '#1b2833',
      groundBottomColor: '#0d141c',
      fogColor: 'rgba(130, 165, 195, 0.12)',
    }),

    // Player physics & stats
    PLAYER: Object.freeze({
      width: 44,
      height: 82,
      walkSpeed: 215,
      sprintSpeed: 335,
      acceleration: 1700,
      friction: 1500,
      staminaDrainRate: 24,
      staminaRegenRate: 18,
      warmthDrainOutside: 2.1,
      warmthRegenInside: 15.0,
      warmthRegenNearLantern: 1.0,
    }),

    // Shelter properties
    SHELTER: Object.freeze({
      x: 1200,
      width: 300,
      height: 204,
      warmthRadius: 210,
      interactRadius: 96,
      maxIntegrity: 100,
      repairPerSupply: 28,
      stormDamageBase: 0.35,
    }),

    // Dynamic storm weather tuning
    WEATHER: Object.freeze({
      maxRainDrops: 260,
      baseIntensity: 0.45,
      minLightningDelay: 5.5,
      maxLightningDelay: 12.5,
    }),

    // Finite game states
    STATES: Object.freeze({
      LOADING: 'LOADING',
      MENU: 'MENU',
      PLAYING: 'PLAYING',
      PAUSED: 'PAUSED',
      GAMEOVER: 'GAMEOVER',
    }),
  });
})(window.StromShelter = window.StromShelter || {});
