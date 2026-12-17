/* Ball physics, possession, and kicks. Three.js handles rendering; the game integrates motion. */
const BALL_PHYSICS = Object.freeze({
  gravity: 14.2, groundDrag: .88, airDrag: .11, rollingRestitution: .53,
  wallRestitution: .76, maxStep: 1 / 120, magnus: .016
});
const DRIBBLE_DEFAULTS = Object.freeze({
  tetherDistance: .48, tetherStiffness: 65, tetherDamping: 13.5, maxTetherAcceleration: 88,
  possessionReach: 2.22, collectRadius: .79, jockeyRadius: 1.16,
  trapRadius: 1.54, trapHeight: 1.76, trapWindow: .21, trapDuration: .23,
  pushForce: 8.5, pushCooldown: .28, pushDrag: 2.6,
  rainbowHeight: 2.55, rainbowForwardSpeed: 6.8, rainbowLock: .40, skillCooldown: .58,
  cutSpeed: 5.1, cutDuration: .24, volleyRadius: 1.7
});
const KICK_MODES = Object.freeze({
  i: { name: 'SHOT', duration: .92, minSpeed: 11.4, maxSpeed: 26, tint: 0x76fcff },
  l: { name: 'PASS', duration: .62, minSpeed: 12.6, maxSpeed: 17, tint: 0xffdd78 }
});
const LOB_THRESHOLD = .23;
const MATCH_BALL_RADIUS = .12;
const REBOUND_STRIKE_RADIUS = 2.45;
const AERIAL_KICKS = ['volley','header','bicycle','scissor','dive-header'];

function advanceBallVelocity(v,spin,dt,grounded,rollDrag,topspin = 0) {
  const physics = BALL_PHYSICS;
  const curve = spin*physics.magnus*(grounded ? .23 : 1);
  const x = v.x;
  v.x += v.z*curve*dt;
  v.z -= x*curve*dt;
  const drag = Math.exp(-(grounded ? rollDrag : physics.airDrag)*dt);
  v.x *= drag; v.z *= drag;
  v.y -= (physics.gravity + (grounded ? 0 : topspin*Math.hypot(v.x,v.z)*physics.magnus))*dt;
  return spin*Math.exp(-(grounded ? 2.8 : .83)*dt);
}

function resolveBallBoard(p,radius,arena) {
  const {Vector3} = window.THREE;
  const rounded = arena.roundCorner(p,radius);
  if (rounded) return {normal:rounded,corner:true};
  const side = arena.halfWidth-radius, end = arena.halfLength-radius;
  if (Math.abs(p.x)>side) {
    const dir=Math.sign(p.x); p.x=dir*side; return {normal:new Vector3(dir,0,0)};
  }
  const mouth=Math.abs(p.x)<arena.goalHalfWidth-radius && p.y+radius<arena.goalHeight;
  if (mouth && Math.abs(p.z)>arena.halfLength+.42) return {goal:p.z>0 ? 'blue' : 'red'};
  const limit=mouth ? arena.halfLength+1.85 : end;
  if (Math.abs(p.z)>limit) {
    const dir=Math.sign(p.z); p.z=dir*limit; return {normal:new Vector3(0,0,dir)};
  }
  return {};
}

function reboundBall(v,normal,low,corner) {
  const speed=v.dot(normal);
  if (speed <= 0) return 0;
  v.addScaledVector(normal,-speed*(1+BALL_PHYSICS.wallRestitution));
  if (corner && low) v.y=Math.max(v.y,speed*.12);
  if (!corner) { if (normal.x) v.z*=.94; else v.x*=.94; }
  return speed;
}

function resolveGoalFrame(p,radius,arena) {
  const { Vector3 } = window.THREE;
  const z = Math.sign(p.z || 1)*arena.halfLength, reach = radius+.075;
  if (Math.abs(p.z-z)>reach) return [];
  const x=Math.sign(p.x || 1)*arena.goalHalfWidth;
  const points=[new Vector3(x,Math.min(arena.goalHeight,Math.max(0,p.y)),z),
    new Vector3(Math.min(arena.goalHalfWidth,Math.max(-arena.goalHalfWidth,p.x)),arena.goalHeight,z)];
  const normals=[];
  for (const frame of points) {
    const normal=p.clone().sub(frame), distance=normal.length();
    if (distance>=reach) continue;
    if (distance>.00001) normal.multiplyScalar(1/distance); else normal.set(0,0,-Math.sign(z));
    p.copy(frame).addScaledVector(normal,reach+.001);
    normals.push(normal.negate());
  }
  return normals;
}

class Ball {
  constructor(scene) {
    const { Group, Vector3 } = window.THREE;
    this.radius = MATCH_BALL_RADIUS;
    this.mesh = new Group();
    scene.add(this.mesh);
    this.renderModel = new Group(); this.mesh.add(this.renderModel);
    this.visual = new BallVisual(this.radius,this.renderModel);
    this.position = this.mesh.position;
    this.velocity = new Vector3();
    this.angularVelocity = new Vector3();
    this.rollAxis = new Vector3();
    this.previousPosition = new Vector3();
    this.touchSerial = 0;
    this.reset();
  }

