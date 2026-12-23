const REPLAY_INTERVAL = 1/30;
const REPLAY_WINDOW = 7;
const REPLAY_CAPACITY = Math.ceil(REPLAY_WINDOW/REPLAY_INTERVAL)+2;
const CORNER_FLAG_INSET = 1.15;
const CELEBRATION_TIME = GOAL_LIGHTING_DURATION;
const TIDAL_RUN_UP = .58;
const COLD_HERO = {distance:3.57,height:.79,aim:1.01,offset:.14,fov:39};
const COLD_RUN = {distance:15.6,start:.27,gesture:1.27};
const CAMERA_FOLLOW = 7;

function tidalCelebrationTravel(age) {
  const time = Math.min(CELEBRATION_TIME,Math.max(0,age));
  const glide = CELEBRATION_TIME-TIDAL_RUN_UP;
  const runDistance = TIDAL_RUN_UP*2/3;
  const t = Math.min(1,time/TIDAL_RUN_UP);
  const distance = time<=TIDAL_RUN_UP ? TIDAL_RUN_UP*t*t*(1-t/3) :
    runDistance-glide*Math.expm1(-1.35*(time-TIDAL_RUN_UP)/glide)/1.35;
  return distance/(runDistance-glide*Math.expm1(-1.35)/1.35);
}

function clampCinematicPoint(point, arena, margin) {
  const {clamp} = window.THREE.MathUtils;
  point.x = clamp(point.x,-arena.halfWidth+margin,arena.halfWidth-margin);
  point.z = clamp(point.z,-arena.halfLength+margin,arena.halfLength-margin);
  arena.roundCorner?.(point,margin);
  return point;
}

function egoistCameraShot(scorer,rival,view,target) {
  const {Vector3}=window.THREE;
  const behind = new Vector3().subVectors(rival,scorer).setY(0).normalize();
  const edge = new Vector3(-behind.z,0,behind.x);
  view.copy(rival).addScaledVector(behind,2.88).addScaledVector(edge,.28).setY(.54);
  target.copy(scorer).lerp(rival,.18).setY(1.02);
}

function heatCameraShot(scorer,rival,view,target) {
  const dx=rival.x-scorer.x,dz=rival.z-scorer.z;
  const scale=2.95/Math.max(.01,Math.hypot(dx,dz));
  target.copy(scorer).lerp(rival,.43).setY(1.12);
  view.copy(target).setY(1.21);
  view.x-=dz*scale;
  view.z+=dx*scale;
}

function coldCameraShot(position,yaw,view,target) {
  const {distance,height,aim,offset}=COLD_HERO;
  const x=Math.sin(yaw), z=Math.cos(yaw);
  view.set(position.x+x*distance+z*offset,position.y+height,position.z+z*distance-x*offset);
  target.set(position.x+x*.08,position.y+aim,position.z+z*.08);
}

function tidalCameraShot(position, yaw, side, view, target) {
  const x=Math.sin(yaw), z=Math.cos(yaw);
  view.set(position.x+x*3.6+z*side*2.7,position.y+3.45,position.z+z*3.6-x*side*2.7);
  target.set(position.x-x*.65,position.y+.53,position.z-z*.65);
}

class GoalReplay {
  constructor() {
    const T = window.THREE;
    this.ring = Array.from({length:REPLAY_CAPACITY},()=>({time:0,ball:new Float32Array(12),pose:null}));
    this.position = new T.Vector3();
    this.rotation = new T.Quaternion();
    this.trail = {position:new T.Vector3(),velocity:new T.Vector3(),owner:null,spinY:0};
    this.carrier = {velocity:new T.Vector3()};
    this.reset();
  }

  reset() {
    this.head = this.count = this.cursor = 0;
    this.lastSample = -Infinity;
    this.nodes = [];
    this.keepers = [];
    this.athletes = [];
    this.frames = null;
  }

