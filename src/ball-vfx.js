/* Forecast the same gravity, drag, spin and board contacts used by the match simulation. */
function forecastBall(ball,arena,seconds = 1.6,crossingZ = null) {
  const p = ball.position.clone(), v = ball.velocity.clone(), marks = [], track = [p.clone()];
  const radius = ball.radius, step = BALL_PHYSICS.maxStep;
  let spin = ball.spinY, landing = 0, goal = null, crossing = null;
  let topspin = ball.topspin ?? 0;
  const previous=p.clone();
  for (let i=0;i<seconds/step;i++) {
    const ground = p.y <= radius+.016 && v.y < .65;
    spin = advanceBallVelocity(v,spin,step,ground,ball.rollDrag,topspin);
    topspin *= Math.exp(-(ground ? 3.5 : 1.3)*step);
    if (crossingZ !== null && !crossing) previous.copy(p);
    p.addScaledVector(v,step);
    if (p.y < radius) {
      p.y = radius;
      if (v.y < -1.3) {
        v.y *= -BALL_PHYSICS.rollingRestitution;
        marks.push({kind:'turf',point:p.clone()}); landing++;
      } else v.y = 0;
    }
    for (const normal of resolveGoalFrame(p,radius,arena)) {
      if (reboundBall(v,normal,p.y<.56,true) > 0) {
        spin *= -.62;
        marks.push({kind:'wall',point:p.clone()});
      }
    }
    if (crossingZ !== null && !crossing) {
      const sign=Math.sign(crossingZ)||1;
      if ((previous.z-crossingZ)*sign<0 && (p.z-crossingZ)*sign>=0 && v.z*sign>0) {
        const t=(crossingZ-previous.z)/(p.z-previous.z);
        crossing={point:previous.clone().lerp(p,t),time:(i+t)*step};
      }
    }
    const board = resolveBallBoard(p,radius,arena);
    if (board.goal) { goal=board.goal; break; }
    if (board.normal && reboundBall(v,board.normal,p.y < .56,board.corner) > 0) {
      spin *= board.corner ? -.62 : -.56;
      marks.push({kind:'wall',point:p.clone()});
      track.push(p.clone());
    }
    if (i%7===6) track.push(p.clone());
    if (crossingZ === null && landing >= 2) break;
  }
  return {marks,track,goal,crossing};
}

