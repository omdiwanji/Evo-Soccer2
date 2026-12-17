/* The orbit and arm are eased; the optical axis always intersects the player's center. */
const ACTION_CAMERA_DEFAULTS = Object.freeze({ distance:6.2,height:4,pitch:19,stiffness:10,turnStiffness:6 });
const ACTION_CAMERA_RANGES = Object.freeze({
  distance: [4, 10], height: [2.3, 6], pitch: [5, 32], stiffness: [6, 22], turnStiffness: [3, 17]
});

class ActionCamera {
  constructor(camera, options = {}) {
    const { Vector3, Quaternion } = window.THREE;
    this.camera = camera;
    this.settings = { ...ACTION_CAMERA_DEFAULTS };
    this.configure(options);
    this.forward = new Vector3(0, 0, 1);
    this.right = new Vector3(-1, 0, 0);
    this.aimDirection = new Vector3(0, 0, 1);
    this.up = new Vector3(0, 1, 0);
    this.heading = new Quaternion();
    this.wantedHeading = new Quaternion();
    this.tracked = new Vector3();
    this.trackingVelocity = new Vector3();
    this.center = new Vector3();
    this.boom = { value:this.settings.distance,velocity:0 };
    this.lift = { value:this.settings.height,velocity:0 };
    this.turnRate = this.aimElevation = 0;
    this.reverseTime = 0;
    this.turnSide = 1;
    this.collisionRadius = .4;
  }

  configure(options) {
    for (const [key, [min, max]] of Object.entries(ACTION_CAMERA_RANGES)) {
      if (Number.isFinite(options?.[key])) this.settings[key] = window.THREE.MathUtils.clamp(options[key], min, max);
    }
  }

  reset(subject, arena) {
    this.heading.setFromAxisAngle(this.up, subject.facing);
    this.forward.set(0, 0, 1).applyQuaternion(this.heading);
    this.aimElevation = this.turnRate = this.reverseTime = 0;
    this.turnSide = 1;
    this.tracked.copy(subject.position);
    this.trackingVelocity.set(0, 0, 0);
    this.update(0, subject, arena, {}, true);
  }

  movementVector(right, forward) {
    return this.forward.clone().multiplyScalar(forward).addScaledVector(this.right, right);
  }

  updateHeading(dt, subject, aim) {
    const { damp, clamp } = window.THREE.MathUtils;
    const speed = Math.hypot(subject.velocity.x, subject.velocity.z);
    const original = Math.atan2(this.forward.x, this.forward.z);
    const reversing = subject.movement?.backing && subject.velocity.dot(this.forward) < -.45;
    this.reverseTime = reversing ? this.reverseTime + dt : 0;
    if (speed > .36 && (!reversing || this.reverseTime > .43)) {
      const travel = Math.atan2(subject.velocity.x, subject.velocity.z);
      let delta = Math.atan2(Math.sin(travel - original), Math.cos(travel - original));
      if (Math.abs(delta) > Math.PI - .075) delta = this.turnSide * (Math.PI - .035);
      else if (Math.abs(delta) > .075) this.turnSide = Math.sign(delta);
      this.wantedHeading.setFromAxisAngle(this.up, original + delta);
      const blend = Math.min(1 - Math.exp(-this.settings.turnStiffness * dt), 2.9 * dt / Math.max(.001, Math.abs(delta)));
      this.heading.slerp(this.wantedHeading, blend);
      this.forward.set(0, 0, 1).applyQuaternion(this.heading);
    }
    this.right.set(-this.forward.z, 0, this.forward.x);
    this.aimElevation = damp(this.aimElevation, (aim.y ?? 0) * .43, 14, dt);
    this.aimDirection.copy(this.forward);
    const yaw = Math.atan2(this.forward.x, this.forward.z);
    const delta = Math.atan2(Math.sin(yaw - original), Math.cos(yaw - original));
    if (dt > 0) this.turnRate = damp(this.turnRate, clamp(delta / dt, -5, 5), 11, dt);
  }

