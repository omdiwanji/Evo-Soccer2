/* Camera-relative locomotion for the kinematic player body. Distances are in arena units. */
const PLAYER_MOVEMENT_DEFAULTS = Object.freeze({
  runSpeed: 5.9, sprintSpeed: 9.1, carrierSprintFactor:.84, jockeySpeed: 4.05, shieldSpeed: 4.35,
  acceleration: 25, braking: 19, turnRate: 18, staminaDrain: DRIVE_COST.sprint,
  staminaRegen: 16, regenDelay: .48, burstCost: DRIVE_COST.burst, dashCooldown: .82,
  burstSpeed: 6.1, dashDuration: .25, slideDuration: .32, bodyRadius: .34
});
const SHIELD = Object.freeze({ duration:3, recharge:3, drivePerSecond:20 });

class PlayerMovement {
  constructor(player, settings = {}) {
    this.player = player;
    this.settings = { ...PLAYER_MOVEMENT_DEFAULTS, ...settings };
    this.cut = new window.THREE.Vector3();
    this.burstDirection = new window.THREE.Vector3();
    this.steeringForward = new window.THREE.Vector3(0, 0, 1);
    this.steeringRight = new window.THREE.Vector3(-1, 0, 0);
    this.retreatDirection = new window.THREE.Vector3();
    this.reset();
  }

  reset() {
    this.stamina = 100;
    this.exhausted = false;
    this.cooldown = this.burstRemaining = this.burstDuration = this.regenWait = 0;
    this.lean = 0;
    this.sliding = this.jockeying = this.shielding = false;
    this.shieldTime = SHIELD.duration;
    this.shieldRecharge = 0;
    this.shieldNeedsRelease = false;
    this.pressing = false;
    this.retreatRemaining = this.retreatCooldown = 0;
    this.stunTime = this.stunGrace = 0;
    this.backing = false;
    this.steeringAngle = null;
    this.cut.set(0, 0, 0);
    this.burstDirection.set(0, 0, 1);
  }

  get isStunned() { return this.stunTime > 0; }

  endShield() { this.shielding = false; }

  tickShieldRecharge(dt) {
    if (!this.shieldRecharge) return;
    this.shieldRecharge = Math.max(0,this.shieldRecharge-dt);
    if (this.shieldRecharge > .00001) return;
    this.shieldRecharge = 0;
    this.shieldTime = SHIELD.duration;
  }

  updateShield(dt, held, ownsBall) {
    this.tickShieldRecharge(dt);
    if (!held) this.shieldNeedsRelease = false;
    if (!held || !ownsBall) this.endShield();
    if (held && ownsBall && !this.shieldNeedsRelease) {
      this.shieldNeedsRelease = true;
      this.shielding = this.shieldTime > 0 && this.stamina > 0;
    }
    if (!this.shielding) return false;
    const elapsed = Math.min(dt,this.shieldTime,this.stamina/SHIELD.drivePerSecond);
    this.stamina = Math.max(0,this.stamina-elapsed*SHIELD.drivePerSecond);
    this.shieldTime -= elapsed;
    this.regenWait = this.settings.regenDelay;
    if (this.stamina <= .00001) this.stamina = 0;
    if (this.shieldTime <= .00001) {
      this.shieldTime = 0;
      this.shieldRecharge = SHIELD.recharge;
      this.endShield();
    }
    if (this.stamina === 0) {
      this.exhausted = true;
      this.endShield();
    }
    return true;
  }

  knockDown(direction) {
    if (this.isStunned || this.stunGrace > 0) return false;
    const p = this.player;
    this.stunTime = 1;
    this.stunGrace = .3;
    this.burstRemaining = this.retreatRemaining = 0;
    this.endShield();
    this.sliding = this.pressing = this.jockeying = false;
    this.steeringAngle = null;
    this.cut.set(0,0,0);
    p.velocity.set(0,0,0);
    p.kicks?.reset();
    p.ballControl?.reset();
    const side = Math.sign(direction.x*Math.cos(p.facing)-direction.z*Math.sin(p.facing)) || 1;
    p.visual.knockDown?.(side);
    return true;
  }

  tickStatus(dt) {
    const frozen = this.isStunned;
    const excess = Math.max(0,dt-this.stunTime);
    this.stunTime = Math.max(0,this.stunTime-dt);
    this.stunGrace = Math.max(0,this.stunGrace-excess);
    if (frozen) {
      this.tickShieldRecharge(dt);
      this.player.visual.animate(dt,0,0);
    }
    return frozen;
  }

  // Dodge impulses blend into the requested run velocity. Input is live throughout a dash.
  nudge(direction, speed) {
    this.cut.addScaledVector(direction, speed).clampLength(0, 6.5);
  }

  spendDrive(cost, game) {
    if (this.stamina < cost) {
      if (this.player === game.player) game.toast(`NEED ${cost} DRIVE`);
      return false;
    }
    this.stamina -= cost;
    this.regenWait = this.settings.regenDelay;
    if (this.stamina <= 0) this.exhausted = true;
    return true;
  }