  reset() {
    this.touchSerial++;
    this.position.set(0, this.radius, 0);
    this.velocity.set(0, 0, 0);
    this.angularVelocity.set(0,0,0);
    this.mesh.rotation.set(0, 0, 0);
    this.owner = this.releasedBy = this.releaseKind = null;
    this.lastRelease = null;
    this.reboundTime = 0;
    this.topspin = 0;
    this.pickupDelay = this.tackleDelay = this.spinY = this.controlLoss = this.trapTime = 0;
    this.rollDrag = BALL_PHYSICS.groundDrag;
  }

  distanceTo(player) {
    return Math.hypot(this.position.x - player.position.x, this.position.z - player.position.z);
  }

  mayCollect(player) {
    return !player.movement?.isStunned && !this.owner && (this.releasedBy !== player || this.pickupDelay <= 0);
  }

  claim(player, trapTime = 0) {
    if (player.movement?.isStunned) return false;
    if (this.owner !== player) {
      this.owner?.movement?.endShield();
      this.stats?.claim(player);
      this.touchSerial++;
      player.ballControl?.beginPossession();
      this.lastRelease = null;
      this.reboundTime = 0;
      this.topspin = 0;
    }
    this.owner = player;
    this.releaseKind = null;
    this.controlLoss = 0;
    this.trapTime = trapTime;
    this.rollDrag = BALL_PHYSICS.groundDrag;
    this.spinY *= .35;
    return true;
  }

  release(player, direction, horizontalSpeed, lift, options = {}) {
    this.touchSerial++;
    this.owner?.movement?.endShield();
    this.owner = null;
    this.releasedBy = player;
    this.releaseKind = options.kind ?? null;
    this.reboundTime = 0;
    this.stats?.release(player,options.kind);
    this.pickupDelay = options.lock ?? .28;
    this.trapTime = this.controlLoss = 0;
    this.rollDrag = options.drag ?? BALL_PHYSICS.groundDrag;
    this.spinY = options.spin ?? 0;
    this.topspin = options.topspin ?? 0;
    this.velocity.copy(direction).multiplyScalar(horizontalSpeed);
    this.velocity.y = lift;
    this.lastRelease = {
      player, time:this.stats?.clock ?? 0, speed:this.velocity.length(),
      direction:direction.clone().setY(0).normalize()
    };
  }

  tryTackle(player, reach, game, direction = player.forward(), kind = 'poke') {
    if (player.movement?.isStunned || !this.owner || this.owner.isSystemKeeper || this.owner.team === player.team || this.tackleDelay > 0 || this.position.y > .78) return false;
    if (kind === 'slide' && this.owner.movement.shielding) return false;
    const offset = this.position.clone().sub(player.position).setY(0);
    const length = offset.length();
    if (this.owner.movement.shielding) reach *= .69;
    if (length > reach || (length > .29 && offset.dot(direction) < length * .19)) return false;
    const former = this.owner, lostByHuman = former === game.player;
    const impact = this.velocity.clone().sub(player.velocity).length();
    this.claim(player, .13);
    const floored = kind === 'slide' && former.movement.knockDown(direction);
    this.stats?.add(player,'steals');
    this.tackleDelay = .28;
    game.audio.hit(kind === 'press' ? 'slide' : kind,Math.max(kind === 'poke' ? 6 : 13,impact));
    if (lostByHuman || player === game.player) game.toast(lostByHuman ? floored ? 'KNOCKED DOWN' : 'BALL LOST' : 'BALL WON');
    return true;
  }

  update(dt, game) {
    if (dt<=0) return;
    const steps = Math.max(1, Math.ceil(dt / BALL_PHYSICS.maxStep));
    for (let step = 0; step < steps && !game.goalPause; step++) this.integrate(dt / steps, game);
  }

  integrate(dt, game) {
    const physics = BALL_PHYSICS;
    const arena = game.arena;
    this.reboundTime = Math.max(0,this.reboundTime-dt);
    this.pickupDelay = Math.max(0, this.pickupDelay - dt);
    this.tackleDelay = Math.max(0, this.tackleDelay - dt);
    this.trapTime = Math.max(0, this.trapTime - dt);
    if (this.owner?.holdBall?.(this)) return;
    if (this.owner) this.owner.ballControl.applyTether(dt, arena, game);

    const grounded = this.position.y <= this.radius + .016 && this.velocity.y < .65;
    this.spinY = advanceBallVelocity(this.velocity,this.spinY,dt,grounded,this.rollDrag,this.topspin);
    this.topspin *= Math.exp(-(grounded ? 3.5 : 1.3)*dt);
    const previous=this.previousPosition.copy(this.position);
    this.position.addScaledVector(this.velocity, dt);
    if (this.position.y < this.radius) {
      this.position.y = this.radius;
      if (this.velocity.y < -1.3) {
        arena.grass?.landBall(this,-this.velocity.y);
        game.audio.hit('turf',-this.velocity.y);
        this.velocity.y *= -physics.rollingRestitution;
      } else this.velocity.y = 0;
    }
    if (!this.owner) {
      const saved=game.keeperSystem?.intercept(this,previous,game);
      if (saved && this.owner?.holdBall?.(this)) return;
      if (!saved) this.collideBodies(game.activePlayers(),game);
    }
    this.collideArena(game);
    const roll=(grounded ? 1 : this.owner && this.position.y<this.radius+.056 ? .86 : .32)/(this.radius*dt);
    this.angularVelocity.set((this.position.z-previous.z)*roll,this.spinY*.48,(previous.x-this.position.x)*roll);
    const spin=this.angularVelocity.length();
    if (spin>.001) this.mesh.rotateOnWorldAxis(this.rollAxis.copy(this.angularVelocity).divideScalar(spin),spin*dt);
  }

