(function (ns) {
  'use strict';

  /**
   * Minimal finite state machine for game lifecycle states.
   * Supports enter/exit hooks and listener notifications.
   */
  class StateMachine {
    constructor(initialState) {
      this.current = initialState;
      this.previous = null;
      this._listeners = new Set();
    }

    onChange(listener) {
      this._listeners.add(listener);
      return () => this._listeners.delete(listener);
    }

    setState(nextState) {
      if (this.current === nextState) return false;
      const prevState = this.current;
      this.previous = prevState;
      this.current = nextState;

      for (const listener of this._listeners) {
        listener(nextState, prevState);
      }
      return true;
    }

    is(state) {
      return this.current === state;
    }
  }

  ns.StateMachine = StateMachine;
})(window.StromShelter = window.StromShelter || {});