  restoreDrive(amount) {
    const added = Math.min(amount, 100-this.stamina);
    this.stamina += added;
    if (this.stamina >= 20) this.exhausted = false;
    return added;
  }

  update(dt, input, ball, game, onBall = ball.owner === this.player) {
    const axes = input.getMovement();
    const moving = axes.lengthSq() > .001;
    if (!moving) this.steeringAngle = null;
    else {
      const angle = Math.atan2(axes.x, axes.y);
      const change = angle - this.steeringAngle;
      // Held lateral input steers with the rotating view. Keep straight reverse
      // anchored so holding S doesn't flip movement as the camera catches up.
      if (Math.abs(axes.x) > .03 || this.steeringAngle === null || Math.abs(Math.atan2(Math.sin(change), Math.cos(change))) > .18) {
        this.steeringAngle = angle;
        this.steeringForward.copy(game.camera.forward);
        this.steeringRight.copy(game.camera.right);
      }
    }
    this.backing = axes.y < -.35 && Math.abs(axes.x) < .65;
    const desired = this.steeringForward.clone().multiplyScalar(axes.y).addScaledVector(this.steeringRight, axes.x);
    const slide = !onBall && input.tap('shoot') && !this.player.isBallInVolleyRange && !this.player.kicks?.reboundStrike?.(game);
    const press = !onBall && !slide && input.tap('burst');
    const toward = ball.position.clone().sub(this.player.position).setY(0);
    this.updateIntent(dt, desired, {
      sprint: input.down('sprint'), jockey: !onBall && input.down('skill'), shield: input.down('guard'),
      burst: input.tap('burst') || slide, slide, press, retreat: !onBall && input.tap('pass'),
      burstDirection: !onBall && !moving && toward.lengthSq() > .12 ? toward : null, fallback: game.camera.forward
    }, ball, game);
  }