  collideBodies(players, game) {
    const { Vector3 } = window.THREE;
    for (const player of players) {
      if ((this.releasedBy === player && this.pickupDelay > 0) || this.position.y > 2.03 + this.radius * .6) continue;
      const offset = new Vector3(this.position.x - player.position.x, 0, this.position.z - player.position.z);
      const distance = offset.length();
      const reach = player.movement.settings.bodyRadius + this.radius;
      if (distance >= reach) continue;
      const normal = distance > .0001 ? offset.multiplyScalar(1 / distance) : player.forward();
      this.position.addScaledVector(normal, reach - distance + .002);
      const toward = this.velocity.dot(normal) - player.velocity.dot(normal);
      if (toward < 0) {
        const shot = this.stats?.delivery;
        const home = player.team === 'blue' ? -1 : 1;
        if (shot?.kind==='shot' && shot.player.team!==player.team && !shot.saved && this.position.z*home>game.arena.halfLength-3.5
          && forecastBall(this,game.arena,1.2).goal===shot.player.team) this.stats.save(player);
        this.velocity.addScaledVector(normal, -toward * 1.47);
        game.audio.hit(player.movement.burstRemaining > 0 && -toward > 4 ? 'slide' : 'deflect',-toward);
      }
    }
  }

  collideArena(game) {
    const arena = game.arena;
    for (const normal of resolveGoalFrame(this.position,this.radius,arena)) {
      const speed = reboundBall(this.velocity,normal,this.position.y<.56,true);
      if (speed) { this.spinY *= -.62; game.audio.hit('frame',speed); }
    }
    const board = resolveBallBoard(this.position,this.radius,arena);
    if (board.goal) game.scoreGoal(board.goal);
    if (!board.normal) return;
    const speed=reboundBall(this.velocity,board.normal,this.position.y<.56,board.corner);
    if (!speed) return;
    this.spinY *= board.corner ? -.62 : -.56;
    this.reboundTime = 1.45;
    game.audio.hit('board',speed);
    game.ballView?.impact(this.position,board.normal,speed,arena.style);
  }
}

class ArcadeBallControl {
  constructor(player, ball, settings = {}) {
    this.player = player;
    this.ball = ball;
    this.settings = { ...DRIBBLE_DEFAULTS, ...settings };
    this.cutAxis = new window.THREE.Vector3();
    this.heading = new window.THREE.Vector3();
    this.target = new window.THREE.Vector3();
    this.damping = new window.THREE.Vector3();
    this.reset();
  }

  reset() {
    this.skillWait = this.touchWait = this.pokeWait = this.trapBuffer = this.cutTime = 0;
    this.pendingTouch = null;
    this.carryPivot=null;
    this.pivotCooldown=0;
    this.cutCredited = false;
    this.consumedStep = -1;
    this.cutAxis.set(0, 0, 0);
  }

  beginPossession() {
    this.consumedStep=this.player.visual.motion?.dribbleStep ?? -1;
    this.carryPivot=null;
  }

  get isBallInVolleyRange() {
    const ball = this.ball;
    return (!ball.owner || ball.owner === this.player) && ball.position.y > .72
      && ball.position.y <= 2.72 && ball.distanceTo(this.player) <= this.settings.volleyRadius;
  }
  get isFirstTimeRange() {
    const b = this.ball, p = this.player;
    return b.mayCollect(p) && b.position.y <= .72 && b.distanceTo(p) < 1.12 && b.velocity.lengthSq()>7;
  }

  travelDirection(backup) {
    const flat = this.player.velocity.clone().setY(0);
    return flat.lengthSq() > .8 ? flat.normalize() : backup.clone();
  }

  steerTouch(direction,turn) {
    const p=this.player;
    if (this.pivotCooldown || this.pendingTouch || p.kicks?.charge || p.kicks?.pending || p.movement.shielding ||
      this.ball.trapTime || this.ball.position.y>this.ball.radius+.10 || this.ball.distanceTo(p)>1.02) return;
    const foot=turn>0 ? 'right' : 'left';
    p.visual.kick?.(direction,p.facing,'carry-cut',foot);
    this.carryPivot={direction:direction.clone().setY(0).normalize(),age:0};
    this.pivotCooldown=.34;
  }

