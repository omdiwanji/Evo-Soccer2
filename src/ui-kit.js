const EVO_ICONS = {
  chevron:'<path d="m9 5 7 7-7 7"/>',
  coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6"/><path d="M14 9h-4v6h4m-4-3h3"/>',
  display: '<rect x="3" y="4" width="18" height="13" rx="1"/><path d="M8 21h8m-4-4v4"/>',
  audio: '<path d="M3 9h4l5-4v14l-5-4H3Zm12-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  controls: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h1m3 0h1m3 0h1m3 0h1M6 12h1m3 0h1m3 0h1m3 0h1M7 15h10"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="m12 8 4 3-1.4 4.6H9.4L8 11Z M12 8V3m4 8 4.6-1.5m-6 6.1 2.5 3.8m-7.7-3.8-2.5 3.8M8 11l-4.6-1.5"/>',
  account: '<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-1a8 6 0 0 1 16 0v1Z"/>',
  crate: '<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10v10M3 7l9 5 9-5M8 4l9 5v4"/>',
  clubCrate: '<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10v10M3 7l9 5 9-5M7 14l2 1m6 0 2-1"/>',
  eliteCrate: '<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10v10M3 7l9 5 9-5m-12 6 3 3 3-3"/>',
  goal: '<path d="m12 2 1.9 6.1L20 5l-3.1 6.1L23 13l-6.3 1.5 2 5.5-5.3-2.5L12 23l-2.1-5.5L5 20l2.2-5.3L1 13l5.9-2L4 5l6.1 3.1Z"/>',
  trail: '<path d="M2 19c3.5-9 7.5-12 15-12m-11 14c2-5 4.5-8 9-9M2 12c2-4 5-7 9-8"/><circle cx="18.5" cy="7.5" r="3.5"/>',
  celebration: '<circle cx="12" cy="6" r="2.5"/><path d="m3 4 5 7h8l5-7m-9 7v5l-5 5m5-5 5 5"/>',
  rare: '<path d="m12 2 3.2 6.5 7.2 1-5.2 5.1 1.2 7.2-6.4-3.4-6.4 3.4 1.2-7.2-5.2-5.1 7.2-1Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  shuffle:'<path d="M3 6h3c4 0 5 4 7 7 1.5 2.5 3 5 6 5h2m-3-3 3 3-3 3M3 18h3c3 0 4-3 6.3-6.4C14 9 15.5 6 19 6h2m-3-3 3 3-3 3"/>',
  kit:'<path d="m7 4-5 4 3 5 3-1v8h8v-8l3 1 3-5-5-4-2 2H9Z"/>',
  trophy:'<path d="M7 3h10v7a5 5 0 0 1-10 0V3Zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 4v5m-4 1h8"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  grid:'<path d="M3 4h18v16H3zm6 0v16m6-16v16M3 9h18M3 15h18"/>',
  wave:'<path d="M2 16c8 3 10-15 17-9-4 0-5 5 0 7l3 1m-20 5c6 2 9-4 13-4 3 0 4 3 7 3"/>',
  steel:'<path d="M3 19h18M5 14h14M8 9h8m-4-5h.1"/>',
  bolt:'<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>',
  flame:'<path d="M12 2c1 5 6 6 6 12a6 6 0 1 1-12 0c0-3 2-5 3-6 0 3 1 4 2 4 2-3 2-6 1-10Zm1 12c3 3 2 6-1 6-2 0-3-2-1-4"/>',
  vortex:'<path d="M3 13a9 8 0 1 1 8 8m10-10a7 6 0 1 1-7-6m4 11a4 4 0 1 1-3-7"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  frost:'<path d="M12 2v20M3 7l18 10M3 17l18-10M9 4l3 3 3-3M9 20l3-3 3 3"/>',
  leaf:'<path d="M3 20C2 9 10 3 22 3c0 10-5 17-16 16m-3 1 13-11M9 13v-4m1 5h5"/>'
};

const rankColors = ['#db9c6c','#cad7e6','#f5cc62','#76e4c9','#77cdff','#c4a3ff'];
const rankMarks = ['M9 13l3-3 3 3-3 3Z','M8 14l4-4 4 4m-6 2 2 2 2-2','m7 14 3-4 2 2 2-2 3 4-2 3H9Z','M7 14l5-5 5 5-5 4Zm5-5v9','m8 9 8 0 3 4-7 6-7-6Zm-3 4h14m-7-4 2 4-2 6-2-6Z','m5 10 3 2 4-4 4 4 3-2-2 7H7Z'];

function evoIcon(name) {
  const node = document.createElementNS('http://www.w3.org/2000/svg','svg');
  node.setAttribute('viewBox','0 0 24 24');
  node.setAttribute('aria-hidden','true');
  node.setAttribute('class','evo-icon');
  node.innerHTML = EVO_ICONS[name] ?? '';
  return node;
}

function coinAmount(value, signed = false) {
  const node = document.createElement('span');
  node.className = 'coin-amount';
  node.append(evoIcon('coin'), `${signed ? '+' : ''}${value.toLocaleString()} `);
  node.setAttribute('aria-label',`${signed ? 'Plus ' : ''}${value.toLocaleString()} coins`);
  return node;
}

function renderRankBadges(profile) {
  for (const badge of document.querySelectorAll('[data-rank-badge]')) {
    if (badge.dataset.rank === profile.name) continue;
    const symbol = evoIcon();
    symbol.innerHTML = `<path class="badge-shield" d="M12 2 21 6v8l-9 8-9-8V6Z"/><path d="${rankMarks[profile.tier]}"/>`;
    const label = document.createElement('b');
    label.textContent = profile.name;
    badge.style.setProperty('--rank-color',rankColors[profile.tier]);
    badge.dataset.rank = profile.name;
    badge.replaceChildren(symbol,label);
  }
}

function paintStaticIcons() {
  for (const holder of document.querySelectorAll('[data-icon]')) holder.replaceChildren(evoIcon(holder.dataset.icon));
}
function updateClockText(node,value) {
  const text=String(value);
  if (node.textContent===text) return;
  node.textContent=text;
  if (!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    node.animate?.([{opacity:.72,translate:'0 2px'},{opacity:1,translate:'0 0'}],{duration:145,easing:'ease-out'});
  }
}

class WalletCounter {
  constructor(element) {
    this.element=element;
    this.displayed=null;
  }
  set(value) {
    if (value===this.target) return;
    this.from=this.displayed ?? value;
    this.target=value;
    this.elapsed=0;
    if (this.displayed===null || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) this.step(.48);
  }
  step(dt) {
    if (this.displayed===this.target || this.target===undefined) return;
    const mix=Math.min(1,(this.elapsed+=dt)/.48);
    const shown=Math.round(this.from+(this.target-this.from)*(1-(1-mix)**3));
    if (this.displayed===shown) return;
    this.displayed=shown;
    this.element.textContent=shown.toLocaleString();
  }
}