  record(game, terminal = false) {
    const time = game.stats.clock;
    if (!terminal && time-this.lastSample < REPLAY_INTERVAL-1e-6) return;
    if (!this.nodes.length) {
      this.athletes = game.activePlayers();
      this.keepers = game.keeperSystem.active;
      for (const actor of [...this.athletes,...this.keepers]) this.nodes.push(actor.group,...actor.visual.replayNodes());
    }
    const frame = this.ring[this.head];
    const size = this.nodes.length*7+this.keepers.length*2;
    if (frame.pose?.length !== size) frame.pose = new Float32Array(size);
    frame.time = this.lastSample = time;
    const {ball} = game;
    ball.position.toArray(frame.ball,0);
    ball.mesh.quaternion.toArray(frame.ball,3);
    ball.velocity.toArray(frame.ball,7);
    frame.ball[10] = ball.spinY;
    frame.ball[11] = ball.owner ? ball.owner.velocity.lengthSq() : -1;
    let offset = 0;
    for (const node of this.nodes) {
      node.position.toArray(frame.pose,offset);
      node.quaternion.toArray(frame.pose,offset+3);
      offset += 7;
    }
    for (const {visual} of this.keepers) {
      frame.pose[offset++] = visual.visorTime.value;
      frame.pose[offset++] = visual.coating.value;
    }
    this.head = (this.head+1)%REPLAY_CAPACITY;
    this.count = Math.min(this.count+1,REPLAY_CAPACITY);
  }

  seal(game) {
    this.record(game,true);
    this.frames = [];
    const oldest = this.head-this.count+REPLAY_CAPACITY;
    for (let i=0;i<this.count;i++) {
      const frame = this.ring[(oldest+i)%REPLAY_CAPACITY];
      if (frame.time >= this.lastSample-REPLAY_WINDOW-1e-6) this.frames.push(frame);
    }
    this.start = this.frames[0].time;
    this.end = this.lastSample;
    this.cursor = 0;
  }

  begin() {
    for (const {visual} of this.athletes) visual.flow.reset();
    for (const {visual} of this.keepers) visual.particles.visible = false;
  }

  sample(time, ball) {
    const frames = this.frames;
    while (this.cursor+1 < frames.length && frames[this.cursor+1].time <= time) this.cursor++;
    const a = frames[this.cursor], b = frames[Math.min(this.cursor+1,frames.length-1)];
    const t = a.time === b.time ? 0 : (time-a.time)/(b.time-a.time);
    let offset = 0;
    for (const node of this.nodes) {
      node.position.fromArray(a.pose,offset).lerp(this.position.fromArray(b.pose,offset),t);
      node.quaternion.fromArray(a.pose,offset+3).slerp(this.rotation.fromArray(b.pose,offset+3),t);
      offset += 7;
    }
    const {lerp} = window.THREE.MathUtils;
    for (const {visual} of this.keepers) {
      visual.visorTime.value = lerp(a.pose[offset],b.pose[offset],t);
      offset++;
      visual.coating.value = lerp(a.pose[offset],b.pose[offset],t);
      offset++;
    }
    for (const {visual} of this.athletes) visual.syncSkin();
    for (const actor of [...this.athletes,...this.keepers]) {
      const {x,y,z,w} = actor.group.quaternion;
      actor.facing = Math.atan2(2*(x*z+w*y),1-2*(x*x+y*y));
      actor.group.rotation.set(0,actor.facing,0);
    }
    ball.position.fromArray(a.ball).lerp(this.position.fromArray(b.ball),t);
    ball.mesh.quaternion.fromArray(a.ball,3).slerp(this.rotation.fromArray(b.ball,3),t);
    const trail = this.trail;
    trail.position.copy(ball.position);
    trail.velocity.fromArray(a.ball,7).lerp(this.position.fromArray(b.ball,7),t);
    trail.spinY = lerp(a.ball[10],b.ball[10],t);
    const carrySpeed = (t < .5 ? a : b).ball[11];
    this.carrier.velocity.set(Math.sqrt(Math.max(0,carrySpeed)),0,0);
    trail.owner = carrySpeed >= 0 ? this.carrier : null;
    return trail;
  }
}

