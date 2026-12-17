const TRAINING_DRILLS = [
  ['Movement', 'Run a few steps in any direction.'],
  ['Sprint', 'Hold Shift and run to spend some stamina.'],
  ['Dribble', 'Take the ball with you. Keep moving for a few steps.'],
  ['Pass', 'Aim at your teammate and tap Pass.'],
  ['Shoot', 'Hold Shoot to build power, then release.'],
  ['Tackle', 'Close down the stationary rival and use a slide or poke tackle.']
];

class TrainingSession {
  constructor(game, overlay) {
    this.game = game;
    this.overlay = overlay;
    this.heading = overlay.querySelector('b');
    this.copy = overlay.querySelector('span');
    overlay.querySelector('button').addEventListener('click', () => game.showLobby());
    this.index = -1;
  }
  stop() { this.index = -1; this.overlay.hidden = true; }
  start() { this.index = 0; this.overlay.hidden = false; this.prepare(); }
  prepare() {
    const g = this.game, p = g.player, b = g.ball;
    this.distance = 0;
    this.origin = p.position.clone();
    this.heading.textContent = `${this.index+1}/${TRAINING_DRILLS.length} · ${TRAINING_DRILLS[this.index][0]}`;
    const bindings = g.input.bindings;
    const key = name => Input.label(bindings[name]);
    const tips = {
      1: `Hold ${key('sprint')} and run to spend some stamina.`,
      3: `Aim at your teammate and tap ${key('pass')}.`,
      4: `Hold ${key('shoot')} to build power, then release.`,
      5: `Close down the rival and use ${key('shoot')} to slide or ${key('guard')} to poke.`
    };
    this.copy.textContent = tips[this.index] ?? TRAINING_DRILLS[this.index][1];
    if (this.index >= 2) {
      p.reset(0,-5);
      b.reset();
      b.position.set(0,b.radius,-4.25);
      if (this.index < 5) b.claim(p);
      g.camera.reset(p,g.arena);
    }
    g.trainingTeammate.reset(0,3.1);
    g.opponent.reset(8,6,Math.PI);
    if (this.index === 5) {
      g.opponent.reset(0,-2.3,Math.PI);
      b.position.set(0,b.radius,-2.95);
      b.claim(g.opponent);
    }
  }
  update(dt) {
    const g = this.game, p = g.player, b = g.ball;
    if (this.index < 0) return;
    if (this.index === 2 && b.owner === p) this.distance += p.velocity.length()*dt;
    if (this.index === 3 && !b.owner) g.trainingTeammate.ballControl.tryCollect(true);
    const complete = [
      SoccerAI.distance(p.position,this.origin)>4,
      p.stamina<88,
      this.distance>3,
      b.owner===g.trainingTeammate && b.releasedBy===p,
      p.kicks.lastKind === 'shot',
      b.owner===p
    ][this.index];
    if (!complete) return;
    if (++this.index >= TRAINING_DRILLS.length) {
      g.showLobby();
      g.lobbyNotice('Training complete');
    } else this.prepare();
  }
}
