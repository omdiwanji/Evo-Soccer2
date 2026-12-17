const EVO_BINDINGS = Object.freeze({
  left: 'KeyA', forward: 'KeyW', back: 'KeyS', right: 'KeyD', sprint: 'ShiftLeft',
  burst: 'KeyQ', touch: 'Space', shoot: 'KeyI', skill: 'KeyJ', guard: 'KeyK', pass: 'KeyL',
  finish: 'KeyV', aimUp: 'ArrowUp', aimDown: 'ArrowDown'
});
const EVO_ACTION_NAMES = Object.freeze({
  left: 'Move left', forward: 'Move forward', back: 'Move back', right: 'Move right', sprint: 'Sprint',
  burst: 'Dash / press', touch: 'Push / intercept', shoot: 'Shoot / slide', skill: 'Flick / jockey',
  guard: 'Shield / poke', pass: 'Pass / backstep', finish: 'First-time strike / volley', aimUp: 'Aim high', aimDown: 'Aim low'
});
const EVO_POSSESSION_LABELS = Object.freeze({
  attack: { burst: 'Dash', touch: 'Push touch', shoot: 'Shoot', skill: 'Flick / cut', guard: 'Shield', pass: 'Pass / lob' },
  defend: { burst: 'Press', touch: 'Intercept', shoot: 'Slide', skill: 'Jockey', guard: 'Poke', pass: 'Backstep' }
});

class Input {
  constructor() {
    this.keys = new Set();
    this.justPressed = new Set();
    this.listeners = new Set();
    this.bindings = { ...EVO_BINDINGS };
    this.padMove = new window.THREE.Vector2();
    this.padAim = new window.THREE.Vector2();
    this.resetCount = 0;
    this.storageKey = 'evo-bindings';
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) ?? '{}');
      const codes = new Set();
      for (const action of Object.keys(this.bindings)) {
        const code = saved?.[action];
        if (Input.isBindable(code) && !codes.has(code)) {
          codes.add(code);
          this.bindings[action] = code;
        }
      }
      if (Object.values(this.bindings).length !== new Set(Object.values(this.bindings)).size) this.bindings = { ...EVO_BINDINGS };
    } catch { /* Defaults still work when browser storage is unavailable. */ }
    window.addEventListener('keydown', event => this.keyEvent(event, true));
    window.addEventListener('keyup', event => this.keyEvent(event, false));
    window.addEventListener('blur', () => this.clear());
  }
  static code(event) {
    if (event.code && event.code !== 'Unidentified') return event.code;
    if (event.key === ' ') return 'Space';
    if (event.key === 'Shift') return 'ShiftLeft';
    if (/^[a-z]$/i.test(event.key)) return 'Key' + event.key.toUpperCase();
    if (/^\d$/.test(event.key)) return 'Digit' + event.key;
    return event.key;
  }
  static isBindable(code) {
    return /^(Key[A-GI-Z]|Digit\d|Numpad\d|Space|ShiftLeft|ShiftRight|Arrow(Left|Right|Up|Down))$/.test(code ?? '');
  }
  static label(code) {
    if (code === 'Space') return 'SPACE';
    if (code.startsWith('Shift')) return 'SHIFT';
    const arrows = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
    return arrows[code] ?? code.replace(/^(Key|Digit|Numpad)/, '');
  }
  keyEvent(event, pressed) {
    const code = Input.code(event);
    if (!pressed) {
      if (this.keys.delete(code)) this.notify();
      return;
    }
    if (!document.body.classList.contains('in-match') || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target?.closest?.('button, input, select, a') && ['Space', 'Enter'].includes(code)) return;
    const bound = Object.values(this.bindings).includes(code) || ['Escape', 'KeyH', 'KeyE', 'ShiftRight'].includes(code);
    if (!bound) return;
    event.preventDefault();
    if (!this.keys.has(code)) {
      this.keys.add(code);
      this.justPressed.add(code);
      this.notify();
    }
  }
  notify() { this.listeners.forEach(listener => listener()); }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  check(action, keys) {
    return keys.has(this.bindings[action])
      || (action === 'touch' && !Object.values(this.bindings).includes('KeyE') && keys.has('KeyE'))
      || (action === 'sprint' && this.bindings.sprint === 'ShiftLeft' && !Object.values(this.bindings).includes('ShiftRight') && keys.has('ShiftRight'));
  }
  down(action) { return this.check(action, this.keys); }
  tap(action) { return this.check(action, this.justPressed); }
  pressed(code) { return this.justPressed.has(code); }
  endFrame() { this.justPressed.clear(); }
  clear() {
    this.keys.clear();
    this.endFrame();
    this.padMove.set(0, 0);
    this.padAim.set(0, 0);
    this.resetCount++;
    this.notify();
  }
  bind(action, code) {
    if (!Object.hasOwn(this.bindings, action) || !Input.isBindable(code)) return false;
    const other = Object.keys(this.bindings).find(key => this.bindings[key] === code);
    if (other) this.bindings[other] = this.bindings[action];
    this.bindings[action] = code;
    this.saveBindings();
    return true;
  }
  resetBindings() { this.bindings = { ...EVO_BINDINGS }; this.saveBindings(); }
  saveBindings() {
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.bindings)); } catch { /* Session bindings still work. */ }
    this.clear();
  }
  pollGamepad() {
    let pads = [];
    try { pads = globalThis.navigator?.getGamepads?.() ?? []; } catch { /* The browser may isolate gamepad access. */ }
    const axes = Array.from(pads).find(pad => pad?.connected && pad.mapping === 'standard')?.axes ?? [];
    this.readStick(this.padMove, axes[0], -(axes[1] ?? 0));
    this.readStick(this.padAim, axes[2], -(axes[3] ?? 0));
  }
  readStick(stick, x = 0, y = 0) {
    const deadZone = .2;
    stick.set(x, y);
    const length = stick.length();
    if (length <= deadZone) stick.set(0, 0);
    else stick.multiplyScalar((Math.min(1, length) - deadZone) / ((1 - deadZone) * length));
  }
  getMovement() {
    const x = Number(this.down('right')) - Number(this.down('left'));
    const y = Number(this.down('forward')) - Number(this.down('back'));
    return x || y ? new window.THREE.Vector2(x, y).clampLength(0, 1) : this.padMove;
  }
  getAim() {
    const y = Number(this.down('aimUp')) - Number(this.down('aimDown'));
    return { y: y || this.padAim.y };
  }
}
