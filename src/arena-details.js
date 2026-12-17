const VENUE_STRUCTURE = {
  favela:{level:6.5,upper:10,skin:0x493139,rail:0xff8950,cabin:0x36252e,supports:'forge'},
  ice:{level:6.65,upper:10.5,skin:0x698eaa,rail:0xbfecff,cabin:0x32556a,supports:'arch'},
  pro:{level:7.1,upper:11.25,skin:0x2c405d,rail:0xc4e7ff,cabin:0x182840,supports:'lattice'}
};

function arenaBoardNormalMap() {
  const T=window.THREE, tiles=64, bytes=new Uint8Array(tiles*tiles*4);
  const height=(x,y)=>{
    const u=x/tiles*Math.PI*2, v=y/tiles*Math.PI*2;
    return Math.sin(u*7+Math.sin(v*3))*.34+Math.cos(v*14-u*6)*.24;
  };
  for (let y=0;y<tiles;y++) for (let x=0;x<tiles;x++) {
    const normalX=(height(x-1,y)-height(x+1,y))*.5;
    const normalY=(height(x,y-1)-height(x,y+1))*.5;
    const unit=Math.hypot(normalX,normalY,1), i=(y*tiles+x)*4;
    bytes[i]=Math.round(127.5*(1+normalX/unit));
    bytes[i+1]=Math.round(127.5*(1+normalY/unit));
    bytes[i+2]=Math.round(127.5*(1+1/unit));
    bytes[i+3]=255;
  }
  const texture=new T.DataTexture(bytes,tiles,tiles);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(14,2);
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

/* Bake flattened blades in two directions for a mipmapped, camera-stable turf surface. */
function arenaGrassTexture(synthetic) {
  const T=window.THREE, size=128, mask=size-1;
  const height=new Float32Array(size*size), pigment=new Float32Array(size*size);
  const pixels=new Uint8Array(size*size*4);
  for (let i=0;i<2450;i++) {
    const baseX=seeded(i*7+10)*size,baseY=seeded(i*7+11)*size;
    const angle=(seeded(i*7+12)-.5)*(synthetic ? 1.30 : 2.65);
    const length=3.1+seeded(i*7+13)*(synthetic ? 5.4 : 8.0);
    const color=seeded(i*7+14)*2-1, width=.55+seeded(i*7+15)*.62;
    const strength=.36+seeded(i*7+16)*.79;
    for (let k=0;k<=length;k++) {
      const s=k/length,x=baseX+Math.sin(angle+s*.38)*k,y=baseY+Math.cos(angle)*k;
      const radius=width*(1.1-s*.55);
      for (let ix=Math.floor(x)-1;ix<=x+1.05;ix++) for (let iy=Math.floor(y)-1;iy<=y+1.05;iy++) {
        const distance=Math.hypot(ix-x,iy-y);
        const blade=Math.max(0,1-distance/(radius+.37))*(.60+.40*s)*strength;
        const index=(iy&mask)*size+(ix&mask);
        if (blade<=height[index]) continue;
        height[index]=blade;
        pigment[index]=color;
      }
    }
  }
  const get=(x,y)=>height[(y&mask)*size+(x&mask)];
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const i=y*size+x, dx=(get(x-1,y)-get(x+1,y))*.77, dy=(get(x,y-1)-get(x,y+1))*.77;
    const length=Math.hypot(dx,dy,1);
    pixels[i*4]=Math.round(127.5*(1+dx/length));
    pixels[i*4+1]=Math.round(127.5*(1+dy/length));
    pixels[i*4+2]=Math.round(127.5*(1+1/length));
    pixels[i*4+3]=Math.round(128+pigment[i]*32+(height[i]-.24)*48);
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(36,64);
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.anisotropy=4;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

function arenaInstances(parent,geometry,material,forms) {
  if (!forms.length) return;
  const T=window.THREE, mesh=new T.InstancedMesh(geometry,material,forms.length), dummy=new T.Object3D();
  for (const [i,[x,y,z,w,h,d,turn=0]] of forms.entries()) {
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.rotation.z=turn;
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
  }
  mesh.computeBoundingSphere();
  parent.add(mesh);
  return mesh;
}

class StadiumNet {
  constructor(arena,side) {
    const T=window.THREE, {goalHalfWidth:w,goalHeight:h,style,lighting}=arena;
    const group=new T.Group();
    group.name=side===1 ? 'North goal rig' : 'South goal rig';
    group.position.z=side*arena.halfLength;
    group.rotation.y=side===1 ? 0 : Math.PI;
    arena.group.add(group);
    this.side=side;
    this.age=2;
    this.reduced=lighting.reducedMotion;
    const canopy=arena.theme==='moss';
    const metal=new T.MeshStandardMaterial({color:canopy ? 0x1e90ff : style.line,roughness:.27,metalness:.56,
      emissive:style.glow,emissiveIntensity:canopy ? .34 : .11});
    const strip=new T.MeshStandardMaterial({color:style.glow,emissive:style.glow,emissiveIntensity:.68,roughness:.38});
    this.led={value:0};
    this.accent={value:new T.Color(style.glow)};
    strip.onBeforeCompile=shader=>{
      shader.uniforms.goalLED=this.led;
      shader.uniforms.goalLEDColor=this.accent;
      shader.fragmentShader='uniform float goalLED;uniform vec3 goalLEDColor;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=goalLEDColor*goalLED*1.55;');
    };
    strip.customProgramCacheKey=()=> 'evostadium-goal-led';
    const bevel=new T.Shape();
    for (const [i,[x,y]] of [[-.046,-.061],[.046,-.061],[.061,-.046],[.061,.046],[.046,.061],[-.046,.061],[-.061,.046],[-.061,-.046]].entries()) {
      if (i) bevel.lineTo(x,y);
      else bevel.moveTo(x,y);
    }
    bevel.closePath();
    const profile=length=>new T.ExtrudeGeometry(bevel,{depth:length,bevelEnabled:true,bevelThickness:.006,bevelSize:.007,bevelSegments:2});
    const post=profile(h), crossbar=profile(w*2);
    for (const direction of [-1,1]) {
      addMesh(group,post,metal,[direction*w,0,0],[-Math.PI/2,0,0]);
      addMesh(group,new T.BoxGeometry(.027,h-.14,.009),strip,[direction*w,h*.5,-.069],[0,0,0],false);
      addMesh(group,new T.CylinderGeometry(.038,.06,1.95,12),metal,[direction*w,.044,.96],[Math.PI/2,0,0],false);
    }
    addMesh(group,crossbar,metal,[-w,h,0],[0,Math.PI/2,0]);
    addMesh(group,new T.BoxGeometry(w*2-.13,.028,.010),strip,[0,h,-.069],[0,0,0],false);
    this.shader=new T.ShaderMaterial({
      uniforms:{age:{value:2},hit:{value:new T.Vector2()},color:{value:new T.Color(style.glow)},
        flash:{value:new T.Color(style.line)},jolt:{value:0}},
      vertexShader:`uniform float age;uniform vec2 hit;uniform float jolt;attribute vec2 netThreads;
        varying vec2 threads;varying float travel;varying float depth;
        void main(){vec3 p=position;threads=netThreads;float d=length(p.xy-hit)+abs(p.z-1.75)*.33;
        float wave=d-age*5.4;
        float pin=sin(uv.x*3.14159)*sin(uv.y*3.14159);
        travel=exp(-wave*wave*4.)*exp(-age*2.1);
        float shake=sin(wave*9.)*travel*pin*jolt*.47;
        p.z+=shake; p.y+=shake*.19;
        vec4 eye=modelViewMatrix*vec4(p,1.);depth=-eye.z;
        gl_Position=projectionMatrix*eye;}`,
      fragmentShader:`uniform vec3 color;uniform vec3 flash;varying vec2 threads;varying float travel;varying float depth;
        void main(){vec2 weave=vec2(threads.x+threads.y,threads.x-threads.y);
        vec2 gap=abs(fract(weave)-.5);vec2 fw=max(fwidth(weave),vec2(.014));
        vec2 twine=1.-smoothstep(vec2(.025),vec2(.027)+fw*.55,gap);
        float a=max(twine.x,twine.y)*(.49+.36*travel)*(1.-smoothstep(28.,62.,depth));
        gl_FragColor=vec4(mix(color,flash,travel*.8),a);
        #include <encodings_fragment>
        }`,
      side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,extensions:{derivatives:true}
    });
    this.saggedNet(group,w,h);
    addGoalFittings(arena,group);
    lighting.bind(strip,{color:'line',emissive:'line'},{emissiveIntensity:'lamps'});
  }

  saggedNet(group,w,h) {
    const T=window.THREE;
    const make=(uCount,vCount,point,repeatU,repeatV)=>{
      const geo=new T.PlaneGeometry(1,1,uCount,vCount);
      const {position,uv}=geo.attributes;
      const threads=new Float32Array(position.count*2);
      for (let i=0;i<position.count;i++) {
        const u=uv.getX(i),v=uv.getY(i);
        position.setXYZ(i,...point(u,v));
        threads[i*2]=u*repeatU;
        threads[i*2+1]=v*repeatV;
      }
      geo.setAttribute('netThreads',new T.BufferAttribute(threads,2));
      addMesh(group,geo,this.shader,[0,0,0],[0,0,0],false);
    };
    make(48,24,(u,v)=>[(u*2-1)*w,h*v,1.86-v*.67+.14*Math.sin(u*Math.PI)*Math.sin(v*Math.PI)],24,11);
    make(44,12,(u,v)=>[(u*2-1)*w,h-.105*Math.sin(v*Math.PI)*Math.sin(u*Math.PI),v*1.19],24,6);
    for (const s of [-1,1]) make(16,22,(u,v)=>[s*w+s*.057*Math.sin(u*Math.PI)*Math.sin(v*Math.PI),h*v,u*(1.86-v*.67)],9,11);
  }

  strike(cue) {
    this.age=0;
    this.led.value=1;
    this.accent.value.setHex(cue.accent);
    this.shader.uniforms.age.value=0;
    this.shader.uniforms.hit.value.set(cue.origin.x*this.side,cue.origin.y);
    this.shader.uniforms.flash.value.setHex(cue.accent);
    this.shader.uniforms.jolt.value=this.reduced ? 0 : 1;
  }

  reset() {
    this.age=2;
    this.shader.uniforms.age.value=2;
    this.shader.uniforms.jolt.value=0;
    this.led.value=0;
  }

  step(dt) {
    if (this.age>=2) return;
    this.age+=dt;
    this.shader.uniforms.age.value=this.age;
    this.led.value=1-window.THREE.MathUtils.smoothstep(this.age,0,.98);
  }
}

class ArenaArchitecture {
  constructor(arena) {
    this.arena=arena;
    this.look=VENUE_STRUCTURE[arena.theme];
    this.root=new window.THREE.Group();
    this.root.name='Catwalks, boxes and service decks';
    arena.group.add(this.root);
  }

  build() {
    const T=window.THREE, {arena,look}=this;
    const sets={structure:[],glass:[],rails:[],braces:[],edge:[],groundShadows:[]};
    const {level,upper,supports}=look;
    for (const side of [-1,1]) {
      const inner=side*(arena.halfWidth+2.15), outer=side*(arena.halfWidth+4.42);
      for (const height of [level,upper]) {
        sets.structure.push([inner,height,0,2.28,.26,50]);
        sets.rails.push([inner-side*.98,height+1.04,0,.074,.078,50]);
        sets.edge.push([inner-side*1.06,height+.07,0,.043,.068,50]);
        for (let i=-8;i<=8;i++) sets.rails.push([inner-side*.98,height+.53,i*2.93,.057,.99,.057]);
      }
      for (const z of [-20,-10,0,10,20]) {
        sets.groundShadows.push([inner+.48*side,.024,z,1.68,1,2.43]);
        sets.structure.push([outer,level-1.96,z,.26,4.65,.29]);
        sets.structure.push([outer,level+1.42,z,3.28,2.27,5.08]);
        sets.rails.push([outer-side*.08,level+2.66,z,3.62,.18,5.44]);
        for (const along of [-1.44,0,1.44]) {
          sets.glass.push([outer-side*1.67,level+1.48,z+along,.048,1.19,1.31]);
          sets.edge.push([outer-side*1.72,level+.78,z+along,.047,.049,1.28]);
        }
        if (supports==='lattice') {
          sets.braces.push([inner+side*.60,level-1.23,z,.145,2.96,.23,side*.57]);
          sets.braces.push([inner+side*.60,upper-1.49,z,.145,3,.23,-side*.58]);
        }
        if (supports==='forge') sets.structure.push([inner+side*.66,level-1.28,z,.67,2.72,.61,side*.20]);
      }
      for (const end of [-1,1]) {
        const z=end*(arena.halfLength+3.25), x=side*7.23;
        sets.structure.push([x,level-.45,z,8.69,.25,2.19]);
        sets.rails.push([x,level+.57,z-end*1.02,8.63,.076,.069]);
        for (const span of [-3.75,-1.86,0,1.86,3.75]) {
          sets.rails.push([x+span,level+.11,z-end*1.02,.07,.88,.07]);
          sets.structure.push([x+span,level*.39,z+.11,.19,level*.82,.23]);
        }
        sets.groundShadows.push([x,.024,z,4.27,1,1.35]);
      }
    }
    const panel=new T.MeshStandardMaterial({color:look.cabin,roughness:.61,metalness:.34});
    const supportsMetal=new T.MeshStandardMaterial({color:look.skin,roughness:.48,metalness:.43});
    const windows=new T.MeshPhysicalMaterial({color:look.rail,roughness:.27,clearcoat:.6,metalness:.33,emissive:look.rail,emissiveIntensity:.14});
    const edge=new T.MeshStandardMaterial({color:look.rail,emissive:look.rail,emissiveIntensity:.72,roughness:.57});
    const cube=new T.BoxGeometry();
    arenaInstances(this.root,cube,panel,sets.structure);
    arenaInstances(this.root,cube,supportsMetal,[...sets.rails,...sets.braces]);
    arenaInstances(this.root,cube,windows,sets.glass);
    arenaInstances(this.root,cube,edge,sets.edge);
    this.addGroundShadows(sets.groundShadows);
    arena.lighting.bind(edge,{color:'line',emissive:'line'},{emissiveIntensity:'lamps'});
    if (arena.theme==='favela') this.forgeChannels(supportsMetal);
  }

  addGroundShadows(forms) {
    const T=window.THREE;
    const shape=new T.CircleGeometry(1,24);
    shape.rotateX(-Math.PI/2);
    const shade=new T.ShaderMaterial({
      vertexShader:`varying vec2 shadeUV;void main(){shadeUV=uv;vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*p;}`,
      fragmentShader:`varying vec2 shadeUV;void main(){
        float r=length(shadeUV-.5)*2.;
        gl_FragColor=vec4(.009,.015,.024,(1.-smoothstep(.1,1.,r))*.53);}`,
      transparent:true,depthWrite:false,toneMapped:false
    });
    arenaInstances(this.root,shape,shade,forms).renderOrder=1;
  }

  forgeChannels(metal) {
    const T=window.THREE, grates=[];
    const lava=new T.ShaderMaterial({
      uniforms:{clock:this.arena.lighting.time},
      vertexShader:`varying vec2 uvMagma;void main(){uvMagma=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 uvMagma;uniform float clock;void main(){
        float vein=.5+.5*sin(uvMagma.y*48.-clock*2.+sin(uvMagma.x*17.+clock)*1.8);
        float pool=.5+.5*sin(uvMagma.y*130.+uvMagma.x*19.+clock*1.4);
        gl_FragColor=vec4(mix(vec3(.36,.021,.004),vec3(1.28,.25,.028),pow(vein*pool,1.4)),1.);
        #include <encodings_fragment>
        }`
    });
    const glass=new T.MeshPhysicalMaterial({color:0xff9872,clearcoat:.92,roughness:.25,transparent:true,opacity:.16,depthWrite:false});
    for (const side of [-1,1]) {
      const x=side*(this.arena.halfWidth+1.31);
      addMesh(this.root,new T.PlaneGeometry(.72,42),lava,[x,-.022,0],[-Math.PI/2,0,0],false);
      addMesh(this.root,new T.PlaneGeometry(.83,42),glass,[x,.028,0],[-Math.PI/2,0,0],false);
      for (let i=-48;i<=48;i++) grates.push([x,.039,i*.426,.86,.055,.051]);
    }
    arenaInstances(this.root,new T.BoxGeometry(),metal,grates);
  }
}
