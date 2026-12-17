class CosmeticEffects {
  constructor(scene) {
    const T = window.THREE;
    this.samples = Array.from({length:24},() => new T.Vector3());
    const trailGeometry = new T.BufferGeometry();
    this.trailPositions = new Float32Array((this.samples.length-1)*18);
    const shade = new Float32Array(this.trailPositions.length);
    for (let i=0; i<shade.length; i++) shade[i] = .23 + .77 * (1 - Math.floor(i/18) / this.samples.length);
    trailGeometry.setAttribute('position',new T.BufferAttribute(this.trailPositions,3).setUsage(T.DynamicDrawUsage));
    trailGeometry.setAttribute('color',new T.BufferAttribute(shade,3));
    this.trail = new T.Mesh(trailGeometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,opacity:.7}));
    this.trail.frustumCulled = false;
    const particles = new T.BufferGeometry();
    this.positions = new Float32Array(72*3);
    particles.setAttribute('position',new T.BufferAttribute(this.positions,3).setUsage(T.DynamicDrawUsage));
    this.burst = new T.Points(particles,new T.PointsMaterial({size:.16,transparent:true,opacity:.8,depthWrite:false}));
    this.burst.frustumCulled = false;
    this.shock = new T.Mesh(new T.RingGeometry(.84,1,48),new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthWrite:false}));
    this.shock.rotation.x = -Math.PI/2;
    const pixels=new Uint8Array(24*24*4);
    for (let y=0;y<24;y++) for (let x=0;x<24;x++) {
      const k=(y*24+x)*4, radius=Math.hypot(x-11.5,y-11.5)/11.5;
      pixels.set([255,255,255,Math.round(236*Math.max(0,1-radius)**2)],k);
    }
    const flashMap=new T.DataTexture(pixels,24,24);
    flashMap.needsUpdate=true;
    this.flash=new T.Sprite(new T.SpriteMaterial({map:flashMap,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
    this.velocities = Array.from({length:16},()=>new T.Vector3());
    this.side = new T.Vector3();
    const streakGeo=new T.BufferGeometry();
    this.streakPoints=new Float32Array(this.samples.length*3);
    streakGeo.setAttribute('position',new T.BufferAttribute(this.streakPoints,3));
    this.droplets=new T.Points(streakGeo,new T.PointsMaterial({transparent:true,depthWrite:false,size:.14,toneMapped:false}));
    this.droplets.frustumCulled=false;
    this.goalSignature = new GoalSignature(scene);
    this.trailSignature = new TrailSignature(scene);
    scene.add(this.trail,this.droplets,this.burst,this.shock,this.flash);
    this.clear();
  }
  configureTrail(item) { this.trailItem = item; if (item) this.trail.material.color.setHex(item.color); }
  apply(collection, ball) {
    ball.visual.setSkin(collection.equipped('ball'));
    this.configureTrail(collection.equipped('trail'));
    this.goalItem = collection.equipped('goal');
    this.clear();
  }
  clearTrail() {
    this.count = this.sampleClock = this.fade = 0;
    this.trail.visible = this.droplets.visible = false;
    this.trailSignature.clear();
  }
  clear() {
    this.clearTrail();
    this.goalSignature.clear();
    this.curve = false;
    this.life = 0;
    this.burst.visible = this.shock.visible = this.flash.visible = false;
  }
  goal(position,item = this.goalItem,arena) {
    const signature = item && this.goalSignature.start(position,item,arena);
    this.burst.visible = this.shock.visible = this.flash.visible = !signature;
    this.life = signature ? 0 : .61;
    if (signature) return;
    const color = item?.color ?? 0xc8eeff;
    this.burst.material.color.setHex(color);
    this.burst.material.size = .125;
    this.burst.geometry.setDrawRange(0,16);
    this.shock.material.color.setHex(color);
    this.shock.position.set(position.x,.046,position.z);
    this.shock.scale.setScalar(.2);
    this.flash.position.copy(position);
    this.flash.material.color.setHex(color);
    this.flash.material.opacity=.89;
    this.flash.scale.setScalar(1.7);
    for (let i=0;i<16;i++) {
      const angle = i*2.399963;
      position.toArray(this.positions,i*3);
      this.velocities[i].set(Math.cos(angle)*1.8,.15+(i%7)*.23,Math.sin(angle)*1.8);
    }
    this.burst.geometry.attributes.position.needsUpdate = true;
  }
  step(dt,ball,track) {
    const curve = !ball.owner && (Math.abs(ball.spinY ?? 0)>9 || (this.curve && Math.abs(ball.spinY ?? 0)>5));
    this.curve = curve;
    if (track && (this.trailItem || curve || (!ball.owner && ball.velocity.lengthSq()>225) || this.count)) {
      this.drawTrail(dt,ball,curve);
    } else if (this.count) this.clearTrail();
    this.goalSignature.step(dt);
    if (this.life <= 0) return;
    this.life = Math.max(0,this.life-dt);
    const fade = this.life/.61;
    this.shock.scale.setScalar(.22+(1-fade)*2.7);
    this.shock.material.opacity = .46*fade*fade;
    this.burst.material.opacity = fade*.63;
    this.flash.material.opacity=Math.max(0,(fade-.58)*2.23);
    this.flash.scale.setScalar(1.7+(1-fade)*2.5);
    for (let i=0;i<16;i++) {
      const v=this.velocities[i];
      v.y -= 4.1*dt;
      this.positions[i*3] += v.x*dt;
      this.positions[i*3+1] = Math.max(.03,this.positions[i*3+1]+v.y*dt);
      this.positions[i*3+2] += v.z*dt;
    }
    this.burst.visible = this.shock.visible = this.life>0;
    this.flash.visible = fade>.58;
    this.burst.geometry.attributes.position.needsUpdate = true;
  }
  drawTrail(dt,ball,curve) {
    const style = this.trailItem?.style ?? (curve ? 'curve' : 'air');
    const moving = style==='air' ? !ball.owner && ball.velocity.lengthSq()>225 :
      ball.velocity.lengthSq()>25 || Boolean(ball.owner && ball.owner.velocity.lengthSq()>30);
    this.fade = moving ? Math.min(1,this.fade+dt*9) : Math.max(0,this.fade-dt*6);
    this.sampleClock += dt;
    if (moving && (!this.count || this.sampleClock >= 1/55)) {
      this.sampleClock %= 1/55;
      const sample = this.samples.pop();
      this.samples.unshift(sample.copy(ball.position));
      this.count = Math.min(this.samples.length,this.count+1);
    }
    this.trail.visible = this.count > 1 && this.fade > 0;
    if (!this.fade) { this.clearTrail(); return; }
    if (!this.trail.visible) return;
    const width = ({split:.21,comet:.17,water:.31,laser:.046,ember:.075,mist:.29,pollen:.11,curve:.072,air:.038,track:.12})[style] ?? .11;
    const color = this.trailItem?.color ?? 0x8be6ff;
    this.trail.material.color.setHex(color);
    this.droplets.visible = ['water','ember','mist','pollen'].includes(style);
    this.droplets.material.color.copy(this.trail.material.color);
    this.droplets.material.size = style==='mist' ? .25 : style==='ember' ? .105 : .13;
    this.droplets.material.opacity = (style==='mist' ? .27 : .77)*this.fade;
    this.droplets.material.blending = style==='ember' ? window.THREE.AdditiveBlending : window.THREE.NormalBlending;
    const vertex = (point, size, index, offset) => {
      this.trailPositions[index] = point.x + this.side.x*size;
      this.trailPositions[index+1] = point.y + offset;
      this.trailPositions[index+2] = point.z + this.side.z*size;
    };
    for (let i=0; i<this.count-1; i++) {
      const a = this.samples[i], b = this.samples[i+1];
      this.side.set(b.z-a.z,0,a.x-b.x).normalize();
      const size = width*(1-i/this.samples.length);
      const tail = Math.max(.003,size-width/this.samples.length);
      const k = i*18;
      const ripple = style==='split'||style==='water' ? Math.sin(i*.7-this.trailSignature.clock*12)*size*.58 : 0;
      vertex(a,size,k,ripple); vertex(a,-size,k+3,-ripple); vertex(b,tail,k+6,ripple);
      vertex(b,tail,k+9,ripple); vertex(a,-size,k+12,-ripple); vertex(b,-tail,k+15,-ripple);
      this.streakPoints[i*3]=a.x+this.side.x*size*Math.sin(i*2.39);
      this.streakPoints[i*3+1]=a.y+(style==='water' ? -.028*i : .012*i)+Math.cos(i*2.39)*size;
      this.streakPoints[i*3+2]=a.z+this.side.z*size*Math.sin(i*2.39);
    }
    this.trail.material.opacity = (style==='mist' ? .19 : style==='water' ? .61 : style==='air' ? .34 : curve ? .87 : .77)*this.fade;
    this.trail.geometry.setDrawRange(0,(this.count-1)*6);
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.droplets.geometry.setDrawRange(0,this.count-1);
    this.droplets.geometry.attributes.position.needsUpdate=true;
    this.trailSignature.step(dt,style,color,this.samples,this.count,this.fade);
    if (style==='lightning') this.trail.visible=false;
  }
}

class CosmeticPreview {
  constructor(currentKit) {
    this.currentKit = currentKit;
    this.crateModels = new Map();
    this.reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }
  init() {
    if (this.initialized) return Boolean(this.renderer);
    this.initialized = true;
    const T = window.THREE;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    try { this.renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'}); }
    catch { return false; }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(34,1,.1,30);
    const front = new T.DirectionalLight(0xffffff,2.4);
    front.position.set(1.2,4,5);
    this.rim = new T.PointLight(0x1e90ff,13);
    this.rim.position.set(-3,2.2,-1.65);
    this.scene.add(new T.HemisphereLight(0xe7efff,0x5e6b81,1.6),front,this.rim);
    this.platform = new T.Mesh(new T.CylinderGeometry(1.78,1.93,.125,48),new T.MeshStandardMaterial({color:0x121a2f,roughness:.55,metalness:.3}));
    this.platform.position.y = -.07;
    this.scene.add(this.platform);
    this.effects = new CosmeticEffects(this.scene);
    this.ball = { position:new T.Vector3(), velocity:new T.Vector3() };
    this.ballModel = new T.Group();
    this.ballFinish = new BallVisual(1,this.ballModel);
    this.scene.add(this.ballModel);
    this.actor = new T.Group();
    this.character = new PlayerVisual(0x314a94);
    this.actor.add(this.character.group);
    this.scene.add(this.actor);
    this.previewAccent = new CelebrationSignature(this.scene);
    this.previewImpact = new CelebrationImpact(this.scene);
    this.rivalActor = new T.Group();
    this.rival = new PlayerVisual(0x283947,0xb58062,12);
    this.rivalActor.position.set(.88,0,0);
    this.rivalActor.rotation.y = -Math.PI/2;
    this.rivalActor.add(this.rival.group);
    this.rivalActor.visible = false;
    this.scene.add(this.rivalActor);
    return true;
  }
  buildCrate(tier) {
    const T = window.THREE;
    const root = new T.Group(), lid = new T.Group();
    const body = new T.MeshStandardMaterial({color:tier.body,metalness:.43,roughness:.34});
    const trim = new T.MeshStandardMaterial({color:tier.trim,metalness:.46,roughness:.32});
    const black = new T.MeshStandardMaterial({color:0x0b0d12,metalness:.15,roughness:.65});
    const plate = new T.MeshStandardMaterial({color:tier.light,emissive:tier.light,emissiveIntensity:.18,roughness:.35});
    function box(parent,material,w,h,d,x,y,z) {
      const mesh = new T.Mesh(new T.BoxGeometry(w,h,d),material);
      mesh.position.set(x,y,z); parent.add(mesh); return mesh;
    }
    const latches=[],lidPieces=[];
    box(root,body,1.98,.92,1.25,0,.5,0);
    box(root,black,2.08,.105,1.33,0,.095,0);
    box(root,black,1.72,.53,.04,0,.52,.64);
    box(root,trim,2.055,.065,1.303,0,.92,0);
    for (const x of [-.87,.87]) {
      box(root,trim,.12,.84,1.31,x,.53,0);
      box(root,black,.20,.2,.12,x,.75,.69);
      latches.push(box(root,trim,.13,.145,.13,x,.75,.704));
    }
    for (let i=0; i<tier.rails; i++) {
      const x = (i-(tier.rails-1)*.5)*.22;
      box(root,plate,.27,.063,.035,x,.57,.67).rotation.z = Math.PI*.25;
      box(root,plate,.21,.051,.035,x,.44,.67).rotation.z = -Math.PI*.25;
    }
    const badge = new T.Group(); badge.position.set(0,.51,.705); root.add(badge);
    const badgeMesh = (geometry,x,y,rotation = 0) => {
      const mesh = new T.Mesh(geometry,plate); mesh.position.set(x,y,0); mesh.rotation.z=rotation; badge.add(mesh); return mesh;
    };
    if (tier.motif==='wave') {
      for (const y of [-.093,.013,.114]) {
        const crest=badgeMesh(new T.TorusGeometry(.19,.021,8,23,Math.PI*1.46),0,y,.51);
        crest.scale.set(1.42,.32,1);
      }
    } else if (tier.motif==='frost' || tier.motif==='leaf') {
      for (let i=0;i<3;i++) badgeMesh(new T.BoxGeometry(.029,.36,.04),0,0,i*Math.PI/3);
      if (tier.motif==='leaf') badge.rotation.z=.44;
    } else if (tier.motif==='sun') {
      badgeMesh(new T.TorusGeometry(.125,.019,8,28),0,0);
      for (let i=0;i<8;i++) { const a=i*Math.PI/4; badgeMesh(new T.BoxGeometry(.027,.077,.026),Math.sin(a)*.20,Math.cos(a)*.20,-a); }
    } else {
      for (const i of [-1,0,1]) {
        badgeMesh(new T.BoxGeometry(.51,.023,.028),0,i*.095);
        if (tier.motif==='grid') badgeMesh(new T.BoxGeometry(.021,.33,.023),i*.153,0);
      }
    }
    lid.position.set(0,.96,-.65);
    if (tier.id==='neon') {
      for (const side of [-1,1]) {
        const panel=new T.Group();
        panel.position.x=side*.52;
        box(panel,trim,1.02,.15,1.33,0,.055,.65);
        box(panel,body,.90,.10,1.18,0,.16,.65);
        box(panel,plate,.056,.024,1.02,side*.30,.219,.65);
        lid.add(panel);
        lidPieces.push(panel);
      }
    } else {
      box(lid,trim,2.08,.17,1.33,0,.055,.65);
      box(lid,body,1.94,.10,1.18,0,.16,.65);
      for (const x of [-.76,.76]) box(lid,black,.11,.04,1.18,x,.22,.65);
    }
    root.add(lid);
    const model = {root,lid,lidPieces,latches};
    this.crateModels.set(tier.id,model);
    return model;
  }
  use(host) {
    this.hide();
    this.host = host;
    if (!this.init()) return false;
    host.append(this.renderer.domElement);
    return true;
  }
  hide() {
    this.host = null;
    this.model?.opening?.hide();
    if (this.roomCrate) this.model?.root.removeFromParent();
    this.roomCrate=null;
    this.renderer?.domElement.remove();
    if (this.arenaModel) {
      this.arenaModel.clear();
      this.arenaModel = null;
    }
  }

  arena(host,theme) {
    if (!this.use(host)) return;
    const T=window.THREE;
    this.kind = 'arena';
    this.arenaScene = new T.Scene();
    const far={ocean:310,moss:250}[theme];
    this.arenaCamera = new T.PerspectiveCamera(48,1,far ? .65 : .1,far ?? 160);
    this.arenaModel = new Arena(this.arenaScene);
    this.arenaModel.build(theme);
    this.arenaModel.updateScore(0,0);
    this.time = 0;
    this.width = this.height = 0;
  }
  crate(host,tier,direction=0) {
    this.width = this.height = 0;
    if (!this.use(host)) {
      this.model = null;
      return;
    }
    this.setCrate(tier,direction);
    this.scene.add(this.model.root);
    for (const model of this.crateModels.values()) model.root.visible = model === this.model;
    this.ballModel.visible = this.actor.visible = false;
    this.platform.visible = true;
    this.effects.clear();
    this.previewAccent.clear();
    this.previewImpact.clear();
    this.rivalActor.visible = false;
    this.rim.color.setHex(tier.light);
    this.camera.position.set(.15,2.03,5.7); this.camera.lookAt(0,.48,0);
  }
  setCrate(tier,direction) {
    this.kind='crate'; this.tier=tier; this.time=0; this.openTime=null;
    if (this.camera) {
      this.camera.fov=34;
      this.camera.updateProjectionMatrix();
    }
    this.armed=false;
    this.arrival=this.reducedMotion ? 0 : direction;
    this.model=this.crateModels.get(tier.id) ?? this.buildCrate(tier);
  }
  mountRoomCrate(display,tier,direction) {
    this.hide();
    this.setCrate(tier,direction);
    this.roomCrate=display;
    display.anchor.add(this.model.root);
    this.updateCrate();
  }
  item(host,item) {
    const closeBall=item.type==='ball';
    this.width = this.height = 0;
    this.kind = 'item'; this.itemData = item; this.time = 0; this.lastCycle = -1;
    if (!this.use(host)) return;
    this.camera.fov=item.pose===6 ? COLD_HERO.fov : item.pose===5 ? 44 : 34;
    this.camera.updateProjectionMatrix();
    for (const model of this.crateModels.values()) model.root.visible = false;
    this.effects.clear();
    this.previewAccent.clear();
    this.previewImpact.clear();
    this.rivalActor.visible = item.id==='neon-celebration';
    this.effects.configureTrail(item.type === 'trail' ? item : null);
    this.rim.color.setHex(item.color);
    this.rim.intensity=closeBall ? 9 : 13;
    this.ballModel.visible = item.type === 'ball' || item.type === 'trail';
    this.actor.visible = item.type === 'celebration' || item.type==='aura';
    const kit = this.actor.visible && this.currentKit?.();
    if (kit) applyAthleteAppearance(this.character,kit);
    if (item.type==='aura') this.character.setAura(item.aura);
    if (item.type==='celebration' && (item.pose===5 || item.pose===6)) this.character.setAura('off');
    this.platform.visible = item.type !== 'trail';
    this.character.resetAnimation();
    this.ballFinish.setSkin(closeBall ? item : null);
    this.ballModel.scale.setScalar(closeBall ? .64 : .24);
    this.camera.position.set(.18,this.actor.visible ? 1.55 : closeBall ? 1.37 : 2.8,
      closeBall ? 4.35 : item.type==='goal' ? 11.6 : item.pose===5||item.pose===7 ? 7.0 : 6.2);
    this.camera.lookAt(0,this.actor.visible ? .89 : .63,0);
  }
  arm() { this.armed=true; this.time=0; this.arrival=0; }
  canRenderCrate() {
    if (this.roomCrate) return !this.roomCrate.renderer.getContext().isContextLost();
    return Boolean(this.kind==='crate' && this.host && this.model && this.renderer && !this.renderer.getContext().isContextLost());
  }
  hitCrate(clientX,clientY) {
    if (!this.armed || !this.canRenderCrate()) return false;
    const {renderer,camera}=this.roomCrate ?? this;
    const rect=renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    this.cratePicker ??= new window.THREE.Raycaster();
    this.cratePointer ??= new window.THREE.Vector2();
    this.cratePointer.set(2*(clientX-rect.left)/rect.width-1,1-2*(clientY-rect.top)/rect.height);
    camera.updateMatrixWorld();
    this.model.root.updateWorldMatrix(true,true);
    this.cratePicker.setFromCamera(this.cratePointer,camera);
    const meshes=this.model.root.children.filter(child=>child!==this.model.opening?.stage);
    return this.cratePicker.intersectObjects(meshes,true).length>0;
  }
  open() {
    this.armed=false;
    if (this.model) this.model.opening ??= new CrateOpening(this.model,this.tier);
    this.openTime=0;
  }
  setCrateOpeningTime(time) { this.openTime=time; }
  finishOpen() {
    this.armed=false;
    this.openTime=CRATE_OPEN_DURATION;
  }
  step(dt) {
    if (this.roomCrate) {
      this.time+=dt;
      this.updateCrate();
      return;
    }
    if (!this.host || !this.renderer) return;
    if (this.kind==='crate' && !this.canRenderCrate()) return;
    const width = this.host.clientWidth, height = this.host.clientHeight;
    if (!width || !height) return;
    if (this.width !== width || this.height !== height) {
      this.width = width; this.height = height;
      this.renderer.setSize(width,height,false);
      const camera = this.kind==='arena' ? this.arenaCamera : this.camera;
      camera.aspect = width/height; camera.updateProjectionMatrix();
      if (this.kind==='crate') {
        this.camera.position.z=Math.max(5.7,4.45/camera.aspect);
        this.camera.lookAt(0,.76,0);
      }
    }
    this.time += dt;
    if (this.kind==='arena') {
      const angle=.71+(this.reducedMotion ? 0 : Math.sin(this.time*.28)*.53);
      if (this.arenaModel.theme==='neon') {
        this.arenaCamera.position.set(-34+Math.sin(angle)*5.4,15.5,36+Math.cos(angle)*4.6);
        this.arenaCamera.lookAt(0,-3,0);
      } else if (this.arenaModel.theme==='ocean') {
        this.arenaCamera.position.set(-73+Math.sin(angle)*6,41,52+Math.cos(angle)*8);
        this.arenaCamera.lookAt(0,-5,0);
      } else if (this.arenaModel.theme==='moss') {
        this.arenaCamera.position.set(39+Math.sin(angle)*5,38,43+Math.cos(angle)*5);
        this.arenaCamera.lookAt(-4,-1,-4);
      } else {
        this.arenaCamera.position.set(Math.sin(angle)*14,7.5,Math.cos(angle)*20);
        this.arenaCamera.lookAt(0,1.1,-4);
      }
      this.arenaModel.step(dt,this.arenaCamera);
      this.renderer.toneMapping = window.THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = this.arenaModel.style.exposure;
      this.arenaPost ??= new ArenaPostProcessing(this.renderer);
      this.arenaPost.render(this.arenaScene,this.arenaCamera,this.arenaModel.lighting);
      return;
    }
    if (this.kind === 'crate') this.updateCrate();
    else this.updateItem(dt);
    const ballCloseup=this.kind==='item' && this.itemData.type==='ball';
    this.renderer.toneMapping = ballCloseup || this.kind==='crate' ? window.THREE.ACESFilmicToneMapping : window.THREE.NoToneMapping;
    this.renderer.toneMappingExposure = ballCloseup ? .92 : this.kind==='crate' ? .97 : 1;
    this.renderer.render(this.scene,this.camera);
  }
  updateCrate() {
    const T = window.THREE;
    const {root,lid,lidPieces,latches,opening} = this.model;
    const arrive=(1-T.MathUtils.smoothstep(this.time,0,.32))*this.arrival;
    root.rotation.set(0,-.40+arrive*.46+(this.reducedMotion ? 0 : Math.sin(this.time*.78)*.12),0);
    root.position.set(arrive*.76,0,0);
    root.scale.setScalar(1);
    lid.position.set(0,.96,-.65);
    lid.rotation.set(0,0,0);
    lidPieces.forEach((part,i)=>{ part.position.set((i===0 ? -1 : 1)*.52,0,0); part.rotation.z=0; });
    latches.forEach((latch,i)=>{ latch.position.x=(i===0 ? -1 : 1)*.87; latch.rotation.z=0; });
    let lightGain=0;
    if (this.armed) {
      const build=T.MathUtils.smoothstep(this.time,0,.50);
      const amplitude=this.reducedMotion ? .55 : 1;
      const clock=this.time*(this.reducedMotion ? .62 : 1);
      const shake=(Math.sin(clock*22)*.09+Math.sin(clock*37)*.026)*(.48+build*.52)*amplitude;
      const squeeze=Math.sin(clock*13)*(.025+build*.022)*amplitude;
      root.position.x+=shake;
      root.position.y=Math.max(0,squeeze)*.87;
      root.rotation.z=shake*1.02;
      root.rotation.y+=Math.sin(clock*19)*.09*amplitude;
      root.scale.set(1+squeeze*.52,1-squeeze,1+squeeze*.52);
      lightGain=build*1.8;
    }
    if (this.openTime!==null) lightGain+=opening?.sample(this.openTime) ?? 0;
    if (this.roomCrate) this.roomCrate.light.intensity=3.1+lightGain*.34;
    else this.rim.intensity=13+lightGain;
  }
  updateItem(dt) {
    const item = this.itemData;
    const period=item.type==='goal' && (item.style==='pollen' || item.style==='solar') ? 3.95 : 2.85;
    const cycle = Math.floor(this.time/period), t = this.time%period;
    const ego = this.rivalActor.visible;
    if (cycle !== this.lastCycle) {
      this.lastCycle = cycle;
      this.effects.clear();
      if (item.type === 'goal') this.effects.goal(this.ball.position.set(0,.2,0),item);
      if (item.type==='aura') this.character.flow.preview();
      if (item.type === 'celebration') {
        this.character.resetAnimation();
        this.character.celebrate(item.pose,ego);
        this.character.triggerAura(1.65,ego ? 1.85 : 1.16);
        this.previewAccent.start(item.pose,item.color);
        if (ego) {
          this.rival.resetAnimation();
          this.rival.stagger(1);
          this.previewImpact.start(this.rivalActor.position,item.color);
        }
      }
    }
    if (item.type === 'trail') {
      this.ball.position.set(-2.65 + t*1.86,.56+.79*Math.sin(t/2.85*Math.PI), .41*Math.sin(t*1.9));
      this.ball.velocity.set(13,2,1);
    } else if (item.type === 'ball') this.ball.position.set(0,.64*this.ballFinish.extent+.018,0);
    this.ballModel.position.copy(this.ball.position);
    if (this.ballModel.visible) {
      const time=this.reducedMotion ? 0 : this.time;
      this.ballModel.rotation.set(.26+time*(item.type==='ball' ? .44 : 2),time*(item.type==='ball' ? .77 : 1.25),-.13);
      this.ballFinish.step(dt,item.type==='ball' ? 6+14*Math.sin(time*.9)**2 : 13,item.type==='ball' ? 12*Math.sin(time*.72) : 0);
    }
    this.actor.rotation.y = ego ? Math.PI/2 : item.pose===6 ? 0 : item.pose===5 ? -.27 : -.27+Math.sin(this.time*1.65)*.29;
    this.actor.position.set(ego ? -.88 : 0,0,item.pose===5 ? -1.08 : 0);
    if (this.actor.visible) this.character.animate(dt,0,0);
    if (item.type==='celebration') {
      this.previewAccent.step(dt,this.actor.position,this.actor.rotation.y,this.character.group.position.z,this.character);
      if (ego) {
        this.rival.animate(dt,0,0);
        this.previewImpact.update(dt);
      }
      if (ego) {
        const target=this.egoTarget ??= new window.THREE.Vector3();
        egoistCameraShot(this.actor.position,this.rivalActor.position,this.camera.position,target);
        this.camera.lookAt(target);
        this.camera.rotateZ(-.10);
      } else if (item.pose===6) {
        this.coldTarget ??= new window.THREE.Vector3();
        coldCameraShot(this.actor.position,0,this.camera.position,this.coldTarget);
        this.camera.lookAt(this.coldTarget);
      } else if (item.pose===5) {
        const center=this.tidalCenter ??= new window.THREE.Vector3();
        const target=this.tidalTarget ??= new window.THREE.Vector3();
        this.character.group.getWorldPosition(center);
        tidalCameraShot(center,this.actor.rotation.y,1,this.camera.position,target);
        this.camera.lookAt(target);
      } else {
        const views={7:[1.9,1.92,7.2],8:[1.5,1.3,5.1],9:[2.1,2.2,5.6]};
        this.camera.position.set(...(views[item.pose] ?? [.18,1.55,6.2]));
        this.camera.lookAt(0,1.06,0);
      }
    }
    this.effects.step(dt,this.ball,item.type==='trail');
  }
}