class CelebrationImpact {
  constructor(scene) {
    const T = window.THREE;
    const material = {transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending};
    this.ring = new T.Mesh(new T.RingGeometry(.91,1,48),new T.MeshBasicMaterial(material));
    this.ring.rotation.x = -Math.PI/2;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(64*3),3).setUsage(T.DynamicDrawUsage));
    this.sparks = new T.Points(geometry,new T.PointsMaterial({...material,size:.08}));
    this.sparks.frustumCulled = false;
    this.ring.renderOrder = this.sparks.renderOrder = 4;
    scene.add(this.ring,this.sparks);
    this.clear();
  }

  start(position, tint) {
    this.age = 0;
    this.ring.position.copy(position).setY(.035);
    this.sparks.position.copy(position);
    for (const effect of [this.ring,this.sparks]) {
      effect.visible = true;
      effect.material.color.setHex(tint);
    }
    this.update(0);
  }

  update(dt) {
    if (!this.ring.visible) return;
    this.age += dt;
    const t = this.age/.82;
    if (t>=1) { this.clear(); return; }
    const radius = .2+3.05*(1-(1-t)**2);
    this.ring.scale.setScalar(radius);
    this.ring.material.opacity = .84*(1-t)**1.6;
    this.sparks.material.opacity = .88*(1-t);
    const positions = this.sparks.geometry.attributes.position;
    for (let i=0;i<positions.count;i++) {
      const angle = i*2.399963;
      const reach = radius*(.24+.07*(i%11));
      positions.setXYZ(i,Math.cos(angle)*reach,.09+Math.sin(Math.PI*t)*(.22+.1*(i%13)),Math.sin(angle)*reach);
    }
    positions.needsUpdate = true;
  }

  clear() { this.ring.visible = this.sparks.visible = false; }
}

class PostGoalSequence {
  constructor(scene) {
    const {Vector3,Matrix4,Quaternion} = window.THREE;
    this.replay = new GoalReplay();
    this.impact = new CelebrationImpact(scene);
    this.accent = new CelebrationSignature(scene);
    this.view = new Vector3();
    this.target = new Vector3();
    this.up = new Vector3(0,1,0);
    this.matrix = new Matrix4();
    this.rotation = new Quaternion();
    this.roll = new Quaternion();
    this.cameraAxis = new Vector3(0,0,1);
    this.heroView=new Vector3();
    this.heroTarget=new Vector3();
    this.scorerStep=new Vector3();
    this.reset();
  }

  reset() {
    if (this.labels) for (const [label,visible] of this.labels) label.visible = visible;
    this.labels = null;
    this.stage = this.event = null;
    this.replay.reset();
    this.impact.clear();
    this.accent.clear();
  }

  start(game, team, scorer, lastTouch) {
    const {Vector3, MathUtils:{clamp}} = window.THREE;
    this.replay.seal(game);
    const strike = game.ball.lastRelease;
    const origin = game.ball.position.clone();
    const direction = strike?.direction.lengthSq() ? strike.direction.clone() : new Vector3(0,0,team==='blue' ? 1 : -1);
    const ownGoal = !scorer && lastTouch?.team !== team ? lastTouch : null;
    const explosion = (scorer === game.player || (!scorer && team === game.player.team) ? game.cosmetics.goalItem : null) ??
      {style:'burst',color:team === 'blue' ? 0x00a8ff : 0xff7789};
    this.event = {scorer,origin,direction,strike,explosion,arenaCue:game.arena.lighting.cue(explosion,team,origin)};
    this.stage = 'celebration';
    this.age = 0;
    this.emoting = false;
    this.heatHit = false;
    this.labels = game.activePlayers().map(({label})=>[label,label.visible]);
    for (const [label] of this.labels) label.visible = false;
    this.startPosition = scorer?.position.clone();
    const celebration = scorer === game.player ? game.collection.equipped('celebration') : null;
    this.pose = celebration?.pose ?? (scorer === game.player ? 0 : scorer?.heatCheck ? 8 : 2);
    this.celebrationColor = celebration?.color;
    this.rival = null;
    if (scorer && (celebration?.id === 'neon-celebration' || this.pose===8)) {
      let nearest = Infinity;
      for (const candidate of game.activePlayers()) {
        if (candidate.team === team) continue;
        const distance = scorer.position.distanceToSquared(candidate.position);
        if (distance < nearest) { nearest = distance; this.rival = candidate; }
      }
    }
    if (!scorer) this.destination = origin;
    else if (this.rival) this.destination = this.confrontationSpot(scorer,this.rival,game.arena);
    else if (this.pose===5) this.destination = this.tidalSlideSpot(scorer,game.arena);
    else if (this.pose===6) this.destination = this.coldRunSpot(scorer,origin,game.arena);
    else this.destination = this.cornerSpot(scorer,game.arena);
    this.runHeading = scorer ? this.destination.clone().sub(this.startPosition).setY(0) : direction;
    if (this.pose===5) {
      const yaw = Math.atan2(this.runHeading.x,this.runHeading.z);
      const clearance = side => {
        tidalCameraShot(this.destination,yaw,side,this.view,this.target);
        const original = this.view.clone();
        return original.distanceToSquared(clampCinematicPoint(this.view,game.arena,.64));
      };
      this.slideCameraSide = clearance(-1) < clearance(1) ? -1 : 1;
    }
    this.approachTime = scorer ? clamp(scorer.position.distanceTo(this.destination)/8,.22,this.pose===CANOPY_SALUTE.pose ? 1.87 : 2.3) : 0;
    const speed = strike?.speed ?? game.ball.velocity.length();
    game.ui.goalScorer.textContent = scorer?.name ?? (ownGoal ? `${ownGoal.name} · OWN GOAL` : `${team.toUpperCase()} TEAM`);
    game.ui.goalSpeed.textContent = speed > .1 ? `${Math.round(speed*3.6)} KM/H` : '';
    game.ui.goalTitle.textContent = `${team.toUpperCase()} GOAL`;
    game.ui.goalExtra.hidden = false;
    game.ui.hud.classList.add('is-cinematic');
    this.playGoalEffect(game);
  }

