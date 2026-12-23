const ARENA_LIGHTING = {
  neon: {
    spots:[[-17,11,-12,0x18bfff],[17,11,-12,0x3458ff],[-17,11,14,0x23dcff],[17,11,14,0x3e79ff]],
    power:12, shafts:.045, haze:0x12285a, bloom:.060, bloomThreshold:1.22, grade:[.93,1.015,1.08], disk:[.65,.54,-.54], diskColor:0x88adff
  },
  ocean: {
    spots:[[-17.8,11,-15,0xffdfbc],[17.8,11,-15,0x9bcaff],[-17.8,11,15,0xffe7c7],[17.8,11,15,0xbadfff]],
    power:8.2, shafts:.018, haze:0x9ac7ea, bloom:.026, bloomThreshold:1.30, grade:[1.026,1.009,.978], disk:[-.67,.53,.48], diskColor:0xffe5b9
  },
  favela: {
    spots:[[-17,10,-14,0xff501e],[17,10,-14,0xf8a657],[-17,10,14,0xffa045],[17,10,14,0xcd4023]],
    power:12, shafts:.044, haze:0xa63e23, bloom:.042, bloomThreshold:1.23, grade:[1.06,1.005,.955], disk:[-.51,.28,-.82], diskColor:0xe1894e
  },
  ice: {
    spots:[[-16,13,-15,0xc1eeff],[16,13,-15,0x8eafff],[-16,13,15,0xe9f9ff],[16,13,15,0x70d4ff]],
    power:1.05, angle:.83, shafts:.012, haze:0x638db6, bloom:.012, bloomThreshold:1.43, grade:[.975,1.005,1.025], disk:[-.55,.73,.41], diskColor:0xe4f9ff
  },
  pro: {
    spots:[[-15,13,-14,0xf4f9ff],[15,13,-14,0xa3c6ff],[-15,13,14,0xceecff],[15,13,14,0xf5fbff]],
    power:1.15, angle:.82, shafts:.014, haze:0x46567f, bloom:.014, bloomThreshold:1.42, grade:[.99,1.005,1.015], disk:[0,1,0], diskColor:0xb4c7e7
  },
  moss: {
    spots:[[-17,11,-16,0xffdfb2],[17,11,-16,0xcfeaff],[-17,11,16,0xffe8bb],[17,11,16,0xcfeaff]],
    power:8.4, shafts:.018, haze:0xa3bd8a, bloom:.028, bloomThreshold:1.29, grade:[1.022,1.015,.959], disk:[-.52,.78,.39], diskColor:0xffe3a9
  }
};

const GOAL_LIGHTING_DURATION = 4.15;
const GOAL_LIGHTING_RETURN = .48;
const GOAL_ARENA_LOOKS = {
  grid:    {id:1, light:0x36d5ff, rim:0x1d67ff, sky:0x02091f, fog:0x091938, line:0x37ddff, fill:.25, key:.45, lamps:1.52, fogScale:.86, exposure:.94, bloom:.100, grade:[.87,1.01,1.14]},
  wave:    {id:2, light:0x57e6df, rim:0x267cb5, sky:0x062841, fog:0x136575, line:0x8ef2eb, fill:.64, key:.68, lamps:1.12, fogScale:.72, exposure:1.02, bloom:.068, grade:[.85,1.055,1.08]},
  solar:   {id:3, light:0xffa35d, rim:0xec492c, sky:0x4b1720, fog:0x784235, line:0xffc884, fill:.66, key:.92, lamps:1.32, fogScale:.83, exposure:1.025,bloom:.078, grade:[1.09,1.01,.86]},
  shatter: {id:4, light:0xc9f2ff, rim:0x77b1ff, sky:0x2d547a, fog:0x779bbe, line:0xe0f8ff, fill:.84, key:.97, lamps:1.17, fogScale:.72, exposure:1.03, bloom:.065, grade:[.93,1.04,1.12]},
  shock:   {id:5, light:0xe0f5ff, rim:0x568bff, sky:0x243555, fog:0x415375, line:0xd1e7ff, fill:.65, key:.84, lamps:1.36, fogScale:.91, exposure:1.01, bloom:.075, grade:[.95,1.025,1.08]},
  pollen:  {id:6, light:0xf3e2a0, rim:0x87d7a6, sky:0x354833, fog:0x697850, line:0xc9efaf, fill:.76, key:.92, lamps:1.1, fogScale:.88, exposure:1.015,bloom:.056, grade:[1.04,1.055,.9]},
  'evo-grid':{id:7,light:0xe5f6ff,rim:0x188cff,sky:0x121a2f,fog:0x253b59,line:0x65ceff,fill:.72,key:.88,lamps:1.30,fogScale:1,exposure:1,bloom:.063,grade:[.95,1.02,1.066]}
};

