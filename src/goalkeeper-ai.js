class GoalkeeperEntity {
  constructor(scene,team) {
    const T=window.THREE;
    this.group=new T.Group(); this.group.visible=false; scene.add(this.group);
    this.position=this.group.position; this.velocity=new T.Vector3();
    this.team=team; this.end=team==='blue' ? -1 : 1;
    this.facing=this.end===1 ? Math.PI : 0;
    this.isKeeper=this.isSystemKeeper=true;
    this.bodyRadius=.38;
    this.name='Sentinel GK';
    this.visual=new GoalkeeperVisual();
    this.group.add(this.visual.root,this.visual.shadow,this.visual.particles);
    this.brain=new GoalkeeperBrain(this);
  }
  forward() { return new window.THREE.Vector3(Math.sin(this.facing),0,Math.cos(this.facing)); }
  reset(arena,difficulty,rebuild = true) {
    this.position.set(0,0,this.end*(arena.halfLength-1.03));
    this.velocity.set(0,0,0);
    this.facing=this.end===1 ? Math.PI : 0;
    this.group.rotation.set(0,this.facing,0);
    this.visual.reset(rebuild);
    this.brain.reset(difficulty);
  }
  holdBall(ball) {
    if (ball.owner!==this) return false;
    this.visual.grip(ball.position);
    ball.position.y=Math.max(ball.radius+.025,ball.position.y);
    ball.velocity.copy(this.velocity);
    return true;
  }
}

class SystemKeepers {
  constructor(scene) {
    this.entities=['blue','red'].map(team=>new GoalkeeperEntity(scene,team));
    this.active=[];
  }
  configure(targetOnly) {
    this.active=this.entities.filter(keeper=>!targetOnly || keeper.team==='red');
    for (const keeper of this.entities) keeper.group.visible=this.active.includes(keeper);
  }
  hide() {
    this.active=[];
    for (const keeper of this.entities) keeper.group.visible=false;
  }
  reset(arena,difficulty) {
    for (const keeper of this.active) keeper.reset(arena,difficulty);
  }
  animate(dt) { for (const keeper of this.active) keeper.visual.animate(dt,0); }
  step(dt,game) { for (const keeper of this.active) keeper.brain.update(dt,game); }
  intercept(ball,start,game) {
    for (const keeper of this.active) {
      if (ball.velocity.z*keeper.end>0 && keeper.brain.intercept(ball,start,game)) return true;
    }
    return false;
  }
}