  playGoalEffect(game) {
    const {origin,explosion,arenaCue}=this.event;
    game.cosmetics.goal(origin,explosion,game.arena);
    game.arena.cueGoal(arenaCue,game.renderer);
  }

  cornerSpot(scorer, arena) {
    const {Vector3} = window.THREE;
    const x = Math.sign(scorer.position.x || 1);
    const z = Math.sign(scorer.position.z || (scorer.team === 'blue' ? 1 : -1));
    return new Vector3(x*(arena.halfWidth-CORNER_FLAG_INSET-.38),0,z*(arena.halfLength-CORNER_FLAG_INSET-.38));
  }

  coldRunSpot(scorer, origin, arena) {
    const {Vector3,MathUtils:{clamp}} = window.THREE;
    const {x,z} = scorer.position;
    // Run away from the net when there is room for the full run and the front-facing camera.
    const laneEnd = arena.halfLength-COLD_HERO.distance-1.6;
    const laneEdge = arena.halfWidth-2.1;
    let direction = -Math.sign(origin.z || (scorer.team === 'blue' ? 1 : -1));
    if (laneEnd-z*direction<COLD_RUN.distance) direction *= -1;
    return new Vector3(clamp(x,-laneEdge,laneEdge),0,z+direction*COLD_RUN.distance);
  }

  tidalSlideSpot(scorer, arena) {
    const {clamp}=window.THREE.MathUtils;
    const speed=scorer.velocity.length();
    const heading=speed>1 ? scorer.velocity.clone().setY(0).normalize() : scorer.forward();
    const reach=clamp(7.2+speed*.46,7.8,11);
    const candidate=heading.clone(), inside=heading.clone();
    for (const turn of [0,.42,-.42,.85,-.85,1.32,-1.32,1.85,-1.85,2.4,-2.4,Math.PI]) {
      candidate.copy(heading).applyAxisAngle(this.up,turn).multiplyScalar(reach).add(scorer.position);
      clampCinematicPoint(inside.copy(candidate),arena,1.15);
      if (inside.distanceToSquared(candidate)<.05) return inside;
    }
    return clampCinematicPoint(candidate.copy(scorer.position).multiplyScalar(.5),arena,1.15);
  }

