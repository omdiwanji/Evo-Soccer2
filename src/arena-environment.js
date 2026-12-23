/* Visual stadium pieces stay outside the collision cage. The match and preview use the same builders. */
class ArenaEnvironment {
  constructor(arena) {
    this.arena = arena;
    this.theme = arena.theme;
    this.style = arena.style;
    this.root = new window.THREE.Group();
    this.root.name = `${this.style.arena} architecture`;
    arena.group.add(this.root);
    this.time = {value:0};
    this.motion = [];
    this.boxes = new Map();
    this.reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  object(geometry,material,x,y,z,rx=0,ry=0,rz=0) {
    return addMesh(this.root,geometry,material,[x,y,z],[rx,ry,rz],false);
  }
  box(material,w,h,d,x,y,z,rz=0) {
    if (!this.boxes.has(material)) this.boxes.set(material,[]);
    this.boxes.get(material).push([x,y,z,w,h,d,rz]);
  }
  pipe(material,from,to,radius=.09) {
    const T = window.THREE;
    const a = new T.Vector3(...from), b = new T.Vector3(...to), delta = b.clone().sub(a);
    const pipe = this.object(new T.CylinderGeometry(radius,radius,delta.length(),8),material,...a.addScaledVector(delta,.5).toArray());
    pipe.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
    return pipe;
  }

  turf() {
    const T = window.THREE, c = this.style;
    const synthetic=this.theme==='neon' || this.theme==='pro';
    const material = new T.MeshPhysicalMaterial({color:c.turf,roughness:c.turfRoughness,metalness:0,specularIntensity:.25,
      normalMap:arenaGrassTexture(synthetic),normalScale:new T.Vector2(.59,.49)});
    const surfaces=this.arena.surfaces;
    // Relief stays below the contact plane so paint and physics remain aligned.
    material.displacementMap=surfaces.detail;
    material.displacementScale=.006;
    material.displacementBias=-.006;
    const stripe = {value:new T.Color(c.turf2)};
    const frost = this.theme==='ice' ? 1 : 0, circuit = this.theme==='neon' ? 1 : 0;
    const canopy=this.theme==='moss';
    material.onBeforeCompile = shader=>{
      shader.uniforms.turfStripe = stripe;
      shader.uniforms.wornSurface={value:surfaces.substrate};
      shader.uniforms.pitchDetail={value:surfaces.detail};
      if (canopy) shader.uniforms.canopyTime=this.time;
      Object.assign(shader.uniforms,this.arena.lighting.uniforms,this.arena.grass.uniforms);
      shader.vertexShader = 'varying vec2 bladeUV;varying vec3 fieldWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nbladeUV=position.xy;fieldWorld=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader = ARENA_GOAL_SURFACE+`
        uniform vec3 turfStripe;varying vec2 bladeUV;varying vec3 fieldWorld;
        ${canopy ? 'uniform float canopyTime;' : ''}
        uniform sampler2D grassContact, wornSurface, pitchDetail;uniform vec2 grassExtent;
        float turfHash(vec2 cell) {return fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.54);}
        float turfNoise(vec2 p) {
          vec2 a=floor(p),s=fract(p);s=s*s*(3.-2.*s);
          return mix(mix(turfHash(a),turfHash(a+vec2(1.,0.)),s.x),
                     mix(turfHash(a+vec2(0.,1.)),turfHash(a+1.),s.x),s.y);
        }
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float grain=texture2D(normalMap,vNormalMapUv).a-.5;
        float broad=turfNoise(bladeUV*.75), fine=turfNoise(bladeUV*6.);
        float mowerEdge=(fine-.5)*.018+(broad-.5)*.015;
        float stripe=smoothstep(.229,.273,abs(fract(bladeUV.y*.216+.5)-.5)+mowerEdge);
        float crosscut=smoothstep(.20,.28,abs(fract(bladeUV.x*.202)-.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,turfStripe,stripe*.82+crosscut*.08)
          *(.935+broad*.097+fine*.055+grain*.51);
        float goalWear=smoothstep(18.1,22.0,abs(bladeUV.y)+broad*.65)
          *(1.-smoothstep(1.8,5.3,abs(bladeUV.x)+fine*.68));
        float boxWear=goalWear*(.38+.62*turfNoise(bladeUV*vec2(2.1,.87)));
        vec2 boot=bladeUV*vec2(6.8,4.7)+vec2(bladeUV.y*3.7,0.);
        vec2 drag=fract(boot)-.5;
        float scrape=smoothstep(.68,.88,turfHash(floor(boot)))
          *(1.-smoothstep(.05,.31,abs(drag.x)))*(1.-smoothstep(.18,.48,abs(drag.y)));
        vec3 wearTint=diffuseColor.rgb*vec3(1.23,1.01,.83)+vec3(.011,.009,.005);
        diffuseColor.rgb=mix(diffuseColor.rgb,wearTint,boxWear*(.55+scrape*.4));
        float edge=smoothstep(10.,12.9,abs(bladeUV.x))+smoothstep(20.,23.,abs(bladeUV.y));
        vec2 rut=vec2(bladeUV.x+bladeUV.y*.23,bladeUV.y-bladeUV.x*.21)*vec2(3.7,2.45);
        vec2 tread=fract(rut)-.5;
        float sampleTread=turfHash(floor(rut)+17.);
        float stud=max(abs(tread.x+sin(tread.y*8.)*.062),abs(tread.y*.43));
        float imprint=(1.-smoothstep(.07,.21,stud))*smoothstep(.85,.99,sampleTread);
        float fieldUse=clamp(boxWear*.71+edge*.31+exp(-dot(bladeUV,bladeUV)*.17)*.42,.0,.88);
        diffuseColor.rgb*=1.-imprint*fieldUse*.26;
        float grainBand=sin(bladeUV.x*61.+sin(bladeUV.y*16.3)*2.4)
          *(1.-smoothstep(.2,2.,fwidth(bladeUV.x)*61.));
        diffuseColor.rgb*=1.+grainBand*(.016+fine*.029);
        ${synthetic ? `
          vec2 panel=abs(fract((bladeUV+vec2(1.0,1.42))*vec2(.275,.167))-.5);
          float splice=1.-smoothstep(.002,.009+fwidth(panel.x),panel.x);
          splice=max(splice,1.-smoothstep(.002,.008+fwidth(panel.y),panel.y));
          diffuseColor.rgb*=1.-splice*.083;
        ` : ''}
        diffuseColor.rgb+=vec3(.028,.046,.061)*fine*clamp(edge,0.,1.)*${frost}.;
        float trace=1.-smoothstep(.016,.036,min(abs(fract(bladeUV.y*1.13)-.5),abs(fract(bladeUV.x*1.13)-.5)));
        diffuseColor.rgb+=vec3(.012,.096,.17)*trace*clamp(edge*.46,0.,.59)*${circuit}.;
        ${canopy ? `
          vec2 shade=bladeUV*vec2(.48,.72)+vec2(sin(canopyTime*.52),cos(canopyTime*.40))*.17;
          float canopyShade=smoothstep(.39,.67,turfNoise(shade)*.62+turfNoise(shade*1.93+8.)*.38);
          diffuseColor.rgb*=mix(vec3(.96,.985,.94),vec3(1.055,1.043,1.012),canopyShade);
        ` : ''}
        float compression=texture2D(grassContact,(fieldWorld.xz/grassExtent+1.)*.5).r;
        vec4 relief=texture2D(pitchDetail,(bladeUV/(2.*grassExtent)+.5)*vec2(5.,9.));
        vec3 grit=texture2D(wornSurface,bladeUV*.79).rgb;
        float erosion=smoothstep(.61,.94,relief.b+.36*fieldUse+.13*compression+.07*imprint);
        diffuseColor.rgb*=mix(vec3(.85,.89,.92),vec3(1.16,1.11,1.04),relief.r);
        diffuseColor.rgb=mix(diffuseColor.rgb,grit,erosion*(.08+.43*fieldUse));
        diffuseColor.rgb*=1.-compression*.29;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+grain*.084+(fine-.5)*.024+boxWear*.026+imprint*.035-compression*.018+(relief.g-.5)*.13,.90,1.);
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if (arenaCue>.001) {
          float margin=arenaCueStyle==4 ? clamp(edge*.92,.11,1.) : 1.;
          float kinetic=arenaCueStyle==0 ? 0. : arenaProjection(fieldWorld,0.);
          totalEmissiveRadiance+=arenaCueTint*arenaCue*margin*kinetic*.16;
        }
      `);
    };
    material.customProgramCacheKey=()=>`evo-turf-${this.theme}`;
    return material;
  }

  build() {
    const builders = {pro:'championship',favela:'forge',ice:'glacier'};
    if (Object.hasOwn(builders,this.theme)) {
      this[builders[this.theme]]();
      this.horizon();
    }
    this.goalSurrounds();
    for (const [material,forms] of this.boxes) arenaInstances(this.root,new window.THREE.BoxGeometry(),material,forms);
    this.boxes.clear();
  }

  horizon() {
    const T=window.THREE, {theme,style}=this;
    const shell=mat(style.stone,.77,.15), shadow=mat(style.wall,.88,.06), shine=glow(style.glow,.48);
    const cones=[], ridge=[], panes=[], ribs=[];
    for (const end of [-1,1]) {
      for (let i=0;i<9;i++) {
        const x=(i-4)*9.1, n=seeded(i+end*72), outer=end*(45+n*14);
        if (theme==='favela') {
          ridge.push([x,2+n*2.2,outer,3.3+n*4,5.5+n*10,5+n*4,.20]);
          if (i%2) this.box(shine,1.65,.38,.14,x,1.71,outer-end*3.8);
        } else if (theme==='ice') {
          cones.push([x,3+n*2,outer,3.4+n*4.6,8+n*10,5.5+n*5,(n-.5)*.33]);
          ridge.push([x+2.2,1.55,outer-end*8,2.2+n*2.4,4.4+n*8,1.5,(.5-n)*.65]);
        } else {
          const endWall=end*33.15;
          this.box(shell,8.97,12,.76,x,6,endWall);
          this.box(shadow,6.82,3.88,.79,x,2.26,endWall-end*.19);
          this.box(shine,6.62,.12,.09,x,4.35,endWall-end*.63);
          panes.push([x,8.56,endWall-end*.49,7.2,1.92,.086]);
          for (const sign of [-1,1]) ribs.push([x+sign*3.47,8.58,endWall-end*.58,.09,2.11,.12]);
        }
      }
    }
    const land=theme==='ice' ? mat(0xcbe4ef,.76,.03) : shell;
    arenaInstances(this.root,new T.ConeGeometry(1,2,6),land,cones);
    arenaInstances(this.root,new T.IcosahedronGeometry(1,0),theme==='ice' ? mat(0x79adc6,.43,.21) : shadow,ridge);
    arenaInstances(this.root,new T.BoxGeometry(),shine,panes);
    arenaInstances(this.root,new T.BoxGeometry(),shell,ribs);
  }

  forge() {
    const T = window.THREE, basalt = mat(0x211c25,.89,.18), ribs = mat(0x45333b,.72,.22), magma = glow(0xff5e19,2.3);
    for (const side of [-1,1]) {
      this.box(basalt,2.9,8.7,72,side*23,4.3,0);
      for (let n=0;n<9;n++) {
        const z=(n-4)*7.85, h=12+seeded(n+14)*4.25;
        this.object(new T.CylinderGeometry(1.32,2.05,h,6),basalt,side*19.7,h/2,z,0,.37);
        this.object(new T.CylinderGeometry(1.46,1.07,.42,6),ribs,side*19.7,h*.69,z,0,.37);
        this.box(magma,.08,h*.59,.29,side*18.29,h*.38,z+.15);
        this.object(new T.RingGeometry(.83,1.55,6),magma,side*19.6,.12,z,-Math.PI/2);
      }
    }
    for (const z of [-28,0,28]) {
      this.object(new T.TorusGeometry(19.9,.37,8,40,Math.PI),ribs,0,3,z);
      this.object(new T.TorusGeometry(19.25,.046,6,40,Math.PI),magma,0,3,z);
    }
    this.particles(0xff884d,128,{size:.16,opacity:.8,ceiling:10,rate:2.1,spread:6});
  }

  glacier() {
    const T = window.THREE;
    const ice = new T.MeshPhysicalMaterial({color:0x72c6eb,metalness:.13,roughness:.20,clearcoat:.67,transparent:true,opacity:.72,depthWrite:false});
    const snow = mat(0xd4efff,.84);
    for (const side of [-1,1]) {
      for (let i=0;i<14;i++) {
        const z=(i-6.5)*5.9, x=side*(17+seeded(i+88)*6), h=3+seeded(i+22)*8;
        this.object(new T.ConeGeometry(1+seeded(i+41)*1.17,h,5),ice,x,h*.42,z,0,i*.85,side*(seeded(i)*.57-.22));
      }
      for (let i=0;i<7;i++) {
        const h=13+seeded(i+3)*18;
        this.object(new T.ConeGeometry(h*.57,h,5),snow,side*(34+seeded(i+5)*18),h*.40,(i-3)*15,0,i*.82);
      }
    }
    const strut = glow(0x96ccea,.21);
    for (const z of [-29,-14,0,14,29]) this.object(new T.TorusGeometry(18.6,.097,6,52,Math.PI),strut,0,-.2,z);
    this.particles(0xe5f8ff,160,{size:.155,opacity:.72,ceiling:13,rate:-.72,spread:7});
  }

  championship() {
    const T = window.THREE;
    const steel=mat(0x172339,.66,.40), panel=mat(0xb5c9dd,.48,.20);
    const line=glow(0xc8e5ff,2.1), blue=glow(0x368dff,1.38);
    for (const side of [-1,1]) {
      this.box(steel,2.2,16,64,side*23.8,8,0);
      for (const z of [-25,-17,-9,-1,7,15,23]) {
        this.box(panel,.42,7.6,6.9,side*22.5,7.6,z);
        this.box(blue,.08,.105,6.8,side*22.25,10.5,z);
      }
    }
    this.box(steel,48,.35,64,0,14.25,0);
    for (const x of [-10,0,10]) for (const z of [-16,0,16]) {
      this.object(new T.TorusGeometry(4.8,.115,8,6),line,x,13.6,z,-Math.PI/2,0,Math.PI/6);
      this.object(new T.TorusGeometry(4.38,.047,8,6),blue,x,13.61,z,-Math.PI/2,0,Math.PI/6);
    }
  }

  particles(color,count,{size,opacity,ceiling,rate,spread}) {
    const T=window.THREE;
    const geometry=new T.BufferGeometry();
    const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',positions);
    const points=new T.Points(geometry,new T.PointsMaterial({color,size,opacity,transparent:true,depthWrite:false}));
    points.frustumCulled=false;
    this.root.add(points);
    const drift=()=>{
      const t=this.time.value;
      for (let i=0;i<count;i++) {
        const side=i%2 ? 1 : -1, seed=seeded(i+4);
        const y=((seeded(i+16)*ceiling+t*rate*(.71+seed*.63))%ceiling+ceiling)%ceiling;
        const x=side*(this.arena.halfWidth+2.5+seed*spread+Math.sin(t+i)*.66);
        positions.setXYZ(i,x,y+.14,(seeded(i+44)-.5)*65+Math.sin(i+t*.43)*.82);
      }
      positions.needsUpdate=true;
    };
    this.motion.push(drift);
    drift();
  }

  goalSurrounds() {
    if (this.theme==='moss') return;
    const T=window.THREE, c=this.style;
    const metal=mat(c.stone,.42,.36), trim=glow(c.glow,c.emissive*1.4);
    this.arena.lighting.bind(trim,{color:'line',emissive:'line'},{emissiveIntensity:'lamps'});
    for (const end of [-1,1]) {
      const z=end*(this.arena.halfLength+1.18);
      const cap=this.theme==='pro' ? 3.54 : this.theme==='ice' ? 4.05 : 3.75;
      for (const side of [-1,1]) {
        this.pipe(metal,[side*3.88,.10,z],[side*3.48,cap-.52,z],.16);
        this.pipe(trim,[side*3.5,cap-.54,z],[side*2.45,cap,z],.065);
        if (this.theme==='ice') this.object(new T.ConeGeometry(.47,2.05,6),metal,side*4.01,1.04,z,0,.5,side*.24);
      }
      this.pipe(trim,[-2.46,cap,z],[2.46,cap,z],.075);
    }
  }

  step(dt) {
    if (this.reduced) return;
    this.time.value+=dt;
    for (const animate of this.motion) animate();
  }
}
