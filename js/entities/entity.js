(function (ns) {
  'use strict';

  /**
   * Base class for world entities with position, velocity, and bounding dimensions.
   */
  class Entity {
    constructor(x = 0, y = 0, width = 32, height = 32) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.width = width;
      this.height = height;
      this.active = true;
    }

    getBounds() {
      return {
        left: this.x - this.width / 2,
        right: this.x + this.width / 2,
        top: this.y - this.height,
        bottom: this.y,
      };
    }

    distanceTo(otherX) {
      return Math.abs(this.x - otherX);
    }

    update(_dt) {}
    draw(_ctx) {}
  }

  ns.Entity = Entity;
})(window.StromShelter = window.StromShelter || {});