  confrontationSpot(scorer, rival, arena) {
    const heading = scorer.position.clone().sub(rival.position).setY(0);
    if (heading.lengthSq()<.01) heading.copy(scorer.forward()).negate();
    heading.normalize();
    const trySide = angle => {
      const offset = heading.clone().applyAxisAngle(this.up,angle).multiplyScalar(1.8);
      return clampCinematicPoint(offset.add(rival.position),arena,.67);
    };
    let fallback = null;
    for (const angle of [0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,Math.PI]) {
      const spot = trySide(angle);
      if (spot.distanceTo(rival.position)<1.5) continue;
      fallback ??= spot;
      const shot=this.pose===8 ? heatCameraShot : egoistCameraShot;
      shot(spot,rival.position,this.view,this.target);
      const cameraInside = clampCinematicPoint(this.view.clone(),arena,.48);
      if (cameraInside.distanceToSquared(this.view)<.14) return spot;
    }
    return fallback ?? trySide(Math.PI);
  }

  face(actor, direction, dt) {
    if (direction.lengthSq() < 1e-6) return 0;
    const target = Math.atan2(direction.x,direction.z);
    const turn = Math.atan2(Math.sin(target-actor.facing),Math.cos(target-actor.facing));
    actor.facing += turn*(1-Math.exp(-15*dt));
    actor.group.rotation.y = actor.facing;
    return turn;
  }