  applyTether(dt, arena, game) {
    const { clamp } = window.THREE.MathUtils;
    const p = this.player;
    const ball = this.ball;
    const s = this.settings;
    const distance = ball.distanceTo(p);
    if (distance > s.possessionReach || (ball.position.y > 1.02 && !ball.trapTime)) ball.controlLoss += dt;
    else ball.controlLoss = Math.max(0, ball.controlLoss - dt * 2);
    if (ball.controlLoss > .13 || distance > s.possessionReach + 1.15) {
      p.movement.endShield();
      ball.owner = null;
      ball.touchSerial++;
      ball.releasedBy = p;
      ball.releaseKind = null;
      ball.pickupDelay = .16;
      return;
    }
    const speed=Math.hypot(p.velocity.x,p.velocity.z);
    const pace=clamp(speed/9,0,1);
    const heading=this.heading.set(Math.sin(p.facing),0,Math.cos(p.facing));
    if (speed>.9) heading.lerp(this.damping.copy(p.velocity).setY(0).divideScalar(speed),pace*.32).normalize();
    const {motion}=p.visual;
    const trap=ball.trapTime>0;
    const pivot=this.carryPivot;
    const normal=!trap && !this.pendingTouch && !pivot && !p.kicks?.charge && !p.kicks?.pending;
    const rhythm=normal && motion ? motion.run*motion.dribble : 0;
    const nextSide=motion?.dribbleStep%2 ? 1 : -1;
    const lateral=nextSide*rhythm*(p.movement.shielding ? .17 : .285);
    const scoop = this.pendingTouch?.kind === 'flick' ? .13 : 0;
    const lane=Math.max(.32,s.tetherDistance+pace*(p.movement.sprinting ? .27 : .095)-scoop-(p.movement.shielding ? .13 : 0));
    const target=this.target.copy(p.position).addScaledVector(heading,lane);
    target.x+=heading.z*lateral;
    target.z-=heading.x*lateral;
    target.addScaledVector(this.cutAxis, this.cutTime / s.cutDuration * .48);
    target.x = clamp(target.x, -arena.halfWidth + ball.radius, arena.halfWidth - ball.radius);
    target.z = clamp(target.z, -arena.halfLength + ball.radius, arena.halfLength - ball.radius);
    if (pivot) {
      pivot.age+=dt;
      if (trap || this.pendingTouch || p.kicks?.charge || p.kicks?.pending) this.carryPivot=null;
      else if (pivot.age>=ATHLETIC_ACTIONS['carry-cut'].contact) {
        ball.velocity.lerp(p.velocity,.36).addScaledVector(pivot.direction,1.68);
        ball.velocity.y=Math.max(ball.velocity.y,.61);
        game.audio.hit('tap',Math.max(2,speed*.70));
        this.carryPivot=null;
      }
    } else if (normal && motion?.contactFoot && this.consumedStep!==motion.dribbleStep && ball.position.y<ball.radius+.075 && distance<lane+.30) {
      const side=motion.contactFoot;
      const ankle=motion.feet[side>0 ? 0 : 1].target;
      const dx=ball.position.x-p.position.x,dz=ball.position.z-p.position.z;
      const sin=Math.sin(p.facing),cos=Math.cos(p.facing);
      const across=dx*cos-dz*sin, ahead=dx*sin+dz*cos;
      this.consumedStep=motion.dribbleStep;
      if (Math.hypot(across-ankle.x,ahead-ankle.z-.145)<.29) {
        const sideways=(p.movement.shielding ? 1.35 : 2.67)*side;
        ball.velocity.x-=cos*sideways;
        ball.velocity.z+=sin*sideways;
        ball.velocity.addScaledVector(heading,.72+pace*.45);
        ball.velocity.y=Math.max(ball.velocity.y,.76+pace*.25);
        game.audio.hit('tap',Math.max(2,speed*.65));
      }
    }
    const spring = target.sub(ball.position).setY(0).multiplyScalar(s.tetherStiffness);
    const damping = this.damping.copy(p.velocity).sub(ball.velocity).setY(0).multiplyScalar(s.tetherDamping * (trap ? 2.8 : 1));
    const acceleration = spring.add(damping).clampLength(0, s.maxTetherAcceleration * (trap ? 3.4 : 1));
    ball.velocity.addScaledVector(acceleration, dt);
    if (trap) {
      // A fast reception loses momentum over several steps; an aerial touch is cushioned toward the turf.
      const height = Math.max(0, ball.position.y - ball.radius);
      ball.velocity.y += (-Math.min(8, height * 8) - ball.velocity.y) * (1 - Math.exp(-19 * dt));
    } else if (ball.position.y < ball.radius+.10 && ball.velocity.y > 0) {
      ball.velocity.y *= Math.exp(-3.4*dt);
    }
  }

