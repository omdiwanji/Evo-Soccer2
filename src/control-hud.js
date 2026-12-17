class ControlKeycaps {
  constructor(input, root) {
    this.input = input;
    this.root = root;
    this.toggle = root.querySelector('#toggle-keys');
    this.keys = [...root.querySelectorAll('[data-keycap]')];
    this.seenToggle = false;
    let collapsed = false;
    try { collapsed = localStorage.getItem('evo-controls-collapsed') === 'yes'; } catch { /* Per-session fallback. */ }
    this.setCollapsed(collapsed);
    this.toggle.addEventListener('click', () => this.setCollapsed(!this.collapsed));
    input.subscribe(() => this.render());
    this.setContext(false);
    this.render();
  }
  setCollapsed(value) {
    this.collapsed = value;
    this.root.classList.toggle('collapsed', value);
    this.toggle.setAttribute('aria-expanded', String(!value));
    this.toggle.setAttribute('aria-label', value ? 'Show controls (H)' : 'Hide controls (H)');
    try { localStorage.setItem('evo-controls-collapsed', value ? 'yes' : 'no'); } catch { /* Per-session fallback. */ }
  }
  render() {
    const held = this.input.keys.has('KeyH');
    if (held && !this.seenToggle) this.setCollapsed(!this.collapsed);
    this.seenToggle = held;
    for (const key of this.keys) {
      const action = key.dataset.keycap;
      key.classList.toggle('is-pressed', this.input.down(action));
      const cap = key.querySelector('kbd');
      const label = Input.label(this.input.bindings[action]);
      if (cap.textContent !== label) cap.textContent = label;
    }
  }
  setContext(hasBall, finishLabel = '', burstStatus = '') {
    const labels = hasBall ? EVO_POSSESSION_LABELS.attack : EVO_POSSESSION_LABELS.defend;
    for (const key of this.keys) {
      const action = key.dataset.keycap;
      if (!labels[action]) continue;
      const text = finishLabel && action === 'shoot' ? finishLabel : labels[action];
      const subtitle = key.querySelector('small');
      if (subtitle && subtitle.textContent !== text) subtitle.textContent = text;
      if (action === 'burst') key.title = burstStatus ? `${text} · ${burstStatus}` : text;
    }
  }
}