  celebration(dt, game) {
    const {Vector3,MathUtils:{clamp,lerp,smoothstep}} = window.THREE;
    const {scorer,origin} = this.event;
    game.cosmetics.step(dt,game.ball,false);
    this.impact.update(dt);
    this.age += dt;
    const cold = scorer && this.pose===6;
    const tidal = scorer && this.pose===5;
    const approaching = this.age < (tidal ? TIDAL_RUN_UP : cold ? COLD_RUN.gesture : .24+this.approachTime);
    const heroMix = cold ? smoothstep(this.age,.47,1.12) : tidal ? smoothstep(this.age,.12,.63) : 0;
    let speed = 0, turn = 0;
    const stride = {};
    if (scorer) {
      const u = tidal ? tidalCelebrationTravel(this.age) : cold ? smoothstep(this.age,COLD_RUN.start,CELEBRATION_TIME) :
        smoothstep(this.age,.24,.24+this.approachTime);
      const next = this.startPosition.clone().lerp(this.destination,u);
      this.scorerStep.subVectors(next,scorer.position);
      speed = Math.min(10.4,this.scorerStep.length()/Math.max(dt,1e-4));
      const previousFacing = scorer.facing;
      turn = this.face(scorer,this.rival ? this.rival.position.clone().sub(next) : this.runHeading,dt);
      stride.sprinting = speed>6;
      if (cold || (tidal && approaching)) {
        const c = Math.cos(scorer.facing), s = Math.sin(scorer.facing);
        stride.moveX = c*this.scorerStep.x-s*this.scorerStep.z;
        stride.moveZ = s*this.scorerStep.x+c*this.scorerStep.z;
        stride.turnDelta = scorer.facing-previousFacing;
      }
      scorer.position.copy(next);
      if (this.rival && this.age > .24) this.face(this.rival,scorer.position.clone().sub(this.rival.position),dt);
      if (!approaching && !this.emoting) {
        this.emoting = true;
        const duration = tidal ? CELEBRATION_TIME-TIDAL_RUN_UP : this.pose===8 ? CELEBRATION_TIME-this.age+.1 : undefined;
        const knockdown=Boolean(this.rival) && this.pose!==8;
        scorer.visual.celebrate(this.pose,knockdown,tidal ? 0 : undefined,duration);
        if (cold || tidal) scorer.visual.flow.reset();
        else scorer.visual.triggerAura(CELEBRATION_TIME-this.age,knockdown ? 1.85 : 1.23,knockdown ? 'egoist' : 'goal');
        this.accent.start(this.pose,this.celebrationColor ?? scorer.visual.flow.style.color ?? 0x00a8ff,duration);
        if (knockdown) {
          this.rival.visual.stagger(1);
          this.impact.start(this.rival.position.clone().lerp(scorer.position,.27),scorer.visual.flow.style.color || 0x00a8ff);
        }
      }
    }
    if (this.pose===8 && this.emoting && this.rival && !this.heatHit && this.accent.age+dt>=HEAT_CHECK.impact) {
      this.heatHit=true;
      this.rival.visual.knockDown(1);
      this.impact.start(this.rival.position,0xff8238);
    }
    for (const actor of game.activePlayers()) {
      const motion=actor===scorer ? stride : actor===this.rival && this.heatHit ? {holdFall:true} : undefined;
      actor.visual.animate(dt,actor === scorer ? speed : 0,actor === scorer ? clamp(turn,-1,1) : 0,0,1,0,motion);
    }
    game.keeperSystem.animate(dt);
    if (scorer && this.emoting) this.accent.step(dt,scorer.position,scorer.facing,scorer.visual.group.position.z,scorer.visual,this.rival?.position);
    if (!scorer) {
      this.view.set(origin.x+5,3.3,origin.z-Math.sign(origin.z||1)*5);
      this.target.copy(origin).setY(1.1);
    } else if (this.rival && this.emoting && this.pose===8) {
      heatCameraShot(scorer.position,this.rival.position,this.view,this.target);
      const drop=smoothstep(this.accent.age,HEAT_CHECK.impact,HEAT_CHECK.impact+.38);
      this.target.y-=drop*.23;
      this.view.lerp(this.target,-.16*drop);
    } else if (this.rival && this.emoting) {
      egoistCameraShot(scorer.position,this.rival.position,this.view,this.target);
    } else {
      this.target.copy(scorer.position).setY(1.03);
      const inward = new Vector3(-Math.sign(this.destination.x||1)*4.3,1.75,-Math.sign(this.destination.z||1)*3.8);
      this.view.copy(this.target).add(inward);
      const impactBeat = 1-smoothstep(this.age,.15,.70);
      if (impactBeat > 0) {
        const goalSide = Math.sign(origin.z||1);
        this.target.lerp(origin.clone().setY(1.2),.87*impactBeat);
        this.view.lerp(new Vector3(origin.x+(origin.x>0 ? -6.3 : 6.3),3.4,origin.z-5.1*goalSide),impactBeat);
      }
      if (heroMix>0) {
        if (tidal) tidalCameraShot(scorer.position,scorer.facing,this.slideCameraSide,this.heroView,this.heroTarget);
        else coldCameraShot(scorer.position,scorer.facing,this.heroView,this.heroTarget);
        // Lead the camera by its damping time to keep the runner's framing steady.
        this.heroView.addScaledVector(this.scorerStep,1/(CAMERA_FOLLOW*Math.max(dt,1e-4)));
        this.view.lerp(this.heroView,heroMix);
        this.target.lerp(this.heroTarget,heroMix);
      } else if (this.emoting && [7,8,9].includes(this.pose)) {
        const yaw=scorer.facing;
        const seen=scorer.visual.group.position.z;
        this.target.addScaledVector(scorer.forward(),seen*.84);
        this.target.y = 1.04;
        const canopy = this.pose===CANOPY_SALUTE.pose;
        const height = canopy ? 2.06 : this.pose===7 ? 2.18 : 1.46;
        const span = canopy ? 2.8 : this.pose===7 ? 5.8 : 3.9;
        const right=new Vector3(Math.cos(yaw),0,-Math.sin(yaw));
        if (right.dot(this.target)>0) right.negate();
        this.view.copy(this.target).addScaledVector(right,span).addScaledVector(scorer.forward(),canopy ? -4.3 : 2.03).setY(height);
      }
    }
    const egoist = this.rival && this.emoting && this.pose!==8;
    const heat = this.rival && this.emoting && this.pose===8;
    this.camera(game,dt,egoist ? 39 : heat ? 41 : lerp(54,tidal ? 44 : COLD_HERO.fov,heroMix),false,egoist ? -.10 : 0);
    game.ui.goalFade.style.opacity = smoothstep(this.age,CELEBRATION_TIME-.23,CELEBRATION_TIME);
    if (this.age>=CELEBRATION_TIME) this.beginReplay(game);
  }