/* World coordinates keep the same projected pattern on the turf and glass. */
const ARENA_GOAL_SURFACE = `
  uniform float arenaCue;
  uniform float arenaCueTime;
  uniform int arenaCueStyle;
  uniform vec3 arenaCueTint;
  float arenaProjection(vec3 p, float wall) {
    float t=arenaCueTime;
    vec2 field=p.xz+vec2(p.y*.88,-p.y*.77);
    if (arenaCueStyle==1) {
      float race=1.-smoothstep(.02,.115,abs(fract(field.x*.13+field.y*.087-t*1.17)-.5));
      float wire=1.-smoothstep(.020,.045,min(abs(fract(field.x*.46)-.5),abs(fract(field.y*.46)-.5)));
      return (.16+race*.79)*mix(wire,1.,wall*.54);
    }
    if (arenaCueStyle==2) {
      vec2 cell=field*.91+vec2(sin(field.y*.77+t*1.3),cos(field.x*.62-t*1.4))*.66;
      float caustic=sin(cell.x+t*.74)*cos(cell.y-t*.81)+sin(cell.x-cell.y+t*1.03)*.42;
      return pow(1.-min(1.,abs(caustic)),10.)*.78+max(0.,sin(field.y*.26+t*1.7))*.14;
    }
    if (arenaCueStyle==3) {
      float thermal=pow(.5+.5*sin(field.x*.31+field.y*.23-t*2.1+sin(field.y*.63+t)*.42),4.);
      return thermal*.71+wall*.24;
    }
    if (arenaCueStyle==4) {
      vec2 crystal=fract(field*vec2(.88,1.58)+.21*sin(floor(field*.88)*4.2))-.5;
      float veins=min(abs(crystal.x),min(abs(crystal.y*.69+crystal.x),abs(crystal.y*.69-crystal.x)));
      return (1.-smoothstep(.015,.088,veins))*.69+pow(abs(crystal.y)*2.,3.)*.26;
    }
    if (arenaCueStyle==7) {
      vec2 grid=abs(fract(field*vec2(.49,.63))-.5);
      float rail=1.-smoothstep(.015,.069,min(grid.x,grid.y));
      float scan=exp(-22.*abs(fract(abs(field.y)*.092-t*.62)-.5));
      return rail*.41+scan*.62;
    }
    return .17+.21*pow(.5+.5*sin(field.x*.29+field.y*.48-t*1.5),3.);
  }
`;

class ArenaLighting {
  constructor(arena) {
    const T=window.THREE;
    this.arena=arena;
    this.preset=ARENA_LIGHTING[arena.theme];
    this.time={value:0};
    this.uniforms={arenaCue:{value:0},arenaCueTime:{value:0},arenaCueStyle:{value:0},arenaCueTint:{value:new T.Color()}};
    this.grade=new T.Vector3(...this.preset.grade);
    this.bloom=this.preset.bloom;
    this.bloomThreshold=this.preset.bloomThreshold;
    this.up=new T.Vector3(0,1,0);
    this.rigDirection=new T.Vector3();
    this.bindings=[];
    this.spots=[];
    this.reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.override=null;
    this.mix=0;
    this.returnTime=0;
  }