class BallPresentation {
  constructor(scene,ball) {
    const T = window.THREE;
    this.ball = ball;
    this.root = new T.Group(); scene.add(this.root);
    this.rim = new T.Mesh(new T.SphereGeometry(ball.radius*1.06,28,20),new T.ShaderMaterial({
      uniforms:{tint:{value:new T.Color(0x81d6ff)},intensity:{value:1},expand:{value:0}},
      vertexShader:`uniform float expand; varying vec3 n; varying vec3 eye;
        void main(){vec4 p=modelViewMatrix*vec4(position+normal*expand,1.); n=normalize(normalMatrix*normal);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`uniform vec3 tint;uniform float intensity;varying vec3 n;varying vec3 eye;
        void main(){float rim=1.-abs(dot(normalize(n),normalize(eye)));float a=smoothstep(.49,.95,rim)*intensity;gl_FragColor=vec4(tint,a);
        #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false,depthTest:true,toneMapped:false,blending:T.NormalBlending
    }));
    this.rim.renderOrder = 3; ball.renderModel.add(this.rim);
    const ring = (inner,outer,opacity) => {
      const node = new T.Mesh(new T.RingGeometry(inner,outer,48),new T.MeshBasicMaterial({transparent:true,opacity,depthWrite:false,toneMapped:false,side:T.DoubleSide}));
      node.rotation.x = -Math.PI/2; node.renderOrder = 3; this.root.add(node); return node;
    };
    this.ring = ring(.78,1,.7);
    this.landings = [ring(.85,1,.72),ring(.86,1,.39),ring(.88,1,.37)];
    this.path = new T.Line(new T.BufferGeometry(),new T.LineDashedMaterial({dashSize:.23,gapSize:.25,depthWrite:false,transparent:true,opacity:.40,toneMapped:false}));
    this.path.frustumCulled = false; this.root.add(this.path);
    const points = new Float32Array(70*3);
    this.path.geometry.setAttribute('position',new T.BufferAttribute(points,3));
    this.path.geometry.setAttribute('lineDistance',new T.BufferAttribute(new Float32Array(70),1));
    this.wall = Array.from({length:4},()=>this.buildImpact());
    this.impactIndex = this.clock = this.forecastClock = 0;
    this.scale = 1;
    this.tint = new T.Color(0x81d6ff);
    this.up = new T.Vector3(0,0,1);
    this.target = new T.Color();
    this.offset = new T.Vector3();
    this.q = new T.Quaternion();
    this.reset();
  }

  reset(active = false) {
    this.root.visible = active;
    this.rim.visible = active;
    this.ring.visible = false;
    this.clearPrediction();
    for (const item of this.wall) { item.age=2; item.disc.visible=item.sparks.visible=false; }
  }
  clearPrediction() { this.path.visible=false; this.landings.forEach(marker=>{ marker.visible=false; }); this.forecastClock=0; }

  buildImpact() {
    const T = window.THREE;
    const disc = new T.Mesh(new T.PlaneGeometry(7,7),new T.ShaderMaterial({
      uniforms:{time:{value:0},strength:{value:1},tint:{value:new T.Color(0x00aaff)},height:{value:0}},
      vertexShader:`varying vec2 point;void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float time;uniform float strength;uniform float height;uniform vec3 tint;varying vec2 point;
        void main(){if(point.y+height<0.)discard;float d=length(point);float r=.12+time*3.35;
          float band=(d-r)/.105;float second=(d-r+.36)/.19;
          float ring=exp(-band*band);float echo=exp(-second*second)*.48;
          vec2 box=abs(fract(point*2.35+.5)-.5);float grid=smoothstep(.445,.498,max(box.x,box.y));
          float a=(ring+echo+grid*exp(-abs(d-r)*2.1)*.56)*pow(max(0.,1.-time),1.3)*strength;
          gl_FragColor=vec4(tint,a);
          #include <encodings_fragment>
        }`,
      side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending
    }));
    const geo=new T.BufferGeometry();
    const data=new Float32Array(30*3);
    geo.setAttribute('position',new T.BufferAttribute(data,3));
    const sparks = new T.Points(geo,new T.PointsMaterial({size:.10,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}));
    sparks.frustumCulled=false; disc.renderOrder=4; this.root.add(disc,sparks);
    return {disc,sparks,data,age:2,origin:new T.Vector3(),velocity:Array.from({length:30},()=>new T.Vector3())};
  }
  impact(position,normal,speed,style) {
    if (speed < 2.6 || !this.root.visible) return;
    const item = this.wall[this.impactIndex++ % this.wall.length];
    item.age = 0;
    item.origin.copy(position).addScaledVector(normal,this.ball.radius-.028);
    item.disc.position.copy(item.origin);
    item.disc.quaternion.setFromUnitVectors(this.up,normal);
    item.disc.visible = item.sparks.visible = true;
    const {uniforms} = item.disc.material;
    uniforms.tint.value.setHex(style.glow);
    uniforms.strength.value = Math.min(1.28,.3+speed/17);
    uniforms.height.value = item.origin.y;
    item.sparks.material.color.copy(uniforms.tint.value);
    const impulse = Math.min(12,2.1+speed*.32);
    item.velocity.forEach((v,i)=>{
      const angle=i*2.39996;
      v.set(Math.cos(angle)*impulse*.53,Math.sin(angle)*impulse*.69,Math.sin(angle*1.27)*impulse*.53).addScaledVector(normal,-impulse*.52);
    });
  }

  step(dt,game,live) {
    const ball = this.ball, style = game.arena.style, camera = game.cameraThree;
    const M = window.THREE.MathUtils;
    this.clock += dt;
    const distance = camera.position.distanceTo(ball.position);
    this.scale = M.damp(this.scale,1+M.smoothstep(distance,10,43)*1.15,15,dt);
    ball.renderModel.scale.setScalar(this.scale);
    const motion=game.postGoal?.stage==='replay' ? game.postGoal.replay.trail : ball;
    ball.visual.step(dt,motion.velocity.length(),motion.spinY);
    const extent=ball.visual.extent;
    const elevation = Math.max(0,ball.radius*extent*this.scale-ball.position.y);
    this.q.copy(ball.mesh.quaternion).invert();
    ball.renderModel.position.copy(this.offset.set(0,elevation,0).applyQuaternion(this.q));
    const low = ball.position.y < .75;
    const along = game.player.isBallInVolleyRange;
    const duel = !ball.owner && game.liveActors.some(a=>a.team==='blue' && ball.distanceTo(a)<1.10) && game.liveActors.some(a=>a.team==='red' && ball.distanceTo(a)<1.10);
    const state = duel || along ? 'contest' : ball.owner ? ball.owner.team : 'free';
    const pulse = state==='contest' ? .70+.29*Math.sin(this.clock*9)**2 : .69;
    this.target.setHex(state==='blue' ? 0x00a8ff : state==='red' ? 0xff7587 : state==='contest' ? 0xffffff : style.ball);
    this.tint.lerp(this.target,1-Math.exp(-20*dt));
    const uniforms=this.rim.material.uniforms;
    uniforms.tint.value.copy(this.tint);
    uniforms.intensity.value = pulse;
    uniforms.expand.value = .010+M.smoothstep(distance,10,37)*.021;
    this.rim.scale.setScalar(extent);
    this.rim.visible = true;
    this.ring.visible = live;
    this.ring.position.set(ball.position.x,.033,ball.position.z);
    this.ring.scale.setScalar(low ? .26+ball.position.y*.13 : .46+Math.min(.3,ball.position.y*.09));
    this.ring.material.color.copy(this.tint);
    this.ring.material.opacity=(low ? .62 : .39)*pulse;
    if (live && !ball.owner && (ball.position.y > ball.radius+.23 || ball.velocity.y > 1.4 || this.wall.some(item=>item.age<.36))) {
      this.forecastClock -= dt;
      if (this.forecastClock <= 0) {
        this.forecastClock=.055;
        const path=forecastBall(ball,game.arena);
        if (!path.marks.length && path.track.length>2) path.marks.push({kind:'roll',point:path.track.at(-1)});
        this.drawForecast(path,style.ball);
      }
      const zone = this.landingZone;
      if (zone?.visible) {
        const near = game.player.position?.distanceToSquared(zone.position) < REBOUND_STRIKE_RADIUS**2;
        zone.material.color.setHex(near ? 0x00a8ff : style.ball);
        zone.material.opacity = near ? .64+.27*Math.sin(this.clock*7)**2 : .56;
        zone.scale.setScalar(near ? .82+.18*Math.sin(this.clock*7)**2 : .69);
      }
    } else this.clearPrediction();
    for (const item of this.wall) {
      if (item.age >= .68) continue;
      item.age += dt;
      item.disc.visible=item.sparks.visible=item.age<.68;
      item.disc.material.uniforms.time.value = item.age/.68;
      item.sparks.material.opacity = Math.max(0,1-item.age/.47)*.9;
      item.velocity.forEach((v,i)=>{
        const t=item.age, k=i*3;
        item.data[k]=item.origin.x+v.x*t;
        item.data[k+1]=Math.max(.02,item.origin.y+v.y*t-5*t*t);
        item.data[k+2]=item.origin.z+v.z*t;
      });
      item.sparks.geometry.attributes.position.needsUpdate=true;
    }
  }

  drawForecast({marks,track},color) {
    this.path.visible=track.length>2;
    const {position,lineDistance} = this.path.geometry.attributes;
    let distance=0;
    const count=Math.min(track.length,position.count);
    for (let i=0;i<count;i++) {
      const p=track[i];
      if (i) distance+=Math.hypot(p.x-track[i-1].x,p.z-track[i-1].z);
      position.setXYZ(i,p.x,.039,p.z); lineDistance.setX(i,distance);
    }
    position.needsUpdate=lineDistance.needsUpdate=true;
    this.path.geometry.setDrawRange(0,count); this.path.material.color.setHex(color);
    this.landingZone = null;
    this.landings.forEach((ring,i)=>{
      const mark=marks[i]; ring.visible=Boolean(mark);
      if (mark) {
        if (mark.kind === 'turf' && !this.landingZone) this.landingZone = ring;
        ring.position.set(mark.point.x,.045,mark.point.z);
        ring.scale.setScalar(mark.kind==='wall' ? .41 : .53-i*.052);
        ring.material.color.setHex(mark.kind==='wall' ? 0xffffff : color);
        ring.material.opacity = i===0 ? .72 : .39;
      }
    });
  }
}