  // Sweep a sphere along the spring arm against the rectangular arena walls and floor.
  sweep(anchor, end, arena) {
    const { clamp } = window.THREE.MathUtils;
    const x = arena.halfWidth - this.collisionRadius;
    const z = arena.halfLength - this.collisionRadius;
    const floor = (arena.floorY ?? 0) + this.collisionRadius;
    const delta = end.clone().sub(anchor);
    let fraction = 1;
    if (end.x > x) fraction = Math.min(fraction, (x - anchor.x) / delta.x);
    if (end.x < -x) fraction = Math.min(fraction, (-x - anchor.x) / delta.x);
    if (end.z > z) fraction = Math.min(fraction, (z - anchor.z) / delta.z);
    if (end.z < -z) fraction = Math.min(fraction, (-z - anchor.z) / delta.z);
    if (end.y < floor) fraction = Math.min(fraction, (floor - anchor.y) / delta.y);
    fraction = clamp(fraction, 0, 1);
    const point = anchor.clone().addScaledVector(delta, fraction);
    if (arena.roundCorner?.(point.clone(), this.collisionRadius)) {
      // Shorten along the ray instead of projecting sideways at a rounded corner.
      let min = 0, max = fraction;
      for (let i = 0; i < 14; i++) {
        const t = (min + max) * .5;
        point.copy(anchor).addScaledVector(delta, t);
        if (arena.roundCorner(point, this.collisionRadius)) max = t;
        else min = t;
      }
      fraction = min;
      point.copy(anchor).addScaledVector(delta, fraction);
    }
    return { point, fraction };
  }

  track(target, dt) {
    const stiffness = this.settings.stiffness;
    const displacement = this.tracked.clone().sub(target);
    const impulse = this.trackingVelocity.clone().addScaledVector(displacement, stiffness).multiplyScalar(dt);
    const decay = Math.exp(-stiffness * dt);
    this.trackingVelocity.addScaledVector(impulse, -stiffness).multiplyScalar(decay);
    this.tracked.copy(displacement.add(impulse).multiplyScalar(decay).add(target));
  }

  spring(channel, target, dt, snap) {
    if (snap) { channel.value = target; channel.velocity = 0; return; }
    const frequency = this.settings.stiffness;
    const gap = channel.value - target;
    const impulse = (channel.velocity + frequency * gap) * dt;
    const decay = Math.exp(-frequency * dt);
    channel.velocity = (channel.velocity - frequency * impulse) * decay;
    channel.value = target + (gap + impulse) * decay;
  }

  update(dt, subject, arena, aim = {}, snap = false) {
    const { clamp, damp, degToRad, smoothstep } = window.THREE.MathUtils;
    this.updateHeading(dt, subject, aim);
    this.track(subject.position, dt);
    this.center.copy(subject.position).addScaledVector(this.up, 1.18);
    // Project follow lag onto the boom axis. Lateral lag is zero even through a hard cut.
    const lag = clamp(subject.position.clone().sub(this.tracked).dot(this.forward) * .42, -.32, .62);
    const reach = this.settings.distance + lag;
    const end = this.center.clone().addScaledVector(this.forward, -reach);
    const safe = this.sweep(this.center, end, arena).fraction * reach;
    this.spring(this.boom, safe, dt, snap);
    if (this.boom.value > safe) { this.boom.value = safe; this.boom.velocity = Math.min(0, this.boom.velocity); }
    const nearWall = 1 - smoothstep(this.boom.value, .4, 3.7);
    const pitchTrim = this.settings.distance * (Math.tan(degToRad(this.settings.pitch)) - Math.tan(degToRad(19)));
    this.spring(this.lift, Math.max(2.05, this.settings.height + pitchTrim) + nearWall * .54, dt, snap);
    this.camera.position.copy(subject.position).addScaledVector(this.forward, -Math.max(.01, this.boom.value));
    this.camera.position.y += this.lift.value;
    this.camera.lookAt(this.center);
    const speed = Math.hypot(subject.velocity.x, subject.velocity.z);
    const fov = 59 + 7 * smoothstep(speed, 5.6, 9.1) + nearWall * 17;
    this.camera.fov = snap ? fov : damp(this.camera.fov, fov, 7, dt);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
}