  build() {
    const T=window.THREE, {group,style,scene,halfWidth,halfLength}=this.arena;
    const hemi=new T.HemisphereLight(...style.fill);
    const [tint,power,x,y,z]=style.key;
    const key=new T.DirectionalLight(tint,power);
    key.position.set(x,y,z);
    key.castShadow=true;
    const pixels=['pro','ocean'].includes(this.arena.theme) ? 1536 : 1024;
    key.shadow.mapSize.set(pixels,pixels);
    Object.assign(key.shadow.camera,{left:-27,right:27,top:30,bottom:-29,near:1,far:94});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias=.022;
    key.shadow.bias=-.00014;
    const rim=new T.DirectionalLight(style.line,this.arena.theme==='neon' ? .43 : .38);
    rim.position.set(-x,7.5,-z);
    group.add(hemi,key,rim);
    this.bind(hemi,{color:'light',groundColor:'rim'},{intensity:'fill'});
    this.bind(key,{color:'light'},{intensity:'key'});
    this.bind(rim,{color:'rim'},{intensity:'lamps'});
    this.bind(scene.background,{self:'sky'});
    this.bind(scene.fog,{color:'fog'},{near:'fogScale',far:'fogScale'});

    const cone=new T.ConeGeometry(6.25,1,24,1,true);
    cone.translate(0,-.5,0);
    for (const [px,py,pz,color] of this.preset.spots) {
      const lamp=new T.SpotLight(color,this.preset.power,43,this.preset.angle ?? .58,.88,1.54);
      lamp.position.set(px,py,pz);
      const target=lamp.target;
      target.position.set(Math.sign(px)*halfWidth*.57,.015,Math.sign(pz)*halfLength*.51);
      group.add(lamp,target);
      const material=new T.ShaderMaterial({
        uniforms:{color:{value:new T.Color(color)},haze:{value:new T.Color(this.preset.haze)},strength:{value:this.preset.shafts}},
        vertexShader:`varying vec3 n;varying vec3 eye;varying vec2 along;
          void main(){along=uv;n=normalize(normalMatrix*normal);vec4 v=modelViewMatrix*vec4(position,1.);
          eye=-v.xyz;gl_Position=projectionMatrix*v;}`,
        fragmentShader:`uniform vec3 color;uniform vec3 haze;uniform float strength;varying vec3 n;varying vec3 eye;varying vec2 along;
          void main(){float soft=pow(abs(dot(normalize(n),normalize(eye))),1.45);
          float fade=smoothstep(.04,.48,along.y)*(1.-smoothstep(.84,1.,along.y));
          gl_FragColor=vec4(mix(haze,color,.78),strength*fade*soft);
          #include <encodings_fragment>
          }`,
        side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false
      });
      const shaft=new T.Mesh(cone,material);
      shaft.position.copy(lamp.position);
      shaft.renderOrder=2;
      const housing=new T.Mesh(new T.BoxGeometry(1.06,.34,.61),new T.MeshStandardMaterial({
        color:0x29354a,roughness:.42,metalness:.61,emissive:color,emissiveIntensity:.38
      }));
      housing.position.copy(lamp.position);
      group.add(shaft,housing);
      const spot={lamp,shaft,housing,target,baseX:target.position.x,baseZ:target.position.z};
      this.spots.push(spot);
      this.alignSpot(spot);
      const tone=this.spots.length%2 ? 'light' : 'rim';
      this.bind(lamp,{color:tone},{intensity:'lamps'});
      this.bind(housing.material,{emissive:'line'},{emissiveIntensity:'lamps'});
      this.bind(material.uniforms.color,{value:tone});
      this.bind(material.uniforms.haze,{value:'fog'});
      this.bind(material.uniforms.strength,{}, {value:'lamps'});
    }
    this.makeParticles();
  }

