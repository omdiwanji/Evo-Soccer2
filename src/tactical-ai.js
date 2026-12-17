const SoccerAI = {
  distance(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); },
  direction(from, to) { return to.clone().sub(from).setY(0).normalize(); },
  attack(player) { return player.team === 'blue' ? 1 : -1; },
  edge(point, arena, margin = 1.05) {
    const { clamp } = window.THREE.MathUtils;
    point.x = clamp(point.x, -arena.halfWidth + margin, arena.halfWidth - margin);
    point.z = clamp(point.z, -arena.halfLength + margin, arena.halfLength - margin);
    return point.setY(0);
  },
  clearance(start, end, opponents, lead = 0) {
    const { clamp } = window.THREE.MathUtils;
    const x = end.x - start.x, z = end.z - start.z;
    const span = x*x + z*z;
    if (span < .001) return 0;
    let room = 15;
    for (const opponent of opponents) {
      const px = opponent.position.x + opponent.velocity.x * lead;
      const pz = opponent.position.z + opponent.velocity.z * lead;
      const probe = clamp(((px-start.x)*x + (pz-start.z)*z) / span, .04, 1);
      const radius = opponent.bodyRadius ?? opponent.movement.settings.bodyRadius;
      room = Math.min(room,Math.hypot(px-(start.x+x*probe),pz-(start.z+z*probe))-radius);
    }
    return room;
  },
  nearest(position, players) {
    let target = null, distance = Infinity;
    for (const player of players) {
      const gap = SoccerAI.distance(position, player.position);
      if (gap < distance) { target = player; distance = gap; }
    }
    return { target, distance };
  },
  drive(player, position, intent, dt, game) {
    const movement = position.clone().sub(player.position).setY(0);
    movement.clampLength(0, 1);
    player.movement.updateIntent(dt, movement, intent, game.ball, game);
  }
};

class TeamTactics {
  constructor(team) {
    this.team = team;
    this.roles = new Map();
    this.timer = 0;
    this.previousOwner = null;
  }
  reset() { this.timer = 0; this.roles.clear(); this.previousOwner = null; }
  update(dt, game) {
    this.timer -= dt;
    if (this.timer > 0 && this.previousOwner === game.ball.owner) return;
    this.timer = .19;
    this.previousOwner = game.ball.owner;
    const players = game.activePlayers().filter(p => p.team === this.team);
    const outfield = players.filter(p => !p.isKeeper);
    const owner = game.ball.owner;
    const target = game.ball.position.clone().addScaledVector(game.ball.velocity, owner ? 0 : .23);
    const former = outfield.find(p => this.roles.get(p) === 'press');
    const press = owner && outfield.includes(owner) ? owner : outfield.reduce((best, player) => {
      const score = p => SoccerAI.distance(p.position, target) - (former === p ? .85 : 0)
        + (p === game.player && p.velocity.lengthSq() < .36 ? 2.5 : 0);
      return !best || score(player) < score(best) ? player : best;
    }, null);
    const other = outfield.filter(p => p !== press);
    const attack = this.team === 'blue' ? 1 : -1;
    const anchor = other.sort((a, b) => attack*(a.position.z-b.position.z))[0];
    const wings = other.filter(p => p !== anchor).sort((a, b) => a.position.x - b.position.x);
    this.roles.clear();
    for (const keeper of players.filter(p => p.isKeeper)) this.roles.set(keeper, 'keeper');
    if (press) this.roles.set(press, 'press');
    if (anchor) this.roles.set(anchor, 'anchor');
    wings.forEach((player, index) => this.roles.set(player, index ? 'right' : 'left'));
  }

