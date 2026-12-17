const EVO_RANKS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Champion'];
const isAIMatch = mode => mode === 'ai';
const AI_RATING_CURVE = [
  // RP, reaction, skill chance, pass range, shot error °, spin, keeper reaction, reserve, anticipation
  [0,    .55, .05, 12, 11,  4, .50, 38, .05],
  [300,  .47, .10, 16,  8,  7, .41, 34, .11],
  [570,  .40, .18, 19,  6, 10, .34, 30, .17],
  [710,  .34, .27, 22,  5, 13, .30, 27, .23],
  [975,  .27, .42, 26,  3.6, 17, .23, 24, .32],
  [1280, .195,.64, 29,  2.4, 22, .175,21,.43],
  [1700, .12, .82, 34,  1.2, 27, .12, 17, .58]
];
const AI_DIFFICULTY_KEYS = ['reaction', 'skillChance', 'passVision', 'shotError', 'shotSpin', 'keeperReaction', 'staminaReserve', 'lead'];

function difficultyAtRating(points) {
  const { clamp, smoothstep, lerp } = window.THREE.MathUtils;
  const rp = clamp(Number(points) || 0, 0, 1700);
  const upper = AI_RATING_CURVE.findIndex((row, i) => i > 0 && row[0] >= rp);
  const low = AI_RATING_CURVE[upper - 1];
  const high = AI_RATING_CURVE[upper];
  const blend = smoothstep(rp, low[0], high[0]);
  return Object.fromEntries(AI_DIFFICULTY_KEYS.map((key, i) => [key, lerp(low[i + 1], high[i + 1], blend)]));
}

class PlayerRankProfile {
  constructor(storage) {
    try { this.storage = storage ?? globalThis.localStorage; } catch { this.storage = null; }
    this.key = 'evo-local-profile-v1';
    let saved = {};
    try { saved = JSON.parse(this.storage?.getItem(this.key) ?? '{}') ?? {}; } catch { /* Start with a local profile. */ }
    const total = (key) => Number.isFinite(saved[key]) ? Math.max(0, Math.floor(saved[key])) : 0;
    this.points = Math.min(2400, total('points'));
    this.xp = total('xp');
    this.coins = total('coins');
    this.matches = total('matches');
    this.wins = total('wins');
    this.crates = total('crates');
    this.inventory = Array.isArray(saved.inventory) ? saved.inventory.filter(item => typeof item === 'string' && !item.endsWith('-kit')) : [];
    const equipment = saved.equipment ?? {};
    this.equipment = Object.fromEntries(['goal','ball','trail','celebration','aura'].filter(key => this.inventory.includes(equipment[key])).map(key=>[key,equipment[key]]));
    this.pendingCrate = typeof saved.pendingCrate?.id === 'string' && !saved.pendingCrate.id.endsWith('-kit') ?
      {...saved.pendingCrate,delivered:saved.pendingCrate.delivered!==false} : null;
    if (equipment.kit || (Array.isArray(saved.inventory) && this.inventory.length!==saved.inventory.length) ||
        (typeof saved.pendingCrate?.id==='string' && saved.pendingCrate.id.endsWith('-kit'))) this.save();
  }
  get tier() { return Math.min(EVO_RANKS.length - 1, Math.floor(this.points / 300)); }
  get name() {
    const tier = this.tier;
    const division = Math.min(2, Math.floor((this.points - tier * 300) / 100));
    return `${EVO_RANKS[tier]} ${['I', 'II', 'III'][division]}`;
  }
  difficulty(choice = 'rank') {
    const selection = { easy: 120, medium: 820, hard: 1550 };
    return difficultyAtRating(selection[choice] ?? this.points);
  }
  finish(blue, red, mode, ranked, stats = {}, mvp = false) {
    if (!isAIMatch(mode)) return { rp:0, xp:0, coins:0, crates:0, breakdown:[] };
    const won = blue > red;
    const before = this.points;
    const xp = 90 + Math.min(60, blue * 10) + (won ? 60 : 0);
    const breakdown = [['Match completion',25],['Win bonus',won ? 30 : 0],
      ['Goal / assist bonus',(stats.goals ?? 0)*8+(stats.assists ?? 0)*5],['MVP bonus',mvp ? 15 : 0]];
    const coins = breakdown.reduce((sum,[,amount])=>sum+amount,0);
    const crates = Math.floor((this.xp + xp) / 350) - Math.floor(this.xp / 350);
    if (ranked) this.points = Math.min(2400, Math.max(0, before + (won ? 34 : blue < red ? -22 : 0)));
    this.xp += xp;
    this.coins += coins;
    this.crates += crates;
    this.wins += Number(won);
    this.matches++;
    this.save();
    return { rp: this.points - before, xp, coins, crates, breakdown };
  }
  save() {
    const { points, xp, coins, matches, wins, crates, inventory, equipment, pendingCrate } = this;
    try { this.storage?.setItem(this.key, JSON.stringify({ points, xp, coins, matches, wins, crates, inventory, equipment, pendingCrate })); }
    catch { /* Preserve progress in memory if storage is unavailable. */ }
  }
}