  alignSpot({lamp,shaft,housing,target}) {
    const aim=this.rigDirection.copy(lamp.position).sub(target.position);
    shaft.scale.y=aim.length();
    shaft.quaternion.setFromUnitVectors(this.up,aim.normalize());
    housing.quaternion.copy(shaft.quaternion);
  }

  bind(object,colors,numbers={}) { this.bindings.push({object,colors,numbers}); }

  cue(item,team,origin) {
    const look=GOAL_ARENA_LOOKS[item.style];
    return {style:item.style,accent:look?.line ?? (team==='blue' ? 0x00a8ff : 0xf4f9ff),
      origin:origin.clone(),duration:GOAL_LIGHTING_DURATION,lightTime:this.time.value,
      sceneryTime:this.arena.environment?.time.value ?? 0};
  }

  play(cue,renderer) {
    const T=window.THREE;
    this.restore();
    const look=GOAL_ARENA_LOOKS[cue.style] ?? {id:0,light:cue.accent,rim:cue.accent,sky:this.arena.style.sky,fog:this.arena.style.fog,
      line:cue.accent,fill:.93,key:1.03,lamps:1.28,fogScale:1,exposure:1,bloom:this.bloom+.014,grade:this.preset.grade};
    const target=Object.fromEntries(['light','rim','sky','fog','line'].map(role=>[role,new T.Color(look[role])]));
    const bindings=this.bindings.map(({object,colors,numbers})=>({
      object,
      colors:Object.entries(colors).map(([key,role])=>[key,(key==='self' ? object : object[key]).clone(),target[role]]),
      numbers:Object.entries(numbers).map(([key,role])=>[key,object[key],look[role]])
    }));
    const baseline={exposure:renderer.toneMappingExposure,grade:this.grade.clone(),bloom:this.bloom,threshold:this.bloomThreshold};
    this.override={cue,look,bindings,renderer,baseline,grade:new T.Vector3(...look.grade)};
    this.age=0;
    this.time.value=cue.lightTime;
    this.uniforms.arenaCueStyle.value=look.id;
    this.uniforms.arenaCueTint.value.copy(target.line);
    this.particles.material.uniforms.tint.value.copy(target.rim);
    this.particles.material.uniforms.effect.value=look.id;
    this.apply(0);
    this.sweepSpots();
  }

  apply(mix) {
    const {look,bindings,renderer,baseline,grade}=this.override;
    const {lerp}=window.THREE.MathUtils;
    this.mix=mix;
    const pulse=look.id===1 && !this.reducedMotion ? .83+.17*Math.sin(this.age*9.2)**2 : 1;
    for (const {object,colors,numbers} of bindings) {
      for (const [key,base,tint] of colors) (key==='self' ? object : object[key]).copy(base).lerp(tint,mix);
      const deckPulse=object.isSpotLight && this.arena.theme==='ocean' && !this.reducedMotion
        ? .86+.19*Math.sin(this.age*4.5-object.position.z*.16)**2 : 1;
      for (const [key,base,scale] of numbers) object[key]=base*lerp(1,scale*(object.isSpotLight ? pulse*deckPulse : 1),mix);
    }
    this.grade.copy(baseline.grade).lerp(grade,mix);
    this.bloom=lerp(baseline.bloom,look.bloom,mix);
    this.bloomThreshold=baseline.threshold+mix*.10;
    renderer.toneMappingExposure=baseline.exposure*lerp(1,look.exposure,mix);
    this.uniforms.arenaCue.value=mix;
    this.uniforms.arenaCueTime.value=this.reducedMotion ? .65 : this.age;
    this.particles.visible=mix>.006 && [2,3,4,6].includes(look.id);
  }

  release() {
    if (!this.override) return false;
    if (this.mix<.001) { this.restore(); return false; }
    this.returnTime=GOAL_LIGHTING_RETURN;
    this.startingMix=this.mix;
    return true;
  }

  restore() {
    if (this.override) this.apply(0);
    this.override=null;
    this.returnTime=0;
    this.uniforms.arenaCueStyle.value=0;
    this.uniforms.arenaCueTime.value=0;
  }

