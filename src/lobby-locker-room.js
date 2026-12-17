class LobbyLockerRoom {
  constructor(scene) {
    const T=window.THREE;
    this.root=new T.Group();
    this.root.name='EVO locker room';
    scene.add(this.root);
    this.navy=mat(0x121a2f,.62,.34);
    this.black=mat(0x0b0d12,.89,.04);
    this.rib=mat(0x26354e,.57,.30);
    this.white=mat(0xffffff,.76,.04);
    this.blue=glow(0x008add,.24);
    this.heroX=-1.7;
    this.shopX=2.3;
    this.floor();
    this.lockers();
    this.supplyLocker();
    this.lighting();
  }
  floor() {
    const T=window.THREE, shell=new ArenaPropBatch(this.root);
    shell.box(this.black,0,-.15,.3,16,.26,13);
    shell.box(this.navy,0,1.62,-3.16,15,3.24,.16);
    shell.box(this.black,0,3.13,.24,15,.14,7.03);
    for (const side of [-1,1]) {
      shell.box(this.rib,side*5.58,1.56,.03,.15,3.12,6.2);
      shell.box(this.black,side*5.48,.14,.03,.14,.3,6.2);
    }
    const seams=mat(0x20293a,.92);
    for (let x=-6;x<=6;x++) shell.box(seams,x,-.012,.43,.018,.01,9.2);
    for (let z=-3;z<=5;z++) shell.box(seams,0,-.011,z,12.7,.01,.015);
    for (const x of [-3.5,1.85]) {
      shell.box(this.rib,x,3.043,-.98,2.28,.058,.44);
      shell.box(glow(0xffffff,.32),x,3.010,-.98,2.03,.017,.29);
    }
    shell.finish();
    const shadow=new T.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p;void main(){float a=1.-smoothstep(.018,.5,length((p-.5)*vec2(1.,1.1)));gl_FragColor=vec4(.009,.012,.02,a*.48);}`});
    addMesh(this.root,new T.PlaneGeometry(2.1,1.62),shadow,[.05,-.0006,0],[-Math.PI/2,0,0],false);
    addMesh(this.root,new T.PlaneGeometry(1.42,1.14),shadow,[-1.74,.001,-.69],[-Math.PI/2,0,0],false);
  }
  lockers() {
    const T=window.THREE, batch=new ArenaPropBatch(this.root);
    const height=2.72, width=1.0, depth=.65, face=-1.84, hero=this.heroX;
    for (let i=-4;i<=5;i++) {
      const x=hero+i*width;
      if (i===4) continue;
      if (i===0) {
        batch.box(this.black,x,1.38,face-depth+.035,width,height,.072);
        for (const side of [-1,1]) batch.box(this.navy,x+side*.475,1.38,face-depth*.5,.045,height,depth);
        batch.box(this.navy,x,2.72,face-depth*.50,.96,.05,depth);
      } else batch.box(this.black,x,1.38,face-depth*.51,width,height,depth);
      batch.box(this.rib,x-width*.487,1.38,face,.041,height,.10);
      batch.box(this.rib,x,2.721,face,.987,.053,.091);
      batch.box(this.navy,x,.109,face+.04,.986,.14,.12);
      if (i===0) continue;
      this.door(batch,x,face+.041,width);
    }
    for (const y of [.48,2.25]) batch.box(this.rib,hero,y,face-.26,.936,.061,.53);
    batch.box(this.blue,hero,2.205,face-.10,.78,.017,.049);
    const hinge=new T.Group();
    hinge.position.set(hero+.49,0,face+.053);
    hinge.rotation.y=1.77;
    this.root.add(hinge);
    const door=new ArenaPropBatch(hinge);
    this.door(door,-.46,.03,.94);
    door.finish();
    batch.bar(this.rib,[hero-.33,2.17,face-.265],[hero+.32,2.17,face-.265],.014);
    batch.bar(this.white,[hero-.27,1.99,face-.20],[hero,2.105,face-.20],.012);
    batch.bar(this.white,[hero,2.105,face-.20],[hero+.27,1.99,face-.20],.012);
    batch.box(this.black,hero,.45,face-.17,.80,.14,.40);
    batch.finish();

    const contour=new T.Shape([[-.13,.44],[-.28,.40],[-.43,.28],[-.34,.08],[-.26,.15],[-.26,-.34],
      [-.17,-.38],[.23,-.37],[.25,.13],[.34,.06],[.43,.28],[.25,.41],[.13,.44],[.06,.35],[-.05,.35]]
      .map(([x,y])=>new T.Vector2(x,y)));
    contour.closePath();
    const fabric=new T.ExtrudeGeometry(contour,{depth:.062,bevelSize:.024,bevelThickness:.022,bevelSegments:3});
    const uv=fabric.attributes.uv,p=fabric.attributes.position;
    for (let i=0;i<uv.count;i++) {
      uv.setXY(i,p.getX(i)/.90+.5,p.getY(i)/.87+.47);
      p.setZ(i,p.getZ(i)+Math.sin(p.getX(i)*19+p.getY(i)*6)*.013);
    }
    fabric.computeVertexNormals();
    this.shirt=addMesh(this.root,fabric,new T.MeshStandardMaterial({color:0xffffff,roughness:.82}),[hero,1.58,face-.17],[0,0,-.027],false);
    this.number=addMesh(this.shirt,new T.PlaneGeometry(.32,.32),
      new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false}),[0,.018,.108],[0,0,0],false);
    const seat=new ArenaPropBatch(this.root);
    const stoolZ=-.70;
    for (let i=0;i<4;i++) {
      const a=(i+.5)*Math.PI*.5;
      seat.bar(this.black,[hero+Math.cos(a)*.28,.011,stoolZ+Math.sin(a)*.28],
        [hero+Math.cos(a)*.185,.65,stoolZ+Math.sin(a)*.185],.028);
    }
    seat.finish();
    addMesh(this.root,new T.CylinderGeometry(.308,.299,.095,42),this.navy,[hero,.671,stoolZ],[0,0,0],false);
    addMesh(this.root,new T.TorusGeometry(.244,.018,7,42),this.rib,[hero,.242,stoolZ],[-Math.PI/2,0,0],false);
    this.display=new T.Group();
    this.display.position.set(hero,.96,stoolZ);
    this.display.rotation.set(.095,0,-.10);
    this.root.add(this.display);
    this.ball=new BallVisual(.25,this.display);
  }
  supplyLocker() {
    const T=window.THREE, x=this.shopX;
    const shell=new ArenaPropBatch(this.root);
    shell.box(this.black,x,1.38,-2.50,1.01,2.72,.10);
    for (const side of [-1,1]) {
      shell.box(this.rib,x+side*.49,1.39,-2.10,.065,2.75,.91);
      shell.box(this.black,x+side*.46,.49,-1.63,.073,.97,.77);
    }
    shell.box(this.navy,x,2.72,-2.10,1.01,.073,.91);
    shell.box(this.navy,x,.962,-1.65,1.04,.134,.92);
    shell.box(this.rib,x,1.035,-1.67,1.02,.032,.94);
    shell.box(this.blue,x,1.052,-1.218,.94,.018,.042);
    shell.box(this.blue,x,2.49,-2.26,.87,.032,.091);
    shell.box(this.rib,x,2.42,-2.39,.95,.063,.24);
    for (const z of [-1.30,-1.91]) shell.box(this.rib,x,.17,z,.90,.092,.107);
    for (let i=0;i<5;i++) shell.box(this.navy,x,1.39+i*.18,-2.414,.84,.033,.055);
    shell.finish();

    const door=new T.Group();
    door.position.set(x+.51,0,-1.66);
    door.rotation.y=2.21;
    this.root.add(door);
    const hardware=new ArenaPropBatch(door);
    this.door(hardware,-.46,.02,.94);
    hardware.finish();

    const board=new T.Group();
    board.name='Supply locker clipboard';
    board.position.set(-.34,1.83,-.067);
    board.rotation.y=Math.PI;
    door.add(board);
    const clipboard=new ArenaPropBatch(board);
    const plate=new T.Shape();
    plate.moveTo(-.222,-.244); plate.lineTo(-.202,-.266); plate.lineTo(.201,-.266);
    plate.lineTo(.222,-.244); plate.lineTo(.222,.253); plate.lineTo(.202,.273);
    plate.lineTo(-.202,.273); plate.lineTo(-.222,.253); plate.closePath();
    addMesh(board,new T.ExtrudeGeometry(plate,{depth:.039,bevelThickness:.007,bevelSize:.007,bevelSegments:2}),
      this.rib,[0,0,0],[0,0,0],false);
    clipboard.box(this.black,0,.244,.054,.192,.064,.032);
    clipboard.box(this.blue,0,.254,.077,.142,.019,.014);
    for (const side of [-1,1]) {
      clipboard.box(this.white,side*.183,-.231,.051,.013,.013,.008);
      clipboard.box(this.black,side*.148,.19,-.033,.097,.061,.025);
    }
    clipboard.finish();
    const card=document.createElement('canvas');
    card.width=256;
    card.height=288;
    this.manifestInk=card.getContext('2d');
    this.manifestMap=new T.CanvasTexture(card);
    this.manifestMap.colorSpace=T.SRGBColorSpace;
    addMesh(board,new T.PlaneGeometry(.411,.462),new T.MeshBasicMaterial({map:this.manifestMap,toneMapped:false}),
      [0,-.009,.048],[0,0,0],false);

    this.shopAnchor=new T.Group();
    this.root.add(this.shopAnchor);
    this.shopLight=new T.PointLight(0x6dc8ff,3.1,4,2);
    this.root.add(this.shopLight);
    this.openingScene=new T.Scene();
    this.backdropScene=new T.Scene();
    this.backdropCamera=new T.Camera();
    this.backdropUniforms={amount:{value:0},aspect:{value:1}};
    const backdrop=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:this.backdropUniforms,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
      vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`varying vec2 p;uniform float amount,aspect;
        void main(){vec2 d=(p-vec2(.5,.55))*vec2(max(1.,aspect*.83),1.15);
          vec3 black=vec3(.043,.051,.071),navy=vec3(.071,.102,.184);
          gl_FragColor=vec4(mix(black,navy,exp(-dot(d,d)*6.2)),amount);}`
    }));
    backdrop.frustumCulled=false;
    this.backdropScene.add(backdrop);
    this.shopAmount=this.shopStart=this.shopDestination=0;
    this.shopElapsed=0;
    this.positionShopCrate();
  }
  setShopManifest(tier) {
    const ink=this.manifestInk;
    if (!ink || this.manifestTier===tier) return;
    this.manifestTier=tier;
    ink.fillStyle='#121a2f';
    ink.fillRect(0,0,256,288);
    ink.fillStyle='#00a8ff';
    ink.fillRect(14,25,228,4);
    ink.font='700 16px sans-serif';
    ink.fillText('EQUIPMENT MANIFEST',14,58);
    ink.fillStyle='#ffffff';
    ink.font='900 25px sans-serif';
    ink.fillText(crateName(tier).toUpperCase(),14,98,228);
    ink.fillStyle='#aebdd3';
    ink.font='700 18px sans-serif';
    ink.fillText(`${tier.entries.length} ITEMS`,14,126);
    tier.entries.forEach((item,i)=>{
      const y=153+i*19;
      ink.fillStyle=item.rare ? '#ffffff' : '#00a8ff';
      ink.fillRect(14,y,8,8);
      ink.fillStyle='#aebdd3';
      ink.font='500 14px sans-serif';
      ink.fillText(item.name,31,y+8,211);
    });
    this.manifestMap.needsUpdate=true;
  }
  presentCrate(open) {
    this.shopStart=this.shopAmount;
    this.shopDestination=Number(open);
    this.shopElapsed=0;
  }
  positionShopCrate() {
    const t=this.shopAmount;
    this.shopAnchor.position.set(this.shopX,1.015-.12*t,-1.65+2.75*t);
    this.shopAnchor.scale.setScalar(.46+.30*t);
    this.shopLight.position.set(this.shopX+.30,2.18,-1.52+2.84*t);
    const layer=t>0 ? this.openingScene : this.root;
    if (this.shopAnchor.parent!==layer) layer.add(this.shopAnchor,this.shopLight);
    this.backdropUniforms.amount.value=window.THREE.MathUtils.smoothstep(t,.04,.92);
  }
  render(renderer,scene,camera) {
    if (!this.shopAmount) { renderer.render(scene,camera); return; }
    if (this.backdropUniforms.amount.value<1) renderer.render(scene,camera);
    this.backdropUniforms.aspect.value=camera.aspect;
    const autoClear=renderer.autoClear;
    renderer.autoClear=false;
    renderer.render(this.backdropScene,this.backdropCamera);
    renderer.clearDepth();
    renderer.render(this.openingScene,camera);
    renderer.autoClear=autoClear;
  }
  door(batch,x,z,width) {
    batch.box(this.navy,x,1.425,z,width-.048,2.53,.083);
    batch.box(this.rib,x,2.66,z+.025,width-.07,.043,.051);
    batch.box(this.rib,x-width*.47,1.41,z+.023,.030,2.48,.058);
    batch.box(this.rib,x+width*.47,1.41,z+.023,.030,2.48,.058);
    batch.box(this.black,x+.31,1.38,z+.049,.094,.26,.022);
    batch.box(this.rib,x+.302,1.40,z+.072,.052,.13,.043);
    batch.box(this.white,x,2.45,z+.051,.25,.052,.018);
    for (const base of [.49,1.81]) for (let row=0;row<6;row++) {
      const y=base+row*.052;
      batch.box(this.black,x-.075,y,z+.045,.43,.021,.014);
      batch.box(this.rib,x-.075,y+.019,z+.054,.44,.018,.024);
    }
  }
  lighting() {
    const T=window.THREE;
    const fill=new T.HemisphereLight(0xeaf3ff,0x414759,1.75);
    const key=new T.DirectionalLight(0xffffff,2.28);
    key.position.set(-3.2,5.6,4.6);
    const rim=new T.DirectionalLight(0x78baff,.70);
    rim.position.set(4,3.7,1.04);
    const locker=new T.PointLight(0xd7eaff,3.8,4.4,2);
    locker.position.set(-1.68,2.33,-.94);
    this.root.add(fill,key,rim,locker);
    this.openingScene.add(fill.clone(),key.clone(),rim.clone());
  }
  setJersey(visual) {
    this.shirt.material.map=visual.jerseyTexture;
    this.number.material.map=visual.numberTexture;
    this.shirt.material.needsUpdate=this.number.material.needsUpdate=true;
  }
  setBall(item) {
    this.equippedBall=item;
    this.updateStoolBall();
  }
  updateStoolBall() {
    this.ball.setSkin(this.stoolPreview ?? this.equippedBall);
    this.display.position.y=.722+.25*this.ball.extent;
  }
  previewBall(item) {
    this.stoolPreview=item;
    this.updateStoolBall();
  }
  hidePreviewBall() {
    if (!this.stoolPreview) return;
    this.stoolPreview=undefined;
    this.updateStoolBall();
  }
  step(dt) {
    if (!this.ball.reduced) this.display.rotation.y+=dt*.37;
    this.ball.step(dt,3.6,8);
    if (this.shopAmount!==this.shopDestination) {
      this.shopElapsed+=dt;
      const T=window.THREE.MathUtils;
      this.shopAmount=T.lerp(this.shopStart,this.shopDestination,T.smoothstep(this.shopElapsed,0,LOBBY_GLIDE_SECONDS));
      this.positionShopCrate();
    }
  }
}