class GoalkeeperBrain {
  constructor(player,random=Math.random) { this.player=player; this.random=random; this.reset(difficultyAtRating(0)); }
  reset(difficulty) {
    this.difficulty=difficulty;
    this.reaction=0; this.hold=0; this.sequence=-1; this.plan=null;
    this.reachPose=null; this.recovery=0; this.release=null;
  }
  prediction(game) {
    const {Vector3,MathUtils}=window.THREE;
    const {ball,arena}=game, p=this.player, d=this.difficulty, end=p.end ?? -SoccerAI.attack(p);
    const fromGoal=arena.halfLength-ball.position.z*end;
    const depth=MathUtils.clamp(1.05+fromGoal*.082,1.05,3.65+d.lead*.6);
    const line=end*(arena.halfLength-depth);
    const angle=ball.position.x*(.48+d.lead*.28)*(1-depth*.048);
    const ready=new Vector3(MathUtils.clamp(angle,-arena.goalHalfWidth+.25,arena.goalHalfWidth-.25),0,line);
    const inbound=!ball.owner && ball.velocity.z*end>3.1 && (line-ball.position.z)*end > -.16;
    if (!inbound) return {target:ready,time:Infinity,onFrame:false,goalThreat:false};
    const crossingZ=end*Math.max(arena.halfLength-2.9,Math.min(arena.halfLength-.8,p.position.z*end));
    const path=forecastBall(ball,arena,1.72,crossingZ), intercept=path.crossing;
    if (!intercept || intercept.point.y > arena.goalHeight+.35 || Math.abs(intercept.point.x)>arena.goalHalfWidth+1.08)
      return {target:ready,time:Infinity,onFrame:false,goalThreat:false};
    const point=intercept.point;
    const target=new Vector3(MathUtils.clamp(point.x,-arena.goalHalfWidth-.22,arena.goalHalfWidth+.22),0,crossingZ);
    return {target,point,time:intercept.time,onFrame:true,goalThreat:path.goal===(p.team==='blue' ? 'red' : 'blue')};
  }
  update(dt,game) {
    const p=this.player, b=game.ball, d=this.difficulty;
    this.recovery=Math.max(0,this.recovery-dt);
    if (this.reachPose) {
      this.reachPose.remaining-=dt;
      if (this.reachPose.remaining<=0) this.reachPose=null;
    }
    if (b.owner===p) {
      this.stepDelivery(dt,game);
      p.visual.animate(dt,p.velocity.length(),this.release ? 0 : 1);
      // Keep the hold point current on frames between ball substeps.
      p.holdBall(b);
      return;
    }
    this.hold=0; this.release=null;
    if (this.sequence!==b.touchSerial) {
      this.sequence=b.touchSerial;
      this.reaction=!b.owner && b.velocity.lengthSq()>14 ? d.keeperReaction : 0;
      this.plan=null;
    }
    this.reaction-=dt;
    if (this.reaction<=0) {
      this.plan=this.prediction(game);
      this.reaction=(this.plan.onFrame ? .066+d.keeperReaction*.13 : .10+d.keeperReaction*.25)*(.90+this.random()*.2);
    } else if (this.plan?.onFrame) this.plan.time=Math.max(0,this.plan.time-dt);

    const plan=this.plan;
    if (!this.reachPose && !this.recovery && plan?.onFrame && plan.time<.16+d.lead*.14) {
      const gap=plan.point.x-p.position.x, y=plan.point.y;
      if ((Math.abs(gap)>.48 || y>1.63) && Math.abs(gap)<1.45+d.lead*.48) this.beginReach(y>1.54 ? 'high-parry' : 'low-block',gap);
    }

    if (!this.plan?.onFrame && this.reaction<=.12 && !this.recovery) this.trySecureLoose(game);
    const target=plan?.target ?? p.position, reach=d.lead;
    const dx=target.x-p.position.x, dz=target.z-p.position.z;
    const limit=4.35+reach*1.9;
    this.drive(dt,game,dx,dz,limit);
    p.visual.animate(dt,p.velocity.length(),b.owner===p ? 1 : 0);
  }
  drive(dt,game,dx,dz,limit) {
    const {clamp,damp}=window.THREE.MathUtils;
    const p=this.player, b=game.ball, a=game.arena;
    p.velocity.x=damp(p.velocity.x,clamp(dx*5,-limit,limit),16,dt);
    p.velocity.z=damp(p.velocity.z,clamp(dz*4,-limit*.64,limit*.64),13,dt);
    p.position.addScaledVector(p.velocity,dt);
    p.position.x=clamp(p.position.x,-a.goalHalfWidth-.44,a.goalHalfWidth+.44);
    p.position.z=p.end*clamp(p.position.z*p.end,a.halfLength-4.2,a.halfLength-.55);
    const reference=p.end===1 ? Math.PI : 0;
    const yaw=Math.atan2(b.position.x-p.position.x,b.position.z-p.position.z)-reference;
    const target=reference+clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw)),-.87,.87);
    p.facing=damp(p.facing,target,11,dt); p.group.rotation.y=p.facing;
  }
  beginReach(kind,direction) {
    const sign=Math.sign(direction)||1;
    this.reachPose={kind,sign,remaining:.42};
    this.player.visual.play(kind,this.player.end===1 ? -sign : sign);
  }
  intercept(ball,start,game) {
    if (ball.owner || this.recovery || !this.plan?.onFrame || ball.touchSerial!==this.sequence) return false;
    const p=this.player, d=this.difficulty, reach=this.reachPose;
    const span=ball.position.z-start.z;
    const crossing=Math.abs(span)<1e-7 ? 1 : window.THREE.MathUtils.clamp((p.position.z-start.z)/span,0,1);
    const point=start.clone().lerp(ball.position,crossing);
    const width=Math.abs(point.x-p.position.x), depth=Math.abs(point.z-p.position.z);
    const extending=reach && (width<.30 || Math.sign(point.x-p.position.x)===reach.sign);
    const arm=extending ? .82+d.lead*.51 : .65+d.lead*.33;
    const height=extending && reach.kind==='high-parry' ? 2.05+d.lead*.45 : 1.73+d.lead*.30;
    if (width>arm || depth>.57 || point.y>height) return false;
    ball.position.copy(point);
    const speed=ball.velocity.length();
    const catchable=point.y<1.59 && width<.62 && speed<17.5+d.lead*9.0;
    const threat=this.plan.goalThreat;
    if (threat) game.keeperSave?.(p,catchable ? 'Catch' : point.y>1.54 ? 'High parry' : 'Standing block');
    if (catchable) this.secure(ball);
    else {
      const side=Math.sign(point.x-p.position.x || reach?.sign || 1);
      if (!reach) this.beginReach(point.y>1.54 ? 'high-parry' : 'low-block',side);
      const direction=new window.THREE.Vector3(side*.88,0,-p.end*.61).normalize();
      ball.release(p,direction,Math.max(8.2,Math.min(14,speed*.54)),point.y>1.18 ? 2.4 : 1.72,{kind:'keeper-parry',lock:.29});
      this.recovery=.37;
    }
    this.plan=null;
    game.audio.hit('deflect',speed);
    return true;
  }
  trySecureLoose(game) {
    const p=this.player, b=game.ball;
    if (b.velocity.lengthSq()>70 || b.position.y>.64) return;
    if (b.owner) {
      if (b.owner.team===p.team || b.distanceTo(p)>.54 || b.position.z*p.end<game.arena.halfLength-2.75) return;
      game.audio.hit('deflect',Math.max(3,b.velocity.length()));
    } else if (!b.mayCollect(p) || b.distanceTo(p)>.72) return;
    this.secure(b);
  }
  secure(ball) {
    if (!ball.claim(this.player)) return;
    this.hold=0; this.release=null;
    this.player.velocity.multiplyScalar(.12);
    this.player.visual.play('catch');
  }
  stepDelivery(dt,game) {
    const p=this.player,b=game.ball;
    this.hold+=dt;
    p.velocity.multiplyScalar(Math.exp(-12*dt));
    if (!this.release && this.hold>=.48+this.difficulty.keeperReaction*.36) {
      this.release=this.outlet(game); this.release.time=0;
      const {target,thrown}=this.release;
      const angle=Math.atan2(target.x-p.position.x,target.z-p.position.z);
      p.group.rotation.y=p.facing=angle;
      p.visual.play(thrown ? 'throw' : 'roll',target.x>=p.position.x ? 1 : -1);
    }
    if (!this.release) return;
    const {target,thrown}=this.release;
    this.release.time+=dt;
    if (this.release.time<(thrown ? .255 : .217)) return;
    p.holdBall(b);
    const direction=SoccerAI.direction(p.position,target);
    if (!thrown) b.position.y=b.radius+.025;
    b.position.addScaledVector(direction,.13);
    b.release(p,direction,thrown ? 13.7 : 10.9,thrown ? 4.75 : .17,{kind:thrown ? 'keeper-throw' : 'keeper-roll',lock:.40});
    game.audio.hit(thrown ? 'lob' : 'pass',b.velocity.length(),.22);
    this.release=null; this.recovery=.30;
  }
  outlet(game) {
    const T=window.THREE,p=this.player,b=game.ball,arena=game.arena;
    const field=game.activePlayers(), opponents=field.filter(actor=>actor.team!==p.team);
    let best=null;
    for (const teammate of field.filter(actor=>actor.team===p.team && !actor.isStunned)) {
      const target=SoccerAI.edge(teammate.position.clone().addScaledVector(teammate.velocity,.29),arena,1.05);
      const distance=SoccerAI.distance(p.position,target), forward=(p.position.z-target.z)*p.end;
      if (distance<2.2 || forward<1.15) continue;
      const room=SoccerAI.clearance(b.position,target,opponents,.24);
      const score=Math.min(6,room)*1.9+Math.min(20,forward)*.15-distance*.085;
      if (!best || score>best.score) best={target,score,thrown:(distance>15 || room<1.10)};
    }
    if (best) return best;
    const side=opponents[0]?.position.x>0 ? -1 : 1;
    return {target:new T.Vector3(side*Math.min(6.7,arena.halfWidth*.52),0,p.end*arena.halfLength*.24),thrown:field.some(actor=>actor.team===p.team)};
  }
}
