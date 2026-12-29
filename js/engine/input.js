(function (ns) {
  'use strict';

  /**
   * Unified keyboard, pointer, and virtual touch input manager.
   * Tracks held states and single-frame edge-triggered ("justPressed") actions.
   */
  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this._keysDown = new Set();
      this._keysPressed = new Set();
      this._virtualDown = new Set();
      this._virtualPressed = new Set();

      this.pointer = {
        x: 0,
        y: 0,
        down: false,
      };

      this._bindings = {
        left: ['ArrowLeft', 'KeyA'],
        right: ['ArrowRight', 'KeyD'],
        sprint: ['ShiftLeft', 'ShiftRight'],
        interact: ['KeyE', 'Space'],
        lantern: ['KeyF'],
        build: ['KeyB'],
        inventory: ['KeyI'],
        pause: ['Escape', 'KeyP'],
        mute: ['KeyM'],
        debug: ['F3'],
      };

      this._onKeyDownBound = this._onKeyDown.bind(this);
      this._onKeyUpBound = this._onKeyUp.bind(this);
      this._onBlurBound = this._onBlur.bind(this);
      this._onPointerMoveBound = this._onPointerMove.bind(this);
      this._onPointerDownBound = this._onPointerDown.bind(this);
      this._onPointerUpBound = this._onPointerUp.bind(this);
    }

    attach() {
      window.addEventListener('keydown', this._onKeyDownBound);
      window.addEventListener('keyup', this._onKeyUpBound);
      window.addEventListener('blur', this._onBlurBound);
      if (this.canvas) {
        this.canvas.addEventListener('pointermove', this._onPointerMoveBound);
        this.canvas.addEventListener('pointerdown', this._onPointerDownBound);
        window.addEventListener('pointerup', this._onPointerUpBound);
      }
    }

    detach() {
      window.removeEventListener('keydown', this._onKeyDownBound);
      window.removeEventListener('keyup', this._onKeyUpBound);
      window.removeEventListener('blur', this._onBlurBound);
      if (this.canvas) {
        this.canvas.removeEventListener('pointermove', this._onPointerMoveBound);
        this.canvas.removeEventListener('pointerdown', this._onPointerDownBound);
        window.removeEventListener('pointerup', this._onPointerUpBound);
      }
    }

    /**
     * Bind a DOM button element to a virtual action (used for touch controls).
     */
    bindTouchButton(element, action) {
      if (!element) return;
      const press = (ev) => {
        ev.preventDefault();
        if (!this._virtualDown.has(action)) {
          this._virtualPressed.add(action);
        }
        this._virtualDown.add(action);
      };
      const release = (ev) => {
        ev.preventDefault();
        this._virtualDown.delete(action);
      };

      element.addEventListener('pointerdown', press);
      element.addEventListener('pointerup', release);
      element.addEventListener('pointercancel', release);
      element.addEventListener('pointerleave', release);
    }

    isDown(action) {
      if (this._virtualDown.has(action)) return true;
      const codes = this._bindings[action];
      if (!codes) return false;
      return codes.some((code) => this._keysDown.has(code));
    }

    wasPressed(action) {
      if (this._virtualPressed.has(action)) return true;
      const codes = this._bindings[action];
      if (!codes) return false;
      return codes.some((code) => this._keysPressed.has(code));
    }

    getHorizontalAxis() {
      const left = this.isDown('left') ? 1 : 0;
      const right = this.isDown('right') ? 1 : 0;
      return right - left;
    }

    /**
     * Must be called once at the end of every fixed update step.
     */
    endFrame() {
      this._keysPressed.clear();
      this._virtualPressed.clear();
    }

    _onKeyDown(ev) {
      if (
        ev.code === 'ArrowLeft' ||
        ev.code === 'ArrowRight' ||
        ev.code === 'ArrowUp' ||
        ev.code === 'ArrowDown' ||
        ev.code === 'Space' ||
        ev.code === 'F3'
      ) {
        ev.preventDefault();
      }

      if (!ev.repeat && !this._keysDown.has(ev.code)) {
        this._keysPressed.add(ev.code);
      }
      this._keysDown.add(ev.code);
    }

    _onKeyUp(ev) {
      this._keysDown.delete(ev.code);
    }

    _onBlur() {
      this._keysDown.clear();
      this._keysPressed.clear();
      this._virtualDown.clear();
      this._virtualPressed.clear();
      this.pointer.down = false;
    }

    _onPointerMove(ev) {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ev.clientX - rect.left;
      this.pointer.y = ev.clientY - rect.top;
    }

    _onPointerDown(ev) {
      this._onPointerMove(ev);
      this.pointer.down = true;
    }

    _onPointerUp() {
      this.pointer.down = false;
    }
  }

  ns.InputManager = InputManager;
})(window.StromShelter = window.StromShelter || {});
