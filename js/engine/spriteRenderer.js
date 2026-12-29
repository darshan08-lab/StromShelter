(function (ns) {
  'use strict';

  /**
   * Helper for drawing single sprites and grid-based spritesheets with optional
   * horizontal flipping, rotation, anchor control, and crisp fallback shapes.
   */
  class SpriteRenderer {
    constructor(assets) {
      this.assets = assets;
    }

    draw(ctx, key, x, y, width, height, options = {}) {
      const img = this.assets ? this.assets.getImage(key) : null;
      const flipX = Boolean(options.flipX);
      const alpha = options.alpha !== undefined ? options.alpha : 1;
      const fallback = options.fallback || null;

      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.translate(x, y);
      if (flipX) {
        ctx.scale(-1, 1);
      }

      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -width / 2, -height, width, height);
      } else if (typeof fallback === 'function') {
        fallback(ctx, width, height);
      } else {
        ctx.fillStyle = '#536273';
        ctx.fillRect(-width / 2, -height, width, height);
      }

      ctx.restore();
    }

    /**
     * Draw one cell from a uniform spritesheet grid.
     * Useful when adding animated PNG spritesheets to assets/sprites/.
     */
    drawFrame(ctx, key, col, row, frameW, frameH, x, y, drawW, drawH, flipX = false) {
      const img = this.assets ? this.assets.getImage(key) : null;
      if (!img || !img.complete || img.naturalWidth === 0) return false;

      ctx.save();
      ctx.translate(x, y);
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(
        img,
        col * frameW,
        row * frameH,
        frameW,
        frameH,
        -drawW / 2,
        -drawH,
        drawW,
        drawH
      );
      ctx.restore();
      return true;
    }
  }

  ns.SpriteRenderer = SpriteRenderer;
})(window.StromShelter = window.StromShelter || {});