  tryCollect(trap = false, manual = false) {
    const ball = this.ball;
    const p = this.player;
    const s = this.settings;
    if (!ball.mayCollect(p)) return false;
    const radius = trap ? s.trapRadius : p.isKeeper ? 1.1 : p.movement.jockeying ? s.jockeyRadius : s.collectRadius;
    const height = trap ? s.trapHeight : p.isKeeper ? 1.29 : p.movement.jockeying ? .82 : .57;
    const relativeSpeed = ball.velocity.clone().sub(p.velocity).length();
    if (ball.distanceTo(p) > radius || ball.position.y > height || (!trap && !p.isKeeper && relativeSpeed > (p.movement.jockeying ? 15 : 8.8))) return false;
    const intercept = ball.releasedBy && ball.releasedBy.team!==p.team && relativeSpeed>2;
    ball.claim(p, trap ? s.trapDuration : p.movement.jockeying || p.isKeeper ? .12 : 0);
    if (trap) p.visual.flow?.signal('trap');
    if (intercept && !manual && !p.movement.sliding) this.receive(ball.position.clone().sub(p.position),true);
    return true;
  }

  receive(offset, intercept, redirect = false) {
    const p = this.player, forward = p.forward();
    const across = forward.z*offset.x-forward.x*offset.z;
    const foot = across < 0 ? 'right' : 'left';
    const pose = offset.y>.90 ? 'chest-trap' : offset.dot(forward)<-.21 ? 'heel-trap' :
      redirect && Math.abs(across)>.26 ? 'side-trap' : intercept ? 'intercept' : 'tap';
    const direction = pose==='side-trap' ? offset.set(forward.z*Math.sign(across),0,-forward.x*Math.sign(across)) :
      pose==='intercept' && offset.lengthSq()>.01 ? offset.normalize() : forward;
    p.visual.kick?.(direction,p.facing,pose,foot);
    return {pose,direction};
  }

  advance(dt, game) {
    this.skillWait = Math.max(0, this.skillWait - dt);
    this.touchWait = Math.max(0, this.touchWait - dt);
    this.pokeWait = Math.max(0, this.pokeWait - dt);
    this.pivotCooldown=Math.max(0,this.pivotCooldown-dt);
    if (this.cutTime > 0 && this.cutTime <= dt && this.ball.owner === this.player && !this.cutCredited) {
      this.ball.stats?.skill(this.player); this.cutCredited = true;
    }
    this.cutTime = Math.max(0,this.cutTime-dt);
    this.trapBuffer = Math.max(0, this.trapBuffer - dt);
    const pending = this.pendingTouch;
    if (!pending) return;
    if (this.ball.owner !== this.player) {
      this.player.visual.cancelKick(pending.kind);
      this.pendingTouch = null;
      return;
    }
    pending.time += dt;
    if (pending.time >= ATHLETIC_ACTIONS[pending.kind].contact) {
      this.pendingTouch = null;
      this.contact(pending, game);
    }
  }

  update(dt, input, game, hadBall = this.ball.owner === this.player) {
    this.advance(dt, game);
    const ball = this.ball;
    const p = this.player;
    const s = this.settings;
    if (input.tap('touch') && !this.touchWait) {
      if (hadBall) {
        const steer = input.getMovement();
        const aim = Math.abs(steer.x) > .22 ? this.travelDirection(game.camera.forward).addScaledVector(game.camera.right,steer.x*.75).normalize() : this.travelDirection(game.camera.forward);
        this.push(aim,game,input.down('aimUp') ? (input.down('sprint') ? 2 : 1) : 0);
      }
      else this.trapBuffer = s.trapWindow;
    }
    if (hadBall && input.tap('skill')) {
      const lateral = input.getMovement().x;
      const right = Math.abs(lateral) > .37 ? game.camera.right.clone().multiplyScalar(Math.sign(lateral)) : null;
      this.skill(this.travelDirection(game.camera.forward), right, game);
    }
    if (!hadBall && ball.owner !== p && input.tap('guard') && !this.pokeWait && p.movement.spendDrive(DRIVE_COST.poke,game)) {
      const facing = p.forward();
      p.visual.kick(facing, p.facing, 'poke');
      ball.tryTackle(p, 1.15, game, facing);
      this.pokeWait = .42;
    }
    const arrival = this.trapBuffer && ball.position.clone().sub(p.position);
    const impact = this.trapBuffer ? ball.velocity.clone().sub(p.velocity).length() : 0;
    const opposingDelivery = ball.releasedBy && ball.releasedBy.team!==p.team;
    if (this.trapBuffer && this.tryCollect(true,true)) {
      this.trapBuffer = 0;
      this.touchWait = s.pushCooldown;
      const {pose,direction} = this.receive(arrival,opposingDelivery,true);
      if (pose === 'side-trap') ball.velocity.set(direction.x*4.2,.14,direction.z*4.2);
      game.audio.hit('tap',Math.max(2,impact));
      game.toast(({ 'chest-trap':'CHEST TRAP','heel-trap':'HEEL TRAP','side-trap':'SIDE TOUCH',tap:'INTERCEPT',intercept:'INTERCEPT' })[pose]);
    }
    const finishing = p.kicks?.reboundBuffer>0 ||
      (input.tap('finish') && (this.isBallInVolleyRange || this.isFirstTimeRange)) ||
      ((input.tap('shoot') || input.tap('finish')) && p.kicks?.reboundStrike?.(game));
    if (!finishing && !p.kicks.pending) this.tryCollect();
  }