  beginReplay(game) {
    this.stage = 'replay';
    this.time = this.replay.start;
    this.hold = 0;
    this.fadeTime = 0;
    this.burstPlayed = false;
    this.impact.clear();
    this.accent.clear();
    this.replay.begin();
    game.arena.resetGoal();
    game.arena.grass?.reset();
    game.cosmetics.clear();
    game.ui.goalTitle.textContent = 'GOAL REPLAY';
    game.ui.skipReplay.hidden = false;
    game.ui.skipReplay.textContent = `SKIP · ${Input.label(game.input.bindings.touch)}`;
    game.ui.state.textContent = 'REPLAY';
    this.replay.sample(this.time,game.ball);
    this.cameraReplay(game,0,true);
  }

  cameraReplay(game, dt, cut = false) {
    const {Vector3,MathUtils:{smoothstep,lerp}} = window.THREE;
    const {scorer,origin,direction,strike} = this.event;
    const ball = game.ball.position;
    const end = Math.sign(origin.z || direction.z || 1);
    // The wide build-up gives way to the strike and then an inside-the-post angle.
    const through = lerp(.7,1.1,Math.abs(direction.z));
    const behind = smoothstep(this.time,(strike?.time ?? this.replay.end-1)-1.75,(strike?.time ?? this.replay.end-1)-.46);
    const line = smoothstep(this.time,this.replay.end-.96,this.replay.end-.25);
    this.target.copy(ball).setY(Math.max(.56,ball.y));
    this.view.copy(ball).add(new Vector3(origin.x>0 ? -8 : 8,5.8,-4.9*end));
    if (scorer && behind > 0) {
      const shooter = scorer.position;
      const aim = shooter.clone().lerp(ball,.66).add(new Vector3(0,.48,0));
      const chase = shooter.clone().addScaledVector(direction,-4.8)
        .add(new Vector3(-direction.z,0,direction.x).multiplyScalar(1.28)).setY(2.6);
      chase.lerp(ball.clone().addScaledVector(direction,-5.2).setY(Math.max(2.6,ball.y+.7)),smoothstep(shooter.distanceTo(ball),4,11));
      this.target.lerp(aim,behind);
      this.view.lerp(chase,behind);
    }
    const lineCam = new Vector3(origin.x+(origin.x>0 ? -1 : 1)*4.85,2.03,origin.z-end*2.7*through);
    this.view.lerp(lineCam,line);
    this.target.lerp(ball.clone().lerp(origin,line*.34).add(new Vector3(0,.58,0)),line);
    this.camera(game,dt,lerp(58,48,line),cut);
  }

  camera(game, dt, fov, cut = false, roll = 0) {
    const camera = game.cameraThree;
    this.view.y = Math.max(.55,this.view.y);
    clampCinematicPoint(this.view,game.arena,.48);
    const alpha = cut ? 1 : 1-Math.exp(-CAMERA_FOLLOW*dt);
    camera.position.lerp(this.view,alpha);
    this.matrix.lookAt(camera.position,this.target,this.up);
    this.rotation.setFromRotationMatrix(this.matrix).multiply(this.roll.setFromAxisAngle(this.cameraAxis,roll));
    camera.quaternion.slerp(this.rotation,cut ? 1 : 1-Math.exp(-12*dt));
    camera.fov += (fov-camera.fov)*alpha;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  update(dt, game) {
    if (this.stage==='restoring') return !game.arena.lighting.override;
    if (this.stage === 'celebration') { this.celebration(dt,game); return false; }
    const {smoothstep,lerp} = window.THREE.MathUtils;
    this.fadeTime += dt;
    game.ui.goalFade.style.opacity = 1-smoothstep(this.fadeTime,0,.27);
    const remaining = this.replay.end-this.time;
    const speed = lerp(.47,1,smoothstep(remaining,.3,1.34));
    this.time = Math.min(this.replay.end,this.time+dt*speed);
    const trail = this.replay.sample(this.time,game.ball);
    if (this.time >= this.replay.end) {
      if (!this.burstPlayed) {
        this.playGoalEffect(game);
        this.burstPlayed = true;
        this.replayHold=this.event.arenaCue.duration;
      }
      this.hold += dt;
    }
    game.cosmetics.step(dt,trail,this.hold<.42);
    this.cameraReplay(game,dt);
    return this.burstPlayed && this.hold>=this.replayHold && !game.arena.lighting.override;
  }
}
