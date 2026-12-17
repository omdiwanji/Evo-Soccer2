/* Original Evo projection keeper. The rig is shared by both nets. */
class GoalkeeperVisual {
  constructor() {
    const T=window.THREE;
    this.root=new T.Group(); this.root.name='Evo Sentinel goalkeeper rig';
    this.root.scale.y=1.13;
    this.hips=new T.Group(); this.root.add(this.hips);
    this.chest=new T.Group(); this.hips.add(this.chest);
    this.clock=this.speed=this.resetAge=0;
    this.action=null;
    this.white=AthleteMesh.material(0xeaf4fc,.24);
    this.navy=AthleteMesh.material(0x10192c,.27);
    this.light=new T.MeshBasicMaterial({color:0x18b8ff,toneMapped:false});
    this.coating={value:1};
    for (const plate of [this.white,this.navy]) {
      const addRim=plate.onBeforeCompile;
      plate.onBeforeCompile=shader=>{
        addRim(shader);
        shader.uniforms.keeperProjection=this.coating;
        shader.fragmentShader='uniform float keeperProjection;\n'+shader.fragmentShader.replace('#include <output_fragment>',`
          float scan=.5+.5*sin(vViewPosition.y*110.);
          float shellRim=smoothstep(.58,.93,1.-abs(dot(normal,normalize(vViewPosition))));
          outgoingLight+=vec3(.02,.40,1.)*(scan*.047+shellRim*.24);
          outgoingLight=mix(outgoingLight,outgoingLight*.58+vec3(.012,.24,.49),1.-keeperProjection);
          #include <output_fragment>
        `);
      };
      plate.customProgramCacheKey=()=> 'evo-sentinel-plates-v1';
    }
    this.shell(this.hips,'hips',[[-.16,.12,.08],[-.09,.225,.127],[-.025,.230,.122],[.099,.168,.112],[.115,.093,.064]],this.navy);
    this.shell(this.chest,'torso',[[.006,.143,.097,.005],[.11,.152,.116,.004],[.22,.190,.142,.002],
      [.35,.231,.153,.008],[.455,.250,.132,-.014],[.515,.156,.101,-.007],[.555,.075,.061]],this.white);
    this.shell(this.chest,'neck',[[.49,.071,.067],[.57,.059,.055],[.636,.067,.057],[.665,.063,.052]],this.navy);
    const head = new T.Group(); head.position.set(0,.646,-.006); this.chest.add(head); this.head=head;
    this.shell(head,'helmet',[[-.020,.029,.033,.023],[.014,.080,.064,.019],[.066,.120,.094,.007],
      [.137,.136,.109,0],[.211,.128,.106,-.007],[.255,.093,.081,-.012],[.281,.030,.030,-.017],[.286,0,0,-.017]],this.white);
    this.mesh(head,new T.CylinderGeometry(.132,.125,.074,38,1,true,-1.03,2.06),this.visor(),[0,.142,.015]);
    for (const side of [-1,1]) {
      const points=[[side*.064,.083,.110],[side*.102,.21,.129],[side*.169,.27,.116],[side*.209,.419,.081]];
      this.mesh(this.chest,AthleteMesh.strand(`sentinel-circuit-${side}`,points,.011,.82),this.light);
      this.mesh(this.chest,AthleteMesh.strand(`sentinel-spine-${side}`,points.map(([x,y,z])=>[x*.81,y,-z*.98]),.008,.88),this.light);
      this.mesh(head,new T.TorusGeometry(.026,.006,7,18),this.light,[side*.13,.137,-.008],[0,Math.PI/2,0]);
    }
    this.arms=[-1,1].map(side=>this.arm(side));
    this.legs=[-1,1].map(side=>this.leg(side));
    const shadow = new T.Mesh(new T.CircleGeometry(.47,30),new T.MeshBasicMaterial({color:0x12243a,opacity:.25,transparent:true,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2; shadow.position.y=.017;
    this.shadow=shadow;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(51*3),3));
    this.particles=new T.Points(geometry,new T.PointsMaterial({color:0x4dcfff,size:.025,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    this.particles.frustumCulled=false;
    this.hand=new T.Vector3(); this.otherHand=new T.Vector3();
    this.footMatrix=new T.Matrix4(); this.sole=new T.Vector3();
    this.reset(false);
  }

  replayNodes() {
    const arms = this.arms.flatMap(({shoulder,elbow,glove})=>[shoulder,elbow,glove]);
    const legs = this.legs.flatMap(({hip,knee,boot})=>[hip,knee,boot]);
    return [this.root,this.hips,this.chest,this.head,...arms,...legs];
  }

  mesh(parent,geometry,material,position=[0,0,0],rotation=[0,0,0]) {
    const mesh=new window.THREE.Mesh(geometry,material);
    mesh.position.set(...position); mesh.rotation.set(...rotation);
    mesh.castShadow=mesh.receiveShadow=true; parent.add(mesh); return mesh;
  }
  shell(parent,key,profile,material,position) {
    return this.mesh(parent,AthleteMesh.surface(`sentinel-${key}`,profile,{sides:32,detail:3}),material,position);
  }
  joint(parent,material,size,position) {
    const mesh=this.mesh(parent,new window.THREE.SphereGeometry(1,22,14),material,position);
    mesh.scale.set(...size); return mesh;
  }
  visor() {
    const T=window.THREE;
    this.visorTime={value:0};
    return new T.ShaderMaterial({
      uniforms:{time:this.visorTime,projection:this.coating},
      side:T.DoubleSide,
      vertexShader:`varying vec2 panel;varying vec3 n;varying vec3 eye;
        void main(){panel=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`uniform float time;uniform float projection;varying vec2 panel;varying vec3 n;varying vec3 eye;
        void main(){float edge=pow(1.-abs(dot(normalize(n),normalize(eye))),1.45);
          vec2 cell=abs(fract(panel*vec2(19.,5.)+.5)-.5);float grid=smoothstep(.43,.5,max(cell.x,cell.y));
          float sweep=exp(-abs(panel.y-fract(time*.45))*18.);float wire=exp(-abs(panel.y-.79)*22.);
          float trim=smoothstep(.40,.49,abs(panel.y-.5));
          vec3 ink=vec3(.006,.038,.092)+vec3(.024,.67,1.)*(.13+grid*.13+sweep*.25+wire*.43+edge*.22+trim*.20);
          gl_FragColor=vec4(ink*mix(.63,1.,projection),1.);
          #include <encodings_fragment>
        }`
    });
  }
  arm(side) {
    const T=window.THREE, shoulder=new T.Group(), elbow=new T.Group(), glove=new T.Group();
    shoulder.position.set(side*.247,.446,.002); this.chest.add(shoulder);
    elbow.position.set(0,-.262,.007); shoulder.add(elbow);
    glove.position.set(0,-.240,.011); elbow.add(glove);
    this.joint(shoulder,this.navy,[.087,.085,.088],[0,.003,0]);
    this.shell(shoulder,'shoulder',[[-.220,.053,.050],[-.152,.069,.063],[-.066,.087,.078],[.011,.088,.082],[.065,.042,.055],[.074,0,0]],this.white);
    this.joint(elbow,this.navy,[.056,.060,.054],[0,0,0]);
    this.shell(elbow,'forearm',[[-.247,.045,.043],[-.184,.056,.054],[-.086,.069,.071],[-.040,.056,.056],[-.015,.033,.033]],this.white);
    this.mesh(elbow,AthleteMesh.strand(`sentinel-forearm-line-${side}`,[[side*.027,-.194,.050],[side*.044,-.128,.059],[side*.037,-.077,.059]],.009,.79),this.light);
    this.shell(glove,'gauntlet',[[-.153,.043,.038,.014],[-.119,.071,.055,.018],[-.055,.079,.049,.011],
      [-.009,.061,.045,.007],[.021,.045,.041,.002]],this.navy);
    this.joint(glove,this.white,[.070,.060,.022],[0,-.075,.049]);
    this.joint(glove,this.white,[.035,.062,.033],[-side*.065,-.066,.018]).rotation.z=-side*.46;
    for (const x of [-.044,-.014,.017,.046]) this.joint(glove,this.white,[.017,.034,.028],[x,-.128,.022]);
    this.mesh(glove,AthleteMesh.strand(`sentinel-glove-sig-${side}`,[[side*.054,-.060,.064],[side*.015,-.044,.072],[-side*.038,-.057,.064]],.010,.94),this.light);
    const contact=new T.Object3D(); contact.position.set(0,-.091,.061); glove.add(contact);
    return {side,shoulder,elbow,glove,contact};
  }
  leg(side) {
    const T=window.THREE, hip=new T.Group(), knee=new T.Group(), boot=new T.Group();
    hip.position.set(side*.133,0,0); this.hips.add(hip);
    knee.position.y=-.375; hip.add(knee);
    boot.position.y=-.318; knee.add(boot);
    this.shell(hip,'thigh',[[-.377,.049,.054],[-.287,.064,.066],[-.177,.088,.085],[-.070,.105,.103],[.033,.083,.083]],this.navy);
    this.shell(hip,'thigh-panel',[[-.335,.062,.078,.014],[-.239,.076,.086,.015],[-.139,.091,.098,.012],[-.055,.092,.090,.016]],this.white);
    this.joint(knee,this.navy,[.057,.061,.058],[0,.003,.002]);
    this.joint(knee,this.white,[.052,.057,.035],[0,-.005,.038]);
    this.shell(knee,'shin',[[-.312,.041,.047],[-.207,.054,.064,-.006],[-.101,.069,.073,-.013],[-.055,.055,.054,-.003]],this.white);
    this.mesh(knee,AthleteMesh.strand('sentinel-shin-trace',[[.018,-.267,.045],[.020,-.164,.060],[.022,-.097,.065]],.010,.76),this.light);
    this.mesh(boot,AthleteMesh.surface('sentinel-cleat',[[-.097,0,0,-.009],[-.072,.052,.044,-.008],
      [-.027,.069,.056,-.010],[.038,.072,.053,-.009],[.112,.076,.038,-.023],[.164,.040,.027,-.024],[.178,0,0,-.023]],{axis:'z'}),this.navy);
    this.joint(boot,this.light,[.051,.007,.115],[0,-.054,.044]);
    return {side,hip,knee,boot};
  }

  play(kind,side=1) {
    const duration=({'low-block':.42,'high-parry':.43,catch:.36,roll:.48,throw:.58})[kind];
    this.action={kind,side:Math.sign(side)||1,age:0,duration};
  }
  reset(project = true) {
    this.action=null; this.speed=0; this.clock=0;
    this.resetAge=project ? 0 : .65; this.particles.visible=project;
    this.animate(0,0);
  }
  grip(point) {
    this.arms[0].contact.getWorldPosition(this.hand);
    this.arms[1].contact.getWorldPosition(this.otherHand);
    return point.copy(this.hand).lerp(this.otherHand,.5);
  }
  animate(dt,speed,stance=0) {
    const { damp,smoothstep,lerp }=window.THREE.MathUtils;
    this.clock+=dt;
    this.speed=dt ? damp(this.speed,speed,13,dt) : speed;
    this.visorTime.value=this.clock;
    this.stepProjection(dt);
    const action=this.action;
    if (action) action.age+=dt;
    const t=action ? Math.min(1,action.age/action.duration) : 1;
    const pulse=action ? smoothstep(t,0,.25)*(1-smoothstep(t,.49,1)) : 0;
    const side=action?.side ?? 1, kind=action?.kind;
    const low=kind==='low-block' ? pulse : 0, high=kind==='high-parry' ? pulse : 0;
    const held=stance===1 ? 1 : kind==='catch' ? pulse : 0;
    const pass=kind==='roll'||kind==='throw' ? pulse : 0;
    const run=Math.min(1,this.speed/5.2), phase=this.clock*(7+this.speed*1.7);
    this.root.rotation.set(0,0,0);
    this.root.position.set(0,0,0);
    this.hips.position.set(-side*high*.035,.768+.020*run*Math.cos(phase*2)-.046*held-.05*pass-.082*low,0);
    this.chest.rotation.set(.17+held*.074+low*.17-high*.09+pass*.21,pass*side*.28,side*(.14*low+.16*high));
    this.head.rotation.set(held*.16+.07*low-.13*high,0,-side*(.12*low+.10*high));
    for (const limb of this.arms) {
      const lead=limb.side===side, stride=Math.sin(phase)*limb.side*run;
      const roll=kind==='roll';
      const wind=t<.32 ? .8 : -1.32;
      const shoulderX=-.43+stride*.26-held*.79-low*(lead ? .62 : .25)-high*(lead ? .43 : .23)+pass*(lead ? (roll ? wind : wind-1.18) : -.59);
      const shoulderZ=limb.side*(.30+low*(lead ? .60 : .38)+high*(lead ? 2.07 : .66)-held*.22+pass*.26);
      limb.shoulder.rotation.set(shoulderX,limb.side*-.11,shoulderZ);
      limb.elbow.rotation.set(lerp(.86-stride*.15-.59*(high+low),1.49,held)+(lead ? pass*.24 : 0),0,-limb.side*held*.22);
      limb.glove.rotation.set(-.13-held*.31+pass*lead*.20,limb.side*held*.22,0);
    }
    for (const limb of this.legs) {
      const stride=Math.sin(phase)*limb.side*run, reach=side===limb.side ? 1 : -.45;
      limb.hip.rotation.set(-.12+stride*.46-low*.16-high*.06*reach+pass*.19,-limb.side*.078,
        limb.side*(.11+low*.16+high*.08));
      limb.knee.rotation.set(.24+Math.max(0,stride)*.62+low*.37+held*.13+pass*.28,0,0);
      limb.boot.rotation.x=-(limb.hip.rotation.x+limb.knee.rotation.x)*.67;
    }
    let sole=1;
    for (const {hip,knee,boot} of this.legs) {
      hip.updateMatrix(); knee.updateMatrix(); boot.updateMatrix();
      this.footMatrix.copy(hip.matrix).multiply(knee.matrix).multiply(boot.matrix);
      for (const z of [-.058,.119]) sole=Math.min(sole,this.sole.set(0,-.061,z).applyMatrix4(this.footMatrix).y);
    }
    this.hips.position.y=Math.max(this.hips.position.y,.006-sole);
    if (action && t>=1) this.action=null;
  }
  stepProjection(dt) {
    this.resetAge=Math.min(.65,this.resetAge+dt);
    const t=this.resetAge/.65;
    this.coating.value=.28+.72*window.THREE.MathUtils.smoothstep(t,0,.68);
    this.particles.visible=t<1;
    if (!this.particles.visible) return;
    const pos=this.particles.geometry.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const a=i*2.39996+t*1.9,r=(.30+.14*Math.sin(i*3.2))*(1.28-t*.54);
      pos.setXYZ(i,Math.cos(a)*r,.11+(i/pos.count)*1.78+.19*t,Math.sin(a)*r);
    }
    pos.needsUpdate=true;
    this.particles.material.opacity=(1-t)*.84;
  }
}