  target(player, role, game, opponents) {
    const { Vector3, MathUtils } = window.THREE;
    const { arena, ball } = game;
    const attack = SoccerAI.attack(player);
    const possession = ball.owner?.team === player.team;
    const advance = attack * ball.position.z;
    if (role === 'anchor') {
      const z = attack * MathUtils.clamp(advance - (possession ? 11 : 9), -arena.halfLength + 5, arena.halfLength * .17);
      return new Vector3(MathUtils.clamp(ball.position.x * .3, -3.7, 3.7), 0, z);
    }
    const sign = role === 'left' ? -1 : 1;
    const baseX = Math.min(8.75,arena.halfWidth * (possession ? .76 : .66)) * sign;
    let best = new Vector3(), score = -Infinity;
    for (const offset of possession ? [4, 8, 12, -3] : [-5, -9, -.5]) {
      const candidate = SoccerAI.edge(new Vector3(baseX, 0, attack * (advance + offset)), arena, 1.7);
      const gap = SoccerAI.distance(ball.position, candidate);
      const room = SoccerAI.nearest(candidate, opponents).distance;
      const lane = SoccerAI.clearance(ball.position, candidate, opponents, .25);
      const weight = Math.min(lane, 6)*.75 + Math.min(room, 9)*.39 - Math.abs(13-gap)*.38
        - SoccerAI.distance(candidate,player.position)*.076 + (possession ? (candidate.z*attack-advance)*.054 : 0);
      if (weight > score) { best = candidate; score = weight; }
    }
    return best;
  }
}