  step(dt) {
    const {smoothstep}=window.THREE.MathUtils;
    if (!this.reducedMotion) this.time.value+=dt;
    if (this.override) {
      this.age+=dt;
      if (this.returnTime>0) {
        this.returnTime=Math.max(0,this.returnTime-dt);
        this.apply(this.startingMix*smoothstep(this.returnTime,0,GOAL_LIGHTING_RETURN));
        if (!this.returnTime) this.restore();
      } else {
        const {duration}=this.override.cue;
        const flash=this.override.look.id===0;
        const fadeIn=this.reducedMotion ? .55 : flash ? .18 : .34;
        const strength=smoothstep(this.age,0,fadeIn)*(1-smoothstep(this.age,duration-1.05,duration));
        this.apply(flash ? strength*(.38+.62*Math.exp(-Math.max(0,this.age-.22)*3.1)) : strength);
        if (this.age>=duration) this.restore();
      }
    }
    this.sweepSpots();
  }

  sweepSpots() {
    if (this.reducedMotion) return;
    for (const [i,spot] of this.spots.entries()) {
      const span=this.arena.theme==='neon' ? .96 : .74;
      const phase=this.time.value*(.31+i*.043)+i*1.82;
      spot.target.position.set(spot.baseX+Math.sin(phase)*span,.015,spot.baseZ+Math.cos(phase*.79)*span);
      this.alignSpot(spot);
    }
  }

