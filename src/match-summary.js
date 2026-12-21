const MATCH_STATS = [
  ['goals','Goals'], ['assists','Assists'], ['onTarget','Shots on target'], ['passes','Passes completed'],
  ['steals','Tackles / steals'], ['skills','Successful dribbles / skills'], ['saves','Saves']
];

class MatchStats {
  constructor(players) {
    this.rows = new Map(players.map(player=>[player,Object.fromEntries(MATCH_STATS.map(([key])=>[key,0]))]));
    this.keeperSaves={blue:0,red:0};
    this.restartPlay(); this.clock=0; this.recentSkill=new Map();
  }
  restartPlay() { this.lastTouch = this.delivery = this.assist = null; }
  add(player,key) { const stats = this.rows.get(player); if (stats) stats[key]++; }
  skill(player,dribble = false) {
    if (dribble && this.clock-(this.recentSkill.get(player) ?? -3) < .8) return;
    this.recentSkill.set(player,this.clock); this.add(player,'skills');
  }
  release(player,kind) {
    if (this.lastTouch?.team !== player.team) this.assist = null;
    this.lastTouch = player;
    if (player.isSystemKeeper) this.delivery=null;
    else if (kind === 'pass' || kind === 'lob') this.delivery = {player,kind:'pass'};
    else if (['push','flick','push-lob'].includes(kind)) this.delivery = {player,kind:'skill'};
    else if (kind) this.delivery = {player,kind:'shot',onTarget:false};
    else this.delivery = null;
  }
  claim(player) {
    const delivery = this.delivery;
    if (this.lastTouch?.team !== player.team || (this.assist && this.assist.receiver !== player)) this.assist = null;
    if (!player.isSystemKeeper && delivery?.kind === 'pass' && delivery.player !== player && delivery.player.team === player.team) {
      this.add(delivery.player,'passes');
      this.assist = {player:delivery.player,receiver:player};
    }
    if (delivery?.kind === 'skill' && delivery.player === player) this.skill(player);
    this.lastTouch = player;
    this.delivery = null;
  }
  target(team) {
    const delivery = this.delivery;
    if (delivery?.kind !== 'shot' || delivery.player.team !== team || delivery.onTarget) return;
    delivery.onTarget = true;
    this.add(delivery.player,'onTarget');
  }
  save(player) {
    if (this.delivery?.saved) return false;
    this.target(player.team === 'blue' ? 'red' : 'blue');
    if (this.delivery) this.delivery.saved=true;
    if (player.isSystemKeeper) this.keeperSaves[player.team]++;
    else this.add(player,'saves');
    return true;
  }
  goal(team) {
    this.target(team);
    const scorer = this.lastTouch?.team === team && !this.lastTouch.isSystemKeeper ? this.lastTouch : null;
    if (scorer) {
      this.add(scorer,'goals');
      if (this.assist?.receiver === scorer) this.add(this.assist.player,'assists');
    }
    this.restartPlay();
    return scorer;
  }
  best(winner) {
    let best = null, bestScore = 0;
    for (const [player,s] of this.rows) {
      const score = 8*s.goals+5*s.assists+2*s.onTarget+s.passes+2*s.steals+2*s.skills+4*s.saves;
      if (score > bestScore || (score && score === bestScore && player.team === winner && best?.team !== winner)) {
        best = player; bestScore = score;
      }
    }
    return best;
  }
}

class MatchSummary {
  constructor(root) {
    const find = id => root.querySelector('#'+id);
    this.body = find('summary-stats');
    this.columns = find('summary-players');
    this.mvp = find('summary-mvp');
    this.payout = find('summary-payout');
    this.total = find('summary-total');
    this.wallet = find('summary-wallet');
    this.rp = find('summary-rp');
    this.xp = find('end-summary');
    this.keepers = find('summary-keepers');
    this.again = find('play-again');
  }
  render(game, rewards, mvp) {
    const { profile, stats } = game;
    const players = [...stats.rows.keys()].sort((a,b)=>Number(b.team==='blue')-Number(a.team==='blue'));
    const cell = (tag,value) => {
      const node = document.createElement(tag); node.textContent = value; return node;
    };
    this.columns.replaceChildren(cell('th','Player stats'),...players.map(p=>{
      const heading = cell('th',p.name+(p===game.player?' (You)':'')); heading.scope='col'; heading.dataset.team=p.team; return heading;
    }));
    this.body.replaceChildren(...MATCH_STATS.map(([key,label])=>{
      const row = cell('tr',''); const heading=cell('th',label); heading.scope='row';
      row.append(heading,...players.map(p=>cell('td',stats.rows.get(p)[key]))); return row;
    }));
    this.mvp.replaceChildren(evoIcon('rare'),cell('b',mvp ? `MVP · ${mvp.name}` : 'No MVP awarded'));
    this.keepers.textContent = `SYSTEM KEEPER SAVES · BLUE ${stats.keeperSaves.blue} / RED ${stats.keeperSaves.red}`;
    this.payout.replaceChildren(...rewards.breakdown.map(([label,amount])=>{
      const row = cell('li',''); row.append(cell('span',label),coinAmount(amount)); return row;
    }));
    this.rp.textContent = isAIMatch(game.mode) && game.matchRanked ? `${rewards.rp > 0 ? '+' : rewards.rp < 0 ? '−' : ''}${Math.abs(rewards.rp)} RP` : 'Unranked';
    this.xp.textContent = rewards.xp ? `+${rewards.xp} XP${rewards.crates ? ' · Crate earned' : ''}` : game.mode==='private' ? 'Private match complete' : 'Practice complete';
    this.walletEnd = profile.coins;
    this.coins = rewards.coins;
    this.age = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
    this.displayed = -1;
    this.step(0);
    this.again.focus();
  }
  step(dt) {
    if (this.coins === undefined) return;
    this.age = Math.min(1,this.age+dt);
    const current = Math.round(this.coins*(1-(1-this.age)**3));
    if (current === this.displayed) return;
    this.displayed = current;
    this.total.replaceChildren(coinAmount(current,true));
    this.wallet.replaceChildren(coinAmount(this.walletEnd-this.coins+current));
  }
}