class UtilityBot {
  constructor(player, team, rng = Math.random) {
    this.player = player;
    this.team = team;
    this.random = rng;
    this.reset(difficultyAtRating(0));
  }
  reset(difficulty) {
    this.difficulty = difficulty;
    this.delay = difficulty.reaction * (.66 + this.random() * .8);
    this.plan = { type: 'run', role: 'anchor', target: this.player.position.clone() };
    this.intentBurst = false;
    this.followTime = 0;
  }
  seekBall(game) {
    const drag = game.ball.position.y > .5 ? .51 : .68;
    return SoccerAI.edge(game.ball.position.clone().addScaledVector(game.ball.velocity, this.difficulty.lead * drag), game.arena);
  }
  passingOptions(game, opponents) {
    const p = this.player, start = game.ball.position, d = this.difficulty;
    const attack = SoccerAI.attack(p);
    const passes = [];
    for (const mate of game.activePlayers()) {
      if (mate === p || mate.team !== p.team) continue;
      const distance = SoccerAI.distance(start, mate.position);
      if (distance < 3.1 || distance > d.passVision) continue;
      const target = SoccerAI.edge(mate.position.clone().addScaledVector(mate.velocity, .11 + d.lead * .43), game.arena);
      const room = SoccerAI.nearest(target, opponents).distance;
      const lane = SoccerAI.clearance(start, target, opponents, .12 + d.lead * .23);
      const progress = (target.z - start.z)*attack;
      const clearing = p.isKeeper || attack * p.position.z < -game.arena.halfLength * .55;
      const drive = room*.042 + Math.min(lane, 5)*.047 + progress*.008 - distance*.003;
      const distributionBonus = clearing && progress > 5 ? .22 : mate.isKeeper ? -.14 : 0;
      passes.push({ type:'pass', target, power:Math.min(.9, distance/29), utility: (lane>.62 && room>1.32 ? .41 : .16) + drive + distributionBonus });
      if (distance > 9 && d.lead > .14 && room > 2) {
        const lead = SoccerAI.edge(mate.position.clone().addScaledVector(mate.velocity, .38 + d.lead * .74), game.arena);
        const landingRoom = SoccerAI.nearest(lead, opponents).distance;
        if (landingRoom >= 2) {
          passes.push({ type:'lob', target:lead, power:Math.min(1, distance/25),
            utility: .28 + Math.min(landingRoom, 7)*.063 + progress*.01 + (lane<1.8 ? .15 : -.07) + d.lead*.17 + distributionBonus });
        }
      }
    }
    return passes;
  }
  goalOption(game, opponents) {
    const { Vector3 } = window.THREE;
    const sign = SoccerAI.attack(this.player);
    const goalZ = sign * (game.arena.halfLength + .36);
    const keeper = opponents.find(p => p.isKeeper);
    const goal = game.arena.goalHalfWidth - .57;
    const x = keeper ? -Math.sign(keeper.position.x || .55)*goal : goal * .72;
    const start = game.ball.position;
    const target = new Vector3(x, 0, goalZ);
    const distance = SoccerAI.distance(start, target);
    const view = SoccerAI.clearance(start, target, opponents.filter(p => !p.isKeeper), .2);
    return { type:'shot', target, power: Math.min(.94, .56 + distance*.019),
      utility: distance < 22 ? .66 + (22-distance)*.018 + Math.min(view, 3.3)*.072 - Math.abs(start.x)*.014 : -1 };
  }
  attackPlan(game, opponents) {
    const { Vector3 } = window.THREE;
    const p = this.player, b = game.ball, sign = SoccerAI.attack(p), d = this.difficulty;
    const near = SoccerAI.nearest(p.position, opponents);
    const gap = near.distance;
    const forward = new Vector3(0,0,sign);
    const run = SoccerAI.edge(p.position.clone().addScaledVector(forward, 9), game.arena);
    if (gap < 3.5 && near.target) run.x += Math.sign(p.position.x - near.target.position.x || 1) * 2.1;
    SoccerAI.edge(run, game.arena);
    const lane = SoccerAI.clearance(b.position, run, opponents);
    const options = [{ type:'run', target:run, utility:.48 + Math.min(lane, 5)*.07 - (gap<2.1 ? .14 : 0) }];
    const shot = this.goalOption(game, opponents);
    options.push(shot, ...this.passingOptions(game, opponents));
    const keeper = opponents.find(enemy=>enemy.isKeeper);
    const range = SoccerAI.distance(b.position,shot.target);
    if (shot.utility > 0 && keeper && range > 7 && range < 15 && Math.abs(keeper.position.z)<game.arena.halfLength-3
        && d.skillChance>.29) {
      options.push({...shot,type:'chip',power:.52,utility:shot.utility+.17});
    } else if (shot.utility > 0 && d.shotSpin > 13 && Math.abs(b.position.x)>4 && range<18) {
      options.push({...shot,type:'finesse',power:.57,utility:shot.utility+.075});
    }
    if (!p.ballControl.touchWait && p.stamina >= DRIVE_COST.push && lane > 2.1 && gap > 3.0 && Math.abs(p.position.x) > game.arena.halfWidth*.43 && sign*p.position.z < game.arena.halfLength-8) {
      options.push({ type:'push', target:run, utility:.56 + Math.min(lane,6)*.043 });
    }
    if (!p.ballControl.skillWait && p.stamina >= DRIVE_COST.cut && gap > 2.25 && gap < 4.05 && near.target && this.random() < d.skillChance) {
      const defender = SoccerAI.direction(p.position, near.target.position);
      if (forward.dot(defender) > .54) {
        const left = run.clone().setX(run.x + 3.3);
        const right = run.clone().setX(run.x - 3.3);
        SoccerAI.edge(left, game.arena);
        SoccerAI.edge(right, game.arena);
        const better = SoccerAI.nearest(left, opponents).distance > SoccerAI.nearest(right, opponents).distance ? left : right;
        options.push({ type:p.stamina >= DRIVE_COST.flick && d.skillChance>.25 && this.random()<.47 ? 'rainbow' : 'cut', target:better, utility:.78 + d.skillChance*.18 });
      }
    }
    return options.reduce((best, option) => option.utility > best.utility ? option : best);
  }
  execute(plan, game, opponents) {
    const { Vector3, MathUtils } = window.THREE;
    const p = this.player, b = game.ball;
    const target = plan.target;
    const direction = SoccerAI.direction(b.position, target);
    if (direction.lengthSq() < .01) return;
    switch (plan.type) {
      case 'push': if (p.ballControl.push(direction, game)) this.followTime = .75; break;
      case 'rainbow': if (p.ballControl.skill(direction, null, game)) this.followTime = .94; break;
      case 'cut': {
        const lateral = new Vector3(Math.sign(target.x - p.position.x || 1), 0, 0);
        p.ballControl.skill(direction, lateral, game);
        break;
      }
      case 'shot':
      case 'chip':
      case 'finesse':
      case 'header':
      case 'dive-header':
      case 'scissor':
      case 'bicycle':
      case 'volley': {
        const error = MathUtils.degToRad(this.difficulty.shotError)*(this.random()*2-1);
        direction.applyAxisAngle(new Vector3(0,1,0), error);
        const spin = Math.sign(target.x - b.position.x || 1) * this.difficulty.shotSpin * (.53 + this.random()*.38);
        p.kicks.strike('i', plan.power, game, plan.type, { direction, spin });
        break;
      }
      case 'pass':
      case 'lob':
        p.kicks.strike('l', plan.power, game, plan.type, { direction, spin:0 });
        break;
    }
  }
  defend(game, opponents) {
    const { ball, arena } = game;
    const p = this.player;
    if (ball.owner?.isSystemKeeper) {
      const keeper=ball.owner;
      const target=new window.THREE.Vector3(keeper.position.x*.45,0,keeper.position.z-keeper.end*7.5);
      return {type:'press',target:SoccerAI.edge(target,arena),burst:false,jockey:false};
    }
    const goalSide = -SoccerAI.attack(p);
    const target = this.seekBall(game);
    const defender = ball.owner?.team !== p.team && ball.owner;
    let burst = false, jockey = false;
    if (defender) {
      const distance = SoccerAI.distance(p.position, ball.position);
      jockey = distance < 4.7;
      const goalward = (p.position.z-ball.position.z)*goalSide > -.55;
      if (jockey && distance > 1.12) target.z += goalSide*(goalward ? .73 : .25);
      const direction = SoccerAI.direction(p.position, ball.position);
      const clear = SoccerAI.clearance(p.position,ball.position,opponents.filter(q=>q!==ball.owner),.12) > .56;
      burst = distance > 1.23 && distance < 2.32 + this.difficulty.lead && goalward && clear
        && direction.dot(p.forward()) > .26 && this.random() < .39 + this.difficulty.lead;
      if (!p.ballControl.pokeWait && goalward && distance < 1.17) {
        p.ballControl.pokeWait = .45;
        if (p.movement.spendDrive(DRIVE_COST.poke,game) && ball.tryTackle(p, 1.17, game, p.forward())) p.visual.kick(direction, p.facing, 'poke');
      }
    } else burst = !ball.owner && SoccerAI.distance(p.position,target) > 2.4 && SoccerAI.distance(p.position,target) < 4.2
      && (SoccerAI.nearest(target,opponents).distance < 3.8) && this.difficulty.lead > .26;
    return { type:'press', target:SoccerAI.edge(target, arena), burst, jockey };
  }
  update(dt, game, opponents) {
    const p = this.player, b = game.ball, d = this.difficulty;
    p.ballControl.advance(dt,game);
    p.kicks.advance(dt,game);
    this.followTime = Math.max(0, this.followTime - dt);
    this.delay -= dt;
    const role = this.team.roles.get(p) ?? 'anchor';
    const carrying = b.owner === p;
    if (this.delay <= 0 || (carrying && this.plan.type === 'press')) {
      this.delay = d.reaction*(.84+this.random()*.32);
      const chasingTouch = this.followTime > 0 && b.releasedBy === p && !b.owner;
      if (!carrying && p.isBallInVolleyRange && (role==='press' || chasingTouch)) {
        const shot = this.goalOption(game, opponents);
        if (shot.utility > .44) this.execute({...shot, type:p.kicks.aerialKind()}, game, opponents);
      }
      if (carrying) {
        this.plan = this.attackPlan(game, opponents);
        this.execute(this.plan, game, opponents);
      } else if (role === 'press' || chasingTouch) this.plan = this.defend(game,opponents);
      else this.plan = {type:'support',target:this.team.target(p,role,game,opponents)};
      this.plan.role = role;
      this.intentBurst = Boolean(this.plan.burst);
    }
    const follow = this.plan.type === 'push' || this.plan.type === 'rainbow' || this.plan.type === 'run' || this.plan.type === 'cut' || this.plan.type === 'press' || this.plan.type === 'support';
    const chasingPush = !b.owner && b.releasedBy===p && b.releaseKind==='push' && this.followTime>0;
    const target = chasingPush ? SoccerAI.edge(b.position.clone().addScaledVector(b.velocity,.29),game.arena) :
      follow && this.plan.target ? this.plan.target.clone() : p.position.clone();
    const jockey = Boolean(this.plan.jockey && b.owner && b.owner.team!==p.team);
    const sprint = !jockey && (SoccerAI.distance(p.position,target) > (b.owner ? 6.1 : 3.6) || this.plan.type==='push' || chasingPush)
      && p.stamina > d.staminaReserve;
    SoccerAI.drive(p, target, { sprint, jockey, burst:this.intentBurst, slide:!!b.owner && b.owner.team!==p.team,
      facing: jockey ? SoccerAI.direction(p.position,b.position) : null }, dt, game);
    this.intentBurst = false;
    if (!b.owner && !p.kicks.pending) {
      if (!(p.isBallInVolleyRange && (role==='press' || b.releasedBy===p))) p.ballControl.tryCollect(d.lead>.24);
    }
  }
}