  updateIntent(dt, desired, intent, ball, game) {
    if (this.isStunned) return;
    const { MathUtils } = window.THREE;
    const player = this.player;
    const s = this.settings;
    const moving = desired.lengthSq() > .001;
    this.jockeying = Boolean(intent.jockey);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.burstRemaining = Math.max(0, this.burstRemaining - dt);
    this.regenWait = Math.max(0, this.regenWait - dt);
    this.retreatRemaining = Math.max(0, this.retreatRemaining - dt);
    this.retreatCooldown = Math.max(0, this.retreatCooldown - dt);
    if (!this.burstRemaining) this.sliding = this.pressing = false;
    if (this.stamina >= 20) this.exhausted = false;

    const burstCost = intent.press ? DRIVE_COST.press : s.burstCost;
    if (intent.burst && !this.cooldown && this.spendDrive(burstCost,game)) {
      this.sliding = Boolean(intent.slide);
      this.pressing = Boolean(intent.press);
      this.burstDuration = this.burstRemaining = this.sliding ? s.slideDuration : s.dashDuration;
      this.burstDirection.copy(intent.burstDirection ?? (moving ? desired : intent.fallback ?? player.forward())).normalize();
      this.cooldown = s.dashCooldown;
      const pose = this.sliding ? 'slide' : this.pressing ? 'press' : 'dash';
      player.visual.kick?.(this.burstDirection,player.facing,pose,player.visual.motion?.dribbleStep%2 ? 'left' : 'right');
      if (!this.sliding && !this.pressing) player.visual.flow?.signal('dash');
      if (player === game.player) game.toast(this.sliding ? 'SLIDE TACKLE' : this.pressing ? 'PRESS LUNGE' : 'BURST DASH');
    }
    if (intent.retreat && !this.retreatCooldown && !this.burstRemaining && this.spendDrive(DRIVE_COST.backstep,game)) {
      this.retreatRemaining = .22;
      this.retreatCooldown = .48;
      this.retreatDirection.copy(player.forward()).negate();
      player.visual.kick?.(player.forward(),player.facing,'backstep',player.visual.motion?.dribbleStep%2 ? 'left' : 'right');
      if (player === game.player) game.toast('BACKSTEP');
    }

    const usedShield = this.updateShield(dt,intent.shield,ball.owner === player);
    const sprinting = moving && intent.sprint && this.stamina > 0 && !this.exhausted && !this.jockeying && !usedShield && !this.sliding;
    this.sprinting = sprinting;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - s.staminaDrain * dt);
      this.regenWait = s.regenDelay;
      if (this.stamina === 0) this.exhausted = true;
    } else if (!usedShield && this.regenWait === 0) this.stamina = Math.min(100, this.stamina + s.staminaRegen * dt);

    const sprintSpeed = s.sprintSpeed*(ball.owner === player ? s.carrierSprintFactor : 1);
    const speed = this.jockeying ? s.jockeySpeed : this.shielding ? s.shieldSpeed : sprinting ? sprintSpeed : s.runSpeed;
    desired.multiplyScalar(speed);
    if (this.burstRemaining > 0) {
      const envelope = MathUtils.smoothstep(this.burstRemaining / this.burstDuration, 0, 1);
      desired.addScaledVector(this.burstDirection, s.burstSpeed * envelope);
    }
    desired.add(this.cut);
    if (this.retreatRemaining) desired.addScaledVector(this.retreatDirection, 6.25 * MathUtils.smoothstep(this.retreatRemaining, 0, .22));
    this.cut.multiplyScalar(Math.exp(-11 * dt));

    let heading = player.facing;
    if (intent.facing?.lengthSq() > .005) heading = Math.atan2(intent.facing.x, intent.facing.z);
    else if (this.jockeying) {
      const toBall = ball.position.clone().sub(player.position).setY(0);
      const facing = toBall.lengthSq() > .08 ? toBall : intent.fallback ?? player.forward();
      heading = Math.atan2(facing.x, facing.z);
    } else if (!this.retreatRemaining && desired.lengthSq() > .08) heading = Math.atan2(desired.x, desired.z);
    const slide = this.sliding ? Math.min(1, this.burstRemaining * 13) : 0;
    this.lean = MathUtils.damp(this.lean, this.jockeying ? 1 : this.shielding ? .79 : 0, 14, dt);
    this.drive(dt, desired, heading, game.arena, moving ? s.acceleration : s.braking, slide, this.lean, ball);

    if (this.sliding) ball.tryTackle(player, 1.55, game, this.burstDirection, 'slide');
    else if (this.pressing && ball.tryTackle(player, 1.25, game, this.burstDirection, 'press')) {
      player.visual.kick(this.burstDirection, player.facing, 'poke');
      this.pressing = false;
    }
  }

  drive(dt, desired, heading, arena, acceleration, slide = 0, stance = 0, ball = null) {
    const { clamp, damp } = window.THREE.MathUtils;
    const p = this.player;
    const x=p.position.x,z=p.position.z,previousFacing=p.facing;
    const turn = Math.atan2(Math.sin(heading - p.facing), Math.cos(heading - p.facing));
    p.facing += turn * (1 - Math.exp(-dt * this.settings.turnRate));
    p.velocity.x = damp(p.velocity.x, desired.x, acceleration, dt);
    p.velocity.z = damp(p.velocity.z, desired.z, acceleration, dt);
    p.position.addScaledVector(p.velocity, dt);
    this.clampToArena(arena);
    p.group.rotation.y = p.facing;
    const cos = Math.cos(p.facing), sin = Math.sin(p.facing);
    const lateralSpeed = cos*p.velocity.x - sin*p.velocity.z;
    const forwardSpeed = sin*p.velocity.x + cos*p.velocity.z;
    const gait = (stance > .5 || this.retreatRemaining > 0) && forwardSpeed < -.35 ? -1 : 1;
    const dribbling = ball?.owner === p;
    let localBall;
    if (dribbling) {
      const dx = ball.position.x - p.position.x;
      const dz = ball.position.z - p.position.z;
      localBall = { x:cos*dx - sin*dz, y:ball.position.y-p.position.y, z:sin*dx + cos*dz };
      if (Math.abs(turn)>.67 && desired.lengthSq()>4 && p.velocity.lengthSq()>3.25 && gait>0) p.ballControl?.steerTouch(desired,turn);
    }
    const kick = p.kicks;
    const charge = dribbling && kick?.charge ? { ...kick.charge, amount:kick.power } : null;
    p.visual.animate(dt,p.velocity.length(),clamp(turn,-1,1),slide,gait,stance,
      {dribbling,closeControl:this.shielding,ball:localBall,lateralSpeed,charge,sprinting:this.sprinting,
        moveX:cos*(p.position.x-x)-sin*(p.position.z-z),moveZ:sin*(p.position.x-x)+cos*(p.position.z-z),turnDelta:p.facing-previousFacing,
        stamina:this.stamina,burst:this.burstDuration && !this.sliding && !this.pressing ? this.burstRemaining/this.burstDuration : 0});
  }

  clampToArena(arena) {
    const { clamp } = window.THREE.MathUtils;
    const player = this.player;
    const margin = .65;
    const x = clamp(player.position.x, -arena.halfWidth + margin, arena.halfWidth - margin);
    const z = clamp(player.position.z, -arena.halfLength + margin, arena.halfLength - margin);
    if (x !== player.position.x && Math.sign(player.velocity.x) === Math.sign(player.position.x)) player.velocity.x = 0;
    if (z !== player.position.z && Math.sign(player.velocity.z) === Math.sign(player.position.z)) player.velocity.z = 0;
    player.position.set(x, 0, z);
    const corner = arena.roundCorner?.(player.position,margin);
    const outgoing = corner && player.velocity.dot(corner);
    if (outgoing > 0) player.velocity.addScaledVector(corner,-outgoing);
  }
}