  push(direction, game, loft = 0) {
    const p = this.player;
    const s = this.settings;
    if (p.movement.isStunned || this.pendingTouch || p.kicks?.pending || p.kicks?.charge || this.touchWait || this.ball.owner !== p || this.ball.distanceTo(p) > s.possessionReach) return false;
    if (!p.movement.spendDrive(DRIVE_COST.push,game)) return false;
    this.queueTouch('push', direction,null,loft);
    this.touchWait = s.pushCooldown;
    if (p === game.player) game.toast(loft === 2 ? 'HIGH KNOCK-ON' : loft ? 'SHORT LOB TOUCH' : 'PUSH TOUCH');
    return true;
  }

  skill(direction, lateral, game) {
    const ball = this.ball;
    const p = this.player;
    const s = this.settings;
    if (p.movement.isStunned || this.pendingTouch || p.kicks?.pending || p.kicks?.charge || this.skillWait || ball.owner !== p || ball.position.y >= .78 || ball.distanceTo(p) >= 1.55) return false;
    if (!p.movement.spendDrive(lateral ? DRIVE_COST.cut : DRIVE_COST.flick,game)) return false;
    this.skillWait = s.skillCooldown;
    this.queueTouch(lateral ? 'cut' : 'flick', direction, lateral);
    if (p === game.player) game.toast(lateral ? 'LATERAL CUT' : 'RAINBOW FLICK');
    return true;
  }

  queueTouch(kind,direction,lateral = null,loft = 0) {
    const p = this.player;
    const aim = lateral ?? direction;
    const side = Math.cos(p.facing)*aim.x - Math.sin(p.facing)*aim.z;
    const x=this.ball.position.x-p.position.x,z=this.ball.position.z-p.position.z;
    const nearFoot=Math.cos(p.facing)*x-Math.sin(p.facing)*z;
    const foot=kind==='cut' ? (side>0 ? 'right' : 'left') : kind==='push' && Math.abs(nearFoot)>.07 ?
      (nearFoot>0 ? 'left' : 'right') : (p.visual.motion?.dribbleStep%2 ? 'left' : 'right');
    this.carryPivot=null;
    p.visual.kick(aim,p.facing,loft ? 'lob' : kind,foot);
    if (loft) p.visual.triggerAura?.();
    this.pendingTouch = {kind,direction:direction.clone(),lateral:lateral?.clone(),loft,time:0};
  }

  contact({kind,direction,lateral,loft},game) {
    const p = this.player, ball = this.ball, s = this.settings;
    if (kind === 'push') {
      const breakaway = p.movement.sprinting && !loft;
      const speed = s.pushForce+(breakaway ? 4.65 : .8)*Math.min(1,p.velocity.length()/7.6);
      ball.release(p,direction,speed*(loft ? .79 : 1),loft === 2 ? 6.55 : loft ? 4.05 : .12,
        {lock:loft ? .32 : breakaway ? .56 : .24,drag:breakaway ? 1.42 : s.pushDrag,kind:loft ? 'push-lob' : kind});
      game.audio.hit(loft ? 'lob' : 'pass',ball.velocity.length(),.15);
      return;
    }
    if (lateral) {
      this.cutAxis.copy(lateral);
      this.cutTime = s.cutDuration;
      this.cutCredited = false;
      ball.velocity.addScaledVector(this.cutAxis, s.cutSpeed);
      p.movement.nudge(this.cutAxis, s.cutSpeed);
    } else {
      const height = Math.max(.1, s.rainbowHeight - ball.position.y);
      const lift = Math.sqrt(2 * BALL_PHYSICS.gravity * height);
      ball.release(p, direction, s.rainbowForwardSpeed, lift, { lock:s.rainbowLock, kind });
    }
    game.audio.hit(lateral ? 'cut' : 'flick',ball.velocity.length());
  }
}

