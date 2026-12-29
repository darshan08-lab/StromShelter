(function (ns) {
  'use strict';

  /**
   * Asset registry and async loader for sprites, images, and optional audio.
   * Gracefully handles load failures so procedural Canvas fallbacks always keep
   * the game runnable without throwing errors.
   */
  class AssetLoader {
    constructor() {
      this.images = new Map();
      this.failed = new Set();
      this.loadedCount = 0;
      this.totalCount = 0;
    }

    /**
     * Default asset manifest (mirrors assets/data/manifest.json so no fetch/CORS
     * call is required when opening index.html directly via file://).
     */
    static get DEFAULT_MANIFEST() {
      return {
        sprites: {
          player: 'assets/sprites/player.svg',
          shelter: 'assets/sprites/shelter.svg',
          crate: 'assets/sprites/crate.svg',
        },
        images: {
          favicon: 'assets/images/favicon.svg',
        },
      };
    }

    async loadAll(manifest = AssetLoader.DEFAULT_MANIFEST, onProgress = null) {
      const entries = [];
      for (const [key, src] of Object.entries(manifest.sprites || {})) {
        entries.push({ key, src });
      }
      for (const [key, src] of Object.entries(manifest.images || {})) {
        entries.push({ key, src });
      }

      this.loadedCount = 0;
      this.totalCount = entries.length;

      if (entries.length === 0) {
        if (onProgress) onProgress(1, 'Ready');
        return;
      }

      await Promise.all(
        entries.map(({ key, src }) =>
          this._loadImage(key, src).finally(() => {
            this.loadedCount += 1;
            if (onProgress) {
              const ratio = this.loadedCount / this.totalCount;
              onProgress(ratio, `Loaded ${key} (${this.loadedCount}/${this.totalCount})`);
            }
          })
        )
      );
    }

    _loadImage(key, src) {
      return new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';

        const timeoutId = setTimeout(() => {
          this.failed.add(key);
          resolve(null);
        }, 4000);

        img.onload = () => {
          clearTimeout(timeoutId);
          this.images.set(key, img);
          resolve(img);
        };

        img.onerror = () => {
          clearTimeout(timeoutId);
          this.failed.add(key);
          console.warn(`[AssetLoader] Could not load "${key}" (${src}); using fallback.`);
          resolve(null);
        };

        img.src = src;
      });
    }

    getImage(key) {
      return this.images.get(key) || null;
    }

    hasImage(key) {
      const img = this.images.get(key);
      return Boolean(img && img.complete && img.naturalWidth > 0);
    }
  }

  ns.AssetLoader = AssetLoader;
})(window.StromShelter = window.StromShelter || {});
