/* One silent timeline per container. Award selection lives in CosmeticCollection. */
class CrateOpening {
  constructor(model,tier) {
    this.model=model;
    this.tier=tier;
    this.T=window.THREE;
    this.stage=new this.T.Group();
    model.root.add(this.stage);
    const setup={ice:'frost',ocean:'ocean',neon:'neon',favela:'inferno',pro:'evo',moss:'garden'};
    this.animate=this[setup[tier.id]]();
    this.stage.visible=false;
  }
  mesh(geometry,material,parent=this.stage) {
    const mesh=new this.T.Mesh(geometry,material);
    parent.add(mesh);
    return mesh;
  }
  ink(color,opacity=1,solid=false) {
    const T=this.T;
    return new T.MeshBasicMaterial({color,opacity,transparent:!solid,depthWrite:solid,toneMapped:false,
      blending:solid ? T.NormalBlending : T.AdditiveBlending,side:T.DoubleSide});
  }
  ring(radius,width,color,y,arc=Math.PI*2,radial=56) {
    const mesh=this.mesh(new this.T.TorusGeometry(radius,width,6,radial,arc),this.ink(color));
    mesh.rotation.x=-Math.PI/2;
    mesh.position.y=y;
    return mesh;
  }
  ringPulse(mesh,burst,opacity=.68) {
    mesh.scale.setScalar(.46+burst*1.85);
    mesh.material.opacity=opacity*(1-burst)**1.25;
  }
  scatter(geometry,color,count,shape={}) {
    const T=this.T;
    const material=this.ink(color);
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.frustumCulled=false;
    this.stage.add(mesh);
    const dummy=new T.Object3D();
    const pieces=Array.from({length:count},(_,i)=>({
      angle:i*2.399963, mass:.45+seeded(i+12)*.83, rise:.4+seeded(i+19)*1.36,
      range:.32+seeded(i+31)*1.37, clock:seeded(i+84)*Math.PI*2
    }));
    return (age,power=1)=>{
      const live=age>0 && age<1;
      mesh.visible=live;
      if (!live) return;
      const length=shape.length ?? .13;
      material.opacity=(shape.opacity ?? .9)*(1-age)**.67;
      for (const [i,{angle,mass,rise,range,clock}] of pieces.entries()) {
        const spread=(shape.spread ?? 1)*range*age;
        const start=shape.base ?? .34;
        const height=(shape.lift ?? 1)*rise*age*2.75-(shape.drop ?? .8)*age**2;
        dummy.position.set(Math.cos(angle)*(start+spread),Math.max(.04,(shape.y ?? .96)+height),
          Math.sin(angle)*(start+spread));
        const k=mass*length*(1-.56*age)*power;
        dummy.scale.set(k,k*(shape.stretch ?? 1),k);
        dummy.rotation.set(angle+age*5,clock+age*6,angle*.4+age*3.5);
        dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    };
  }
  traces(points,color) {
    const T=this.T;
    const geometry=new T.BufferGeometry().setFromPoints(points.map(point=>new T.Vector3(...point)));
    const material=new T.LineBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending});
    const lines=new T.LineSegments(geometry,material);
    this.stage.add(lines);
    return lines;
  }
  beams(color,x,z,y,spread) {
    const T=this.T;
    const shader=new T.ShaderMaterial({uniforms:{color:{value:new T.Color(color)},gain:{value:0}},
      vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p;uniform vec3 color;uniform float gain;
        void main(){float edge=pow(sin(p.x*3.14159),2.7);float fade=smoothstep(0.,.24,p.y)*(1.-smoothstep(.64,1.,p.y));
        gl_FragColor=vec4(color,gain*edge*fade);
        #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
    const group=new T.Group();
    group.position.set(x,y,z);
    this.stage.add(group);
    for (const yaw of [0,Math.PI/2]) {
      const shaft=new T.PlaneGeometry(spread,3.5,1,12);
      const p=shaft.attributes.position;
      for (let i=0;i<p.count;i++) p.setX(i,p.getX(i)*(1.-(p.getY(i)/3.5+.5)*.82));
      const plane=this.mesh(shaft,shader,group);
      plane.rotation.y=yaw;
    }
    return {group,gain:shader.uniforms.gain};
  }
  rails(color,racing=false) {
    const mat=this.ink(color,0);
    if (racing) {
      mat.userData.phase={value:0};
      mat.onBeforeCompile=shader=>{
        shader.uniforms.seamPhase=mat.userData.phase;
        shader.vertexShader='varying vec3 seamPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nseamPoint=(modelMatrix*vec4(position,1.)).xyz;');
        shader.fragmentShader='uniform float seamPhase;varying vec3 seamPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float wave=fract(dot(seamPoint,vec3(.37,.43,.55))-seamPhase);
          float peak=1.-smoothstep(.02,.21,abs(wave-.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.96,1.),peak*.93);
          diffuseColor.a*=.47+peak*.53;
        `);
      };
      mat.customProgramCacheKey=()=> 'evo-running-lock-seam';
    }
    for (const y of [.13,.91,1.08]) {
      for (const side of [-1,1]) {
        this.mesh(new this.T.BoxGeometry(2.06,.016,.027),mat).position.set(0,y,side*.655);
        this.mesh(new this.T.BoxGeometry(.026,.016,1.31),mat).position.set(side*1.035,y,0);
      }
    }
    return mat;
  }
  frost() {
    const T=this.T, ice=this.ink(0xc9f3ff,.50);
    const casing=new T.Group();
    this.stage.add(casing);
    for (let i=0;i<27;i++) {
      const angle=i/27*Math.PI*2;
      const shard=this.mesh(new T.IcosahedronGeometry(1,0),ice,casing);
      shard.position.set(Math.cos(angle)*(1.05+seeded(i+45)*.17),.30+seeded(i+13)*.9,Math.sin(angle)*.80);
      shard.scale.set(.18+seeded(i)*.17,.25+seeded(i+7)*.49,.13+seeded(i+3)*.16);
      shard.rotation.set(i*.83,angle,i*.37);
    }
    const freeze=this.ring(.97,.043,0xddf9ff,.12);
    const split=this.ring(1.04,.038,0x73d7ff,.23);
    const shards=this.scatter(new T.TetrahedronGeometry(),0xc9f0ff,57,{length:.18,spread:1.55,stretch:1.8});
    const mist=this.beams(0xb0e9ff,0,0,.72,3.7);
    return ({rise,breakout,burst,progress,model})=>{
      const form=this.smooth(progress,.06,.44);
      casing.visible=breakout<.35;
      casing.scale.setScalar(.51+form*.54);
      ice.opacity=form*.68;
      freeze.material.opacity=(1-breakout)*form*.72;
      freeze.scale.setScalar(.72+form*.54);
      this.ringPulse(split,burst,.63);
      split.visible=breakout>0;
      mist.gain.value=Math.sin(Math.PI*burst)*.19;
      shards(burst);
      model.root.position.y=rise*.13;
      model.root.rotation.z=Math.sin(progress*73)*.024*form*(1-breakout);
      model.lid.rotation.x=-breakout*1.32;
    };
  }
  ocean() {
    const T=this.T;
    const currents=[this.ring(1.02,.077,0x62e9ff,.55,Math.PI*1.53),this.ring(1.12,.036,0xe7fcff,.61,Math.PI*1.46)];
    const water=this.ink(0x6ce9ff,0);
    const bead=new T.SphereGeometry(.079,8,6);
    const droplets=Array.from({length:12},()=>this.mesh(bead,water));
    const geyser=this.beams(0x73e5ff,0,0,1.34,1.16);
    const surge=this.ring(1.03,.073,0x5ae4ff,.10);
    const drops=this.scatter(new T.IcosahedronGeometry(1,1),0x8ceeff,74,
      {length:.092,lift:1.67,drop:2.7,spread:1.25,stretch:1.55});
    return ({rise,breakout,burst,progress,model})=>{
      currents.forEach((ring,i)=>{
        ring.rotation.set(-Math.PI/2+.12*Math.sin(progress*18+i),0,(i ? -1 : 1)*progress*20);
        ring.position.y=.24+i*.26+rise*.58;
        ring.scale.setScalar(.88+rise*.17+burst*.24);
        ring.material.opacity=rise*(1-breakout)*.94;
      });
      water.opacity=rise*(1-breakout)*.88;
      droplets.forEach((drop,i)=>{
        const angle=i*Math.PI/6+progress*19;
        drop.position.set(Math.cos(angle)*1.28,.3+rise*.77+Math.sin(angle*2)*.18,Math.sin(angle)*1.00);
        drop.scale.setScalar(.64+seeded(i+65)*.68);
      });
      surge.visible=breakout>0;
      this.ringPulse(surge,burst);
      geyser.gain.value=Math.sin(Math.PI*burst)*.43;
      geyser.group.scale.set(.76+burst*.72,.55+burst*.69,.76+burst*.72);
      drops(burst);
      model.root.position.y=rise*.24;
      model.lid.rotation.x=-breakout*1.77;
      model.lid.position.y=.96+Math.sin(Math.PI*breakout)*.34;
    };
  }
  neon() {
    const T=this.T, circuit=this.rails(0x00a8ff,true), nodes=[];
    for (const side of [-1,1]) for (let line=0;line<4;line++) {
      let point=[0,.79,.704];
      for (let n=1;n<=8;n++) {
        const next=[side*n*.126,.76+Math.sin(n*4.3+line)*.07,.711+line*.035+n*.012];
        nodes.push(point,next);
        point=next;
      }
    }
    const arcs=this.traces(nodes,0xcdefff);
    const grid=this.ring(1.02,.028,0x00a8ff,.16,Math.PI*2,4);
    const bits=this.scatter(new T.BoxGeometry(1,1,1),0x00b5ff,51,{length:.11,stretch:.65,spread:1.4});
    return ({rise,breakout,burst,progress,model})=>{
      circuit.opacity=(.38+.62*Math.sin(progress*26)**2)*rise;
      circuit.userData.phase.value=progress*7.5;
      arcs.material.opacity=rise*(1-breakout)*(.29+.71*Math.sin(progress*63)**2);
      arcs.scale.y=1+.04*Math.sin(progress*53);
      grid.visible=breakout>0;
      this.ringPulse(grid,burst,.80);
      bits(burst);
      model.lidPieces.forEach((part,i)=>{
        const side=i===0 ? -1 : 1;
        part.position.x=side*(.52+breakout*.86);
        part.position.y=breakout*.24;
        part.rotation.z=-side*breakout*.13;
      });
      model.latches.forEach((latch,i)=>{latch.position.x=(i ? 1 : -1)*(.87+breakout*.25);});
    };
  }
  inferno() {
    const T=this.T, veins=this.rails(0xff883d);
    const points=[];
    for (let i=0;i<8;i++) {
      let last=[-1+i*.27,.18,.668];
      for (let j=1;j<=5;j++) {
        const next=[last[0]+(seeded(i*8+j)-.5)*.137,.18+j*.145,.668];
        points.push(last,next);last=next;
      }
    }
    const fissures=this.traces(points,0xffb56c);
    const coils=[this.ring(.78,.087,0xff8b37,.61,4.4),this.ring(.57,.081,0xffd089,.97,4.0)];
    const sparks=this.scatter(new T.IcosahedronGeometry(1,0),0xffa153,78,{length:.108,lift:1.5,drop:2.24,spread:1.47});
    const emberInk=this.ink(0xffb56c,0);
    const emberShape=new T.OctahedronGeometry(.053);
    const embers=Array.from({length:14},()=>this.mesh(emberShape,emberInk));
    const plume=this.beams(0xff9649,0,0,1.52,1.55);
    return ({rise,breakout,burst,progress,model})=>{
      const heat=rise*(.58+.42*Math.sin(progress*16)**2);
      veins.opacity=heat;
      fissures.material.opacity=heat;
      emberInk.opacity=heat*(1-breakout);
      embers.forEach((ember,i)=>{
        const drift=(progress*1.7+seeded(i+40))%1;
        const side=i%2 ? 1 : -1;
        ember.position.set(side*(.82+.34*drift)+Math.sin(i+drift*5)*.15,.26+drift*1.4,.64+seeded(i+31)*.64);
        ember.rotation.z=drift*2+i;
        ember.scale.setScalar(Math.sin(Math.PI*drift)*(.75+seeded(i)));
      });
      model.root.position.y=rise*.15;
      model.root.rotation.z=Math.sin(progress*75)*rise*(1-breakout)*.041;
      model.lid.position.set(.49*breakout,.96+breakout*1.42,-.65-breakout*.79);
      model.lid.rotation.set(-breakout*2.15,breakout*.79,breakout*.41);
      coils.forEach((coil,i)=>{
        coil.position.y=.55+i*.37+burst*(1.5-i*.12);
        coil.rotation.z=progress*(i ? 19 : -17);
        coil.material.opacity=breakout*(1-burst)*.77;
      });
      plume.gain.value=Math.sin(Math.PI*burst)*.51;
      sparks(burst);
    };
  }
  evo() {
    const T=this.T;
    const locks=[.94,1.19,1.45].map((r,i)=>this.ring(r,.024, i===1 ? 0xffffff : 0x00a8ff,.73,
      Math.PI*(1.62-i*.11)));
    const seams=this.rails(0x00a8ff,true);
    const pulse=this.ring(1.18,.068,0xe6f7ff,.8);
    const grid=[];
    for (let i=-5;i<=5;i++) {
      const x=i*.18;
      grid.push([x,.12,-.9],[x,.12,.9],[-.9,.12,x],[.9,.12,x]);
    }
    const wave=this.traces(grid,0x00a8ff);
    const pixels=this.scatter(new T.BoxGeometry(1,1,1),0x00a8ff,58,{length:.097,lift:1.32,drop:.96,spread:1.28});
    return ({rise,breakout,burst,progress,model})=>{
      const lock=this.smooth(progress,.49,.64);
      locks.forEach((ring,i)=>{
        const counter=i===1 ? -1 : 1;
        ring.material.opacity=rise*(1-breakout)*.96;
        ring.rotation.set(-Math.PI/2+(1-lock)*Math.sin(progress*17+i)*.86,
          (1-lock)*(i-1)*.82,counter*progress*23*(1-lock));
        ring.position.y=.69+i*.032;
      });
      const alignFlash=this.smooth(progress,.60,.65)*(1-this.smooth(progress,.65,.74));
      pulse.visible=alignFlash>0 || breakout>0;
      this.ringPulse(pulse,Math.max(burst,alignFlash*.22),.52*alignFlash+.68*breakout);
      seams.opacity=rise*(.43+lock*.52);
      seams.userData.phase.value=progress*6.2;
      wave.scale.setScalar(.68+burst*2.15);
      wave.material.opacity=breakout*(1-burst)*.87;
      pixels(burst);
      model.root.position.y=rise*.35;
      model.latches.forEach((latch,i)=>{
        latch.position.x=(i===0 ? -1 : 1)*(.87+.34*lock);
        latch.rotation.z=(i===0 ? -1 : 1)*lock*.7;
      });
      model.lid.rotation.x=-breakout*1.52;
      model.lid.position.y=.96+breakout*.11;
    };
  }
  garden() {
    const T=this.T;
    const vines=[this.ring(.99,.049,0x548c53,.22,4.42),this.ring(1.13,.030,0xa4e584,.38,4.65)];
    const leaves=this.scatter(new T.IcosahedronGeometry(1,0),0xa4e584,47,{length:.13,spread:1.17,lift:1.04,stretch:.51});
    const pollen=this.scatter(new T.SphereGeometry(1,7,5),0xe7ffb4,45,{length:.044,lift:1.32,spread:1.0});
    return ({rise,breakout,burst,progress,model})=>{
      vines.forEach((vine,i)=>{
        vine.position.y=.24+(1-breakout)*rise*(.52+i*.12);
        vine.rotation.z=(i ? -1 : 1)*progress*9.2;
        vine.scale.setScalar(.86+breakout*.49);
        vine.material.opacity=rise*(1-breakout)*.77;
      });
      model.lid.rotation.x=-1.34*breakout;
      leaves(burst); pollen(burst);
    };
  }
  smooth(x,a,b) { return this.T.MathUtils.smoothstep(x,a,b); }
  sample(time) {
    const progress=Math.min(1,time/CRATE_OPEN_DURATION);
    const rise=this.smooth(progress,.015,.46);
    const release=this.smooth(progress,.75,.94);
    const breakout=1-(1-release)**2;
    const burst=Math.max(0,(progress-.76)/.24);
    this.stage.visible=true;
    this.animate({progress,rise,breakout,burst,model:this.model});
    return rise*3.9+Math.sin(Math.PI*burst)*8.5;
  }
  hide() { this.stage.visible=false; }
}
