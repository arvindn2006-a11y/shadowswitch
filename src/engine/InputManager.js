export class InputManager {
  constructor(canvas, keybindings = null) {
    this.canvas = canvas;
    this.keys = new Set();
    this.justPressed = new Set();
    this.bindings = {
      left: 'KeyA',
      right: 'KeyD',
      jump: 'Space',
      switch: 'KeyE',
      restart: 'KeyR',
      ...(keybindings || {})
    };
    this.onRebindKey = null;

    // Touch state
    this.touch = {
      left: false,
      right: false,
      jump: false,
      jumpJustPressed: false,
      switchJustPressed: false,
      cycleJustPressed: false
    };

    // Mouse / pointer in canvas CSS coordinates
    this.pointer = {
      x: 0,
      y: 0,
      active: false,
      clicked: false
    };

    this.onAnyInteraction = null;
    this.onCanvasClick = null;
    this.lastInputMode =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 ? 'touch' : 'keyboard';
    this.pad = { left: false, right: false, jump: false, jumpJust: false, switchJust: false, cycleJust: false, pauseJust: false };
    this.prevPadButtons = {};

    this.bindKeyboard();
    this.bindPointer();
    this.bindTouchButtons();
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (this.onRebindKey) {
        e.preventDefault();
        const cb = this.onRebindKey;
        this.onRebindKey = null;
        cb(code);
        return;
      }
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)
      ) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this.justPressed.add(code);
      }
      this.keys.add(code);
      this.lastInputMode = 'keyboard';
      this.onAnyInteraction?.();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    const clearAllInputs = () => {
      this.keys.clear();
      this.justPressed.clear();
      this.touch.left = false;
      this.touch.right = false;
      this.touch.jump = false;
      this.touch.jumpJustPressed = false;
      this.touch.switchJustPressed = false;
      this.touch.cycleJustPressed = false;
      document.querySelectorAll('.touch-btn.pressed').forEach((el) => el.classList.remove('pressed'));
    };

    window.addEventListener('blur', clearAllInputs);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearAllInputs();
    });
  }

  bindPointer() {
    const updatePos = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = clientX - rect.left;
      this.pointer.y = clientY - rect.top;
      this.pointer.active = true;
    };

    this.canvas.addEventListener('mousemove', (e) => {
      updatePos(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.lastInputMode = 'keyboard';
      this.onAnyInteraction?.();
      updatePos(e.clientX, e.clientY);
      if (e.button === 0) {
        this.pointer.clicked = true;
        this.onCanvasClick?.(this.pointer.x, this.pointer.y);
      }
    });

    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        this.lastInputMode = 'touch';
        this.onAnyInteraction?.();
        if (e.touches.length > 0) {
          const t = e.touches[0];
          updatePos(t.clientX, t.clientY);
          this.onCanvasClick?.(this.pointer.x, this.pointer.y);
        }
      },
      { passive: true }
    );
  }

  bindTouchButtons() {
    let lastTouchTime = 0;
    const bindHold = (id, onDown, onUp) => {
      const el = document.getElementById(id);
      if (!el) return;
      let active = false;
      const start = (e) => {
        if (e.type === 'touchstart') {
          lastTouchTime = Date.now();
          this.lastInputMode = 'touch';
        } else if (Date.now() - lastTouchTime < 500) {
          return;
        } else {
          this.lastInputMode = 'keyboard';
        }
        e.preventDefault();
        this.onAnyInteraction?.();
        if (active) return;
        active = true;
        el.classList.add('pressed');
        onDown();
      };
      const end = (e) => {
        if (e.type !== 'touchend' && e.type !== 'touchcancel' && Date.now() - lastTouchTime < 500) {
          return;
        }
        e.preventDefault();
        if (!active) return;
        active = false;
        el.classList.remove('pressed');
        onUp();
      };
      el.addEventListener('touchstart', start, { passive: false });
      el.addEventListener('touchend', end, { passive: false });
      el.addEventListener('touchcancel', end, { passive: false });
      el.addEventListener('mousedown', start);
      el.addEventListener('mouseup', end);
      el.addEventListener('mouseleave', end);
    };

    bindHold(
      'touch-btn-left',
      () => (this.touch.left = true),
      () => (this.touch.left = false)
    );
    bindHold(
      'touch-btn-right',
      () => (this.touch.right = true),
      () => (this.touch.right = false)
    );
    bindHold(
      'touch-btn-jump',
      () => {
        if (!this.touch.jump) this.touch.jumpJustPressed = true;
        this.touch.jump = true;
      },
      () => (this.touch.jump = false)
    );
    bindHold(
      'touch-btn-switch',
      () => {
        this.touch.switchJustPressed = true;
      },
      () => {}
    );
    bindHold(
      'touch-btn-cycle',
      () => {
        this.touch.cycleJustPressed = true;
      },
      () => {}
    );
  }

  setBindings(bindings) {
    this.bindings = { ...this.bindings, ...(bindings || {}) };
  }

  pollGamepad() {
    this.pad.jumpJust = false;
    this.pad.switchJust = false;
    this.pad.cycleJust = false;
    this.pad.pauseJust = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : null;
    const gp = pads && pads[0];
    if (!gp) {
      this.pad.left = false;
      this.pad.right = false;
      this.pad.jump = false;
      return;
    }
    const pressed = (idx) => !!gp.buttons?.[idx]?.pressed;
    const just = (idx) => {
      const cur = pressed(idx);
      const prev = !!this.prevPadButtons[idx];
      this.prevPadButtons[idx] = cur;
      return cur && !prev;
    };
    this.pad.left = (gp.axes?.[0] ?? 0) < -0.35 || pressed(14);
    this.pad.right = (gp.axes?.[0] ?? 0) > 0.35 || pressed(15);
    this.pad.jumpJust = just(0);
    this.pad.jump = pressed(0);
    this.pad.switchJust = just(2) || just(5);
    this.pad.cycleJust = just(4);
    this.pad.pauseJust = just(9);
  }

  isLeft() {
    return this.keys.has(this.bindings.left) || this.keys.has('ArrowLeft') || this.touch.left || this.pad.left;
  }

  isRight() {
    return this.keys.has(this.bindings.right) || this.keys.has('ArrowRight') || this.touch.right || this.pad.right;
  }

  isJumpPressed() {
    return (
      this.justPressed.has(this.bindings.jump) ||
      this.justPressed.has('Space') ||
      this.justPressed.has('KeyW') ||
      this.justPressed.has('ArrowUp') ||
      this.touch.jumpJustPressed ||
      this.pad.jumpJust
    );
  }

  isJumpHeld() {
    return (
      this.keys.has(this.bindings.jump) ||
      this.keys.has('Space') ||
      this.keys.has('KeyW') ||
      this.keys.has('ArrowUp') ||
      this.touch.jump ||
      this.pad.jump
    );
  }

  isSwitchPressed() {
    return this.justPressed.has(this.bindings.switch) || this.touch.switchJustPressed || this.pad.switchJust;
  }

  isCyclePressed() {
    return this.justPressed.has('Tab') || this.justPressed.has('KeyQ') || this.touch.cycleJustPressed || this.pad.cycleJust;
  }

  isPausePressed() {
    return this.justPressed.has('Escape') || this.pad.pauseJust;
  }

  isRestartPressed() {
    return this.justPressed.has(this.bindings.restart);
  }

  isPinPressed() {
    return this.justPressed.has('KeyP');
  }

  getAbilityPressed() {
    if (this.justPressed.has('Digit1') || this.justPressed.has('KeyZ')) return 'echo';
    if (this.justPressed.has('Digit2') || this.justPressed.has('KeyX')) return 'possess';
    if (this.justPressed.has('Digit3') || this.justPressed.has('KeyC')) return 'split';
    if (this.justPressed.has('Digit4') || this.justPressed.has('KeyV')) return 'rift';
    return null;
  }

  endFrame() {
    this.justPressed.clear();
    this.touch.jumpJustPressed = false;
    this.touch.switchJustPressed = false;
    this.touch.cycleJustPressed = false;
    this.pointer.clicked = false;
  }
}