  makeParticles() {
    const T=window.THREE, geometry=new T.BufferGeometry(), count=192;
    const positions=new Float32Array(count*3);
    for (let i=0;i<count;i++) {
      positions[i*3]=((i*.754877666)%1)*2-1;
      positions[i*3+1]=(i*.56984029)%1;
      positions[i*3+2]=((i*.438578026)%1)*2-1;
    }
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));
    const material=new T.ShaderMaterial({
      uniforms:{cue:this.uniforms.arenaCue,time:this.uniforms.arenaCueTime,tint:{value:new T.Color()},effect:{value:0},
        field:{value:new T.Vector2(this.arena.halfWidth,this.arena.halfLength)}},
      vertexShader:`uniform int effect;uniform float time;uniform vec2 field; varying float opacity;
        void main(){vec3 p=position;float cycle=fract(p.y+time*(effect==3 ? .42 : .26));
        if(effect==2) {
          if(abs(p.x)>abs(p.z)) p.x=sign(p.x)*(.94+abs(p.x)*.10);
          else p.z=sign(p.z)*(.94+abs(p.z)*.10);
        }
        p.xz*=field;p.x+=sin(time+p.x+p.z)*cycle*.84;
        p.y=.13+cycle*(effect==3 ? 7.7 : effect==4 ? 2.3 : 3.8);
        opacity=smoothstep(0.,.22,cycle)*(1.-smoothstep(.68,1.,cycle));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp((effect==3 ? 63. : 260.)/max(1.,-eye.z),1.0,30.);
        gl_Position=projectionMatrix*eye;}`,
      fragmentShader:`uniform vec3 tint;uniform int effect;uniform float cue; varying float opacity;
        void main(){float r=length(gl_PointCoord-.5)*2.;float profile=1.-smoothstep(.04,1.,r);
        gl_FragColor=vec4(tint,cue*opacity*pow(profile,effect==3 ? 1.25 : 2.75)*(effect==3 ? .84 : .34));
        #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false
    });
    this.particles=new T.Points(geometry,material);
    this.particles.frustumCulled=false;
    this.particles.visible=false;
    this.arena.group.add(this.particles);
  }
}

class AdaptiveResolution {
  constructor(ceiling) {
    this.ceiling=ceiling;
    this.floor=Math.min(.67,ceiling);
    this.scale=ceiling;
    this.average=1/60;
    this.pressure=0;
    this.headroom=0;
  }

  step(dt) {
    if (dt<=0 || dt>.2) return false;
    this.average+=(dt-this.average)*(1-Math.exp(-dt*4));
    this.pressure=this.average>1/43 ? this.pressure+dt : 0;
    this.headroom=this.average<1/55 ? this.headroom+dt : 0;
    const before=this.scale;
    if (this.pressure>.75) this.scale=Math.max(this.floor,this.scale-.16);
    else if (this.headroom>3) this.scale=Math.min(this.ceiling,this.scale+.08);
    if (this.scale===before) return false;
    this.pressure=this.headroom=0;
    return true;
  }
}

/* A single HDR buffer keeps arena grading and bloom separate from the HTML HUD. */
class ArenaPostProcessing {
  constructor(renderer) {
    const T=window.THREE;
    this.renderer=renderer;
    this.enabled=Boolean(renderer.capabilities?.isWebGL2 && renderer.extensions?.has('EXT_color_buffer_float'));
    if (!this.enabled) return;
    this.size=new T.Vector2();
    this.target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true});
    this.venueDepth=new T.DepthTexture(1,1,T.UnsignedIntType);
    const gl=renderer.getContext();
    const sampleCounts=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
    this.antialias=sampleCounts?.includes(2) ? 2 : 0;
    this.screen=new T.Scene();
    this.camera=new T.Camera();
    this.material=new T.ShaderMaterial({
      uniforms:{sceneColor:{value:this.target.texture},pixel:{value:new T.Vector2()},grade:{value:new T.Vector3(1,1,1)},
        bloom:{value:0},bloomThreshold:{value:1.26}},
      vertexShader:`varying vec2 screenUV;void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`uniform sampler2D sceneColor;uniform vec2 pixel;uniform vec3 grade;uniform float bloom;uniform float bloomThreshold;varying vec2 screenUV;
        vec3 bright(vec2 offset){vec3 c=texture2D(sceneColor,screenUV+offset*pixel).rgb;
          float energy=dot(c,vec3(.2126,.7152,.0722));
          return min(c,vec3(2.)) * smoothstep(bloomThreshold,bloomThreshold+.92,energy); }
        void main(){
          vec3 base=texture2D(sceneColor,screenUV).rgb;
          vec3 halo=(bright(vec2(4.,0.))+bright(vec2(-4.,0.))+bright(vec2(0.,4.))+bright(vec2(0.,-4.)))*.14;
          halo+=(bright(vec2(8.,5.))+bright(vec2(-8.,5.))+bright(vec2(8.,-5.))+bright(vec2(-8.,-5.)))*.11;
          gl_FragColor=vec4(max(vec3(0.),base*grade+min(halo,vec3(.85))*bloom),1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
      depthTest:false,depthWrite:false
    });
    const panel=new T.Mesh(new T.PlaneGeometry(2,2),this.material);
    panel.frustumCulled=false;
    this.screen.add(panel);
  }

  setScale(scale) {
    if (!this.enabled) return;
    const samples=scale>=1 ? this.antialias : 0;
    if (this.target.samples===samples) return;
    this.target.dispose();
    this.target.samples=samples;
  }

  render(scene,camera,lighting) {
    const r=this.renderer;
    if (!this.enabled || !lighting) { r.render(scene,camera); return; }
    const deepHorizon=['ocean','moss'].includes(lighting.arena.theme);
    const depth=deepHorizon ? this.venueDepth : null;
    if (this.target.depthTexture!==depth) {
      this.target.dispose();
      this.target.depthTexture=depth;
    }
    const {x,y}=r.getDrawingBufferSize(this.size);
    if (this.target.width!==x || this.target.height!==y) this.target.setSize(x,y);
    this.material.uniforms.pixel.value.set(1/x,1/y);
    this.material.uniforms.grade.value.copy(lighting.grade);
    this.material.uniforms.bloom.value=lighting.bloom;
    this.material.uniforms.bloomThreshold.value=lighting.bloomThreshold;
    r.setRenderTarget(this.target);
    r.render(scene,camera);
    r.setRenderTarget(null);
    r.render(this.screen,this.camera);
  }
}