class PlayerKicks {
  constructor(player, ball) {
    this.player = player;
    this.ball = ball;
    this.reset();
  }
  reset() { this.charge = null; this.pending = null; this.cooldown = 0; this.lastKind = ''; this.reboundBuffer = 0; }
  advance(dt, game) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const pending = this.pending;
    if (!pending) return;
    pending.time += dt;
    if (!pending.aerial && this.ball.owner !== this.player) {
      this.pending = null;
      this.player.visual.cancelKick(pending.pose);
      return;
    }
    if (pending.time < ATHLETIC_ACTIONS[pending.pose].contact) return;
    this.pending = null;
    const b = this.ball, p = this.player;
    const reachable = pending.aerial
      ? (!b.owner || b.owner === p) && b.distanceTo(p) <= 2.06 && b.position.y >= .55 && b.position.y <= 2.88
      : b.owner === p && b.distanceTo(p) <= p.ballControl.settings.possessionReach+.13 && b.position.y < .8;
    if (reachable) {
      this.commitStrike(pending.key,pending.power,game,pending.kind,pending.options,pending.direction);
    } else p.visual.cancelKick(pending.pose);
  }

  update(dt, input, game, hadBall = this.ball.owner === this.player) {
    const p = this.player;
    const ball = this.ball;
    this.advance(dt,game);
    this.reboundBuffer = Math.max(0,this.reboundBuffer-dt);
    const press = input.tap('shoot') || input.tap('finish');
    if (!ball.owner && (press || this.reboundBuffer)) {
      const context = this.reboundStrike(game);
      if (context && press) this.reboundBuffer = .36;
      if (context && this.reboundBuffer && !this.cooldown && this.readyForRebound(context.kind)) {
        this.reboundBuffer = 0;
        this.strike('i',context.kind==='first' ? .67 : .79,game,context.kind,{direction:context.direction,rebound:true});
        return;
      }
      if (context && this.reboundBuffer) return;
    }
    if (this.charge && (ball.owner !== p || this.charge.inputReset !== input.resetCount)) this.charge = null;
    const immediate = input.tap('finish') || (p.isBallInVolleyRange && input.tap('shoot'));
    if (immediate && p.isBallInVolleyRange && !this.cooldown) {
      this.charge = null;
      this.strike('i', .7, game, this.aerialKind());
      return;
    }
    if (input.tap('finish') && p.ballControl.isFirstTimeRange && !this.cooldown) {
      this.strike('i',.49,game,'first');
      return;
    }
    if (!this.charge && !this.cooldown && hadBall && ball.owner === p) {
      const key = input.tap('shoot') ? 'i' : input.tap('pass') ? 'l' : null;
      if (key) this.charge = { key,time:0,inputReset:input.resetCount,foot:this.footFor(this.aim(key,game)) };
    }
    if (!this.charge) return;
    const { key } = this.charge;
    if (input.down(key === 'i' ? 'shoot' : 'pass')) this.charge.time = Math.min(KICK_MODES[key].duration, this.charge.time + dt);
    else {
      const kind = key === 'i' ? this.shotType(game.camera) : this.charge.time >= LOB_THRESHOLD ? 'lob' : 'pass';
      if (ball.distanceTo(p) <= p.ballControl.settings.possessionReach + .13) {
        this.strike(key,this.power,game,kind,{foot:this.charge.foot});
      }
      this.charge = null;
    }
  }

  get power() {
    return this.charge ? this.charge.time / KICK_MODES[this.charge.key].duration : 0;
  }

  get label() {
    if (!this.charge) return '';
    return this.charge.key === 'l' && this.charge.time >= LOB_THRESHOLD ? 'LOB PASS' : KICK_MODES[this.charge.key].name;
  }
  shotType(camera) {
    if (camera.aimElevation > .30 && this.power < .84) return 'chip';
    if (camera.aimElevation < -.29 && this.power < .68) return 'finesse';
    return 'shot';
  }

  aim(key, game) { return game.camera.aimDirection.clone(); }

  reboundStrike(game) {
    const {ball,player:p} = this;
    const gap = ball.distanceTo(p);
    if (ball.owner || !ball.reboundTime || ball.position.y > 3.3 || gap>6.8) return null;
    if (gap>2.05) {
      const landing = forecastBall(ball,game.arena,.95).marks.find(mark=>mark.kind==='turf')?.point;
      if (!landing || Math.hypot(landing.x-p.position.x,landing.z-p.position.z)>REBOUND_STRIKE_RADIUS) return null;
    }
    const end = p.team==='blue' ? 1 : -1;
    const target = new window.THREE.Vector3(0,0,end*game.arena.halfLength);
    const toGoal = target.clone().sub(p.position).setY(0).normalize();
    const facing = p.forward().dot(toGoal);
    const pace = p.velocity.length();
    const travel = pace>.6 ? p.velocity.dot(toGoal)/pace : facing;
    const height = ball.position.y;
    const kind = height<.74 ? 'first' : height>=1.19 && height<=2.28 && facing<.32 ? 'bicycle' :
      height<1.85 && pace>2 && Math.abs(travel)<.67 ? 'scissor' : this.aerialKind();
    const aimed = game.camera.aimDirection.clone().setY(0).normalize();
    const {clamp} = window.THREE.MathUtils;
    const centerRay = target.clone().sub(ball.position).setY(0).normalize();
    if (aimed.dot(centerRay)>.28 && aimed.z*end>.07) {
      const distance = (target.z-ball.position.z)/aimed.z;
      target.x = clamp(ball.position.x+aimed.x*distance,-game.arena.goalHalfWidth+.36,game.arena.goalHalfWidth-.36);
    } else target.x = clamp(-ball.position.x*.34,-1.65,1.65);
    const direction = target.sub(ball.position).setY(0).normalize();
    return {kind,direction:direction.lengthSq() ? direction : centerRay};
  }

  readyForRebound(kind) {
    const {ball,player:p} = this;
    const gap=ball.distanceTo(p);
    if (kind==='first') return gap<=1.5;
    if (gap>REBOUND_STRIKE_RADIUS) return false;
    const windup=ATHLETIC_ACTIONS[kind].contact;
    const intercept=ball.position.clone().sub(p.position).addScaledVector(ball.velocity.clone().sub(p.velocity),windup);
    const height=intercept.y-BALL_PHYSICS.gravity*windup*windup*.5;
    return height>=.54 && height<=2.9 && Math.hypot(intercept.x,intercept.z)<=2.02;
  }

  aerialKind() {
    const ball = this.ball, p = this.player;
    const offset = ball.position.clone().sub(p.position);
    const along = offset.dot(p.forward()), side = Math.cos(p.facing)*offset.x-Math.sin(p.facing)*offset.z;
    if (ball.position.y > 1.23 && ball.position.y < 2.07 && along < -.24) return 'bicycle';
    if (ball.position.y > 1.42 && along > .68 && p.velocity.lengthSq() > 16 && ball.velocity.y < 1.3) return 'dive-header';
    if (ball.position.y < 1.9 && Math.abs(side) > .41) return 'scissor';
    return ball.position.y > 1.72 ? 'header' : 'volley';
  }

  strike(key, power, game, kind, options = {}) {
    if (this.player.movement.isStunned || this.cooldown > 0 || this.pending || this.player.ballControl.pendingTouch) return false;
    const aerial = AERIAL_KICKS.includes(kind);
    if (!aerial && kind !== 'first' && this.ball.owner !== this.player) return false;
    const cost = this.driveCost(key,kind);
    if (!this.player.movement.spendDrive(cost,game)) return false;
    const direction = options.direction ?? this.aim(key, game);
    if (kind !== 'first') {
      const p = this.player;
      const pose = ATHLETIC_ACTIONS[kind] ? kind : 'shot';
      this.pending = { key, power, kind, pose, aerial, options, direction:direction.clone(), time:0 };
      this.cooldown = .30;
      p.visual.kick(direction,p.facing,pose,options.foot ?? this.footFor(direction),this.ball.position.y,power);
      return true;
    }
    return this.commitStrike(key,power,game,kind,options,direction);
  }

  driveCost(key,kind) {
    const aerial=AERIAL_KICKS.includes(kind);
    if (!this.ball.owner && this.ball.reboundTime>0 && (aerial || kind==='first')) {
      return aerial ? DRIVE_COST.backboardVolley : DRIVE_COST.backboardShot;
    }
    return aerial ? DRIVE_COST.volley : key==='i' ? DRIVE_COST.shot : kind==='lob' ? DRIVE_COST.lob : DRIVE_COST.pass;
  }

  footFor(direction) {
    const p = this.player;
    const lateral = p.velocity.x * direction.z - p.velocity.z * direction.x;
    return lateral < -.3 || (Math.abs(lateral)<.3 && p.forward().x*direction.z-p.forward().z*direction.x < 0) ? 'left' : 'right';
  }

  commitStrike(key, power, game, kind, options, direction) {
    const { clamp, lerp } = window.THREE.MathUtils;
    const p = this.player;
    const mode = KICK_MODES[key];
    const lateral = p.velocity.x * direction.z - p.velocity.z * direction.x;
    const human = p === game.player;
    let spin = options.spin ?? (key === 'i' ? clamp(game.camera.turnRate * 4.2 + lateral * 1.15, -27, 27) : 0);
    const elevation = human ? game.camera.aimElevation : 0;
    let speed = lerp(mode.minSpeed, mode.maxSpeed, power);
    let lift = .14;
    if (kind === 'shot') lift = Math.max(.4, lerp(1.8, 5.05, power) + elevation * 3.2);
    if (kind === 'first') lift = 1.43;
    if (kind === 'chip') { speed = lerp(9.9,15.1,power); lift = lerp(6.15,8.32,power); spin *= .28; }
    if (kind === 'finesse') {
      speed = lerp(13.4,20.9,power);
      lift = 3.0;
      if (options.spin === undefined) spin = Math.sign(spin || lateral || 1)*23;
    }
    if (kind === 'lob') lift = lerp(6.55, 8.45, power);
    const aerial = AERIAL_KICKS.includes(kind);
    if (aerial) {
      speed = kind.includes('header') ? 19 : kind === 'bicycle' ? 24 : 22.4;
      lift = kind.includes('header') ? -.35 : 1.25;
      lift += elevation * 3.4;
    }
    this.ball.release(p, direction, speed, lift, { spin, lock:.35, kind, topspin:kind==='bicycle' ? 14 : 0 });
    this.lastKind = kind;
    if (kind === 'first') p.visual.kick(direction,p.facing,options.rebound ? 'half-volley' : 'quick-shot',this.footFor(direction));
    this.cooldown = aerial ? Math.max(this.cooldown,.20) : .30;
    const sound = aerial ? 'volley' : kind === 'pass' || kind === 'lob' ? kind : 'shot';
    game.audio.hit(sound,this.ball.velocity.length(),power,spin);
    if (key==='i') p.visual.flow?.signal(aerial ? 'volley' : 'shot',power);
    if (human) game.toast(({ shot:'SHOT',first:options.rebound ? 'HALF-VOLLEY' : 'FIRST-TIME SHOT',chip:'CHIP',finesse:'FINESSE SHOT',pass:'DRIVEN PASS',lob:'LOB PASS',volley:'VOLLEY',header:'HEADER',bicycle:'BICYCLE KICK',scissor:'SCISSOR VOLLEY','dive-header':'DIVING HEADER' })[kind]);
    return true;
  }
}
