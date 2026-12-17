class ArenaWorldDetail {
  constructor(arena) {
    const T=window.THREE;
    this.arena=arena;
    this.clock=arena.environment.time;
    this.reduced=arena.environment.reduced;
    this.root=new T.Group();
    this.root.name=`${arena.style.arena} exterior landmarks`;
    arena.group.add(this.root);
    this.motion=[];
    this.batch=new ArenaPropBatch(this.root);
    const builders={favela:'forge',ice:'glacier',pro:'stratum'};
    this[builders[arena.theme]]();
    this.batch.finish();
    this.step();
  }

  mesh(geometry,mat,x,y,z,rx=0,ry=0,rz=0,parent=this.root) {
    return addMesh(parent,geometry,mat,[x,y,z],[rx,ry,rz],false);
  }
  group(x,y,z,name) {
    const group=new window.THREE.Group();
    group.name=name;
    group.position.set(x,y,z);
    this.root.add(group);
    return group;
  }
  step(camera,ball) {
    for (const {node,radius,tick} of this.motion) {
      tick?.(this.reduced ? 0 : this.clock.value,ball);
      node.visible=!camera || camera.position.distanceToSquared(node.position)<radius*radius;
    }
  }
  animate(node,radius,tick) { this.motion.push({node,radius,tick}); }
  lamp(color,level=1) {
    return new window.THREE.MeshBasicMaterial({color:new window.THREE.Color(color).multiplyScalar(level),toneMapped:false});
  }
  shape(points) {
    const form=new window.THREE.Shape();
    points.forEach(([x,y],i)=>i ? form.lineTo(x,y) : form.moveTo(x,y));
    form.closePath();
    return form;
  }

  forge() {
    const T=window.THREE, batch=this.batch;
    const iron=mat(0x513d46,.70,.56), steel=mat(0x302a35,.62,.44);
    const ember=this.lamp(0xff572c,.81), dull=this.lamp(0xed8a59,.54);
    const links=new T.TorusGeometry(1,.165,6,15);
    const slag=new T.IcosahedronGeometry(1,0), basalt=mat(0x302332,.94);
    for (const side of [-1,1]) {
      for (const anchor of [-21,-7,7,21]) {
        const x=side*22.09;
        batch.box(iron,x,6.85,anchor,.61,5.68,.53);
        batch.bar(steel,[x,9.65,anchor],[side*16.4,8.2,anchor],.12);
        for (let i=0;i<26;i++) {
          const t=i/25,z=anchor+(t-.5)*12.65,y=9.1-2.48*Math.sin(t*Math.PI);
          batch.put(links,iron,side*18.95,y,z,.276,.40,.37,Math.PI/2,i%2*Math.PI/2-.36);
        }
      }
      for (const z of [-16,16]) {
        const x=side*20.46;
        batch.box(steel,x,1.01,z,3.1,1.98,2.9);
        batch.put(new T.CylinderGeometry(.91,1.32,2.43,10),iron,x,2.11,z,1,1,1);
        batch.put(new T.TorusGeometry(1.02,.104,8,16),ember,x,2.91,z,1,1,1,Math.PI/2);
        batch.bar(steel,[x,2.18,z],[side*24.66,4.84,z+2.6],.39);
        this.plume(x,3.1,z,38,0xff915a,1.23,4.7,true);
        const wheel=this.group(side*18.43,3.88,z-.33,'Forge flywheel');
        const wheelBits=new ArenaPropBatch(wheel);
        this.mesh(new T.TorusGeometry(.91,.12,8,26),iron,0,0,0,0,0,0,wheel);
        for (let j=0;j<9;j++) {
          const a=j*2*Math.PI/9;
          wheelBits.put(wheelBits.cube,steel,Math.cos(a)*1.04,Math.sin(a)*1.04,0,.24,.149,.21,0,0,a);
          wheelBits.bar(dull,[0,0,.08],[Math.cos(a)*.83,Math.sin(a)*.83,.08],.025);
        }
        wheelBits.finish();
        this.animate(wheel,64,time=>{wheel.rotation.set(0,side*Math.PI/2,time*side*.44);});
      }
      for (let i=0;i<22;i++) {
        const h=1.2+seeded(i+77)*5.4;
        batch.put(slag,basalt,side*(17.8+seeded(i+7)*14.7),h*.47,(seeded(i+112)-.5)*91,
          .67+seeded(i+51)*2.82,h,.86+seeded(i+18)*2.11,0,i*.84,(seeded(i+26)-.5)*.32);
      }
    }
  }

  glacier() {
    const T=window.THREE,batch=this.batch;
    const crystal=new T.IcosahedronGeometry(1,0);
    const ice=mat(0x84adc0,.43,.22), blue=mat(0x375c7d,.39,.37), snow=mat(0xd4e7f0,.88);
    const rib=mat(0x526f8e,.53,.43), iced=this.lamp(0xc2edff,.69);
    for (const side of [-1,1]) {
      for (let i=0;i<20;i++) {
        const x=side*(18.7+seeded(i+5)*12.2),z=(i-9.5)*3.65,h=1.7+seeded(i+8)*8.4;
        batch.put(crystal,i%4 ? ice : blue,x,h*.46,z,1.08+seeded(i+49)*1.55,h,.84+seeded(i+34)*1.7,0,i*.62,side*(.19-i%4*.11));
        batch.put(crystal,snow,x,h*.124,z,.99+seeded(i+50)*1.71,h*.14,1.64,0,i*.62);
      }
      for (const z of [-23,-15,-7,1,9,17,25]) {
        const x=side*17.53;
        batch.bar(rib,[x,-.03,z],[side*18.06,8.36,z],.127);
        batch.bar(iced,[x-side*.11,2.32,z],[side*17.95,8.36,z],.038);
      }
    }
    const aurora=new T.ShaderMaterial({
      uniforms:{clock:this.clock},
      vertexShader:`uniform float clock;varying vec2 p;void main(){p=uv;vec3 v=position;
        v.y+=sin(p.x*9.+clock*.44)*1.55+sin(p.x*15.-clock*.37)*.72;
        v.z+=sin(p.x*7.+clock*.25)*2.4;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`,
      fragmentShader:`uniform float clock;varying vec2 p;void main(){
        float veil=sin(p.x*29.-clock*1.2)*.2+sin(p.x*55.+clock*.64)*.11+.53;
        float strand=.72+.28*sin(p.x*170.+sin(p.x*16.+clock)*3.1);
        float opacity=exp(-abs(p.y-veil)*8.)*strand*sin(p.x*3.14159)*(1.-smoothstep(.67,1.,p.y))*.54;
        vec3 tint=mix(vec3(.15,.77,.62),vec3(.54,.32,.90),p.y);
        gl_FragColor=vec4(tint,opacity);
        #include <encodings_fragment>
      }`,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,side:T.DoubleSide
    });
    const skyBand=new T.PlaneGeometry(100,8,76,6);
    for (const end of [-1,1]) for (const layer of [0,1]) {
      this.mesh(skyBand,aurora,layer*4,10.8+layer*2.6,end*(70+layer*8),0,0,end*.061);
    }
  }

  stratum() {
    const T=window.THREE,batch=this.batch;
    const frame=mat(0x23364f,.56,.54), white=mat(0xb2c8dd,.61,.29), cap=mat(0x18283f,.56,.39);
    const blue=this.lamp(0x66aefa,.59), led=this.lamp(0xc0e6ff,.85);
    const hex=new T.TorusGeometry(1,.026,7,6);
    for (const side of [-1,1]) {
      for (const z of [-21,-10,0,10,21]) {
        batch.box(cap,side*20.77,9.98,z,3.82,.76,7.79);
        batch.box(white,side*20.42,10.49,z,3.62,.16,7.74);
        batch.box(blue,side*18.84,10.23,z,.054,.056,7.55);
        batch.put(hex,led,side*14.13,12.66,z,2.38,2.38,2.38,-Math.PI/2,0,Math.PI/6);
        batch.put(hex,blue,side*14.13,12.63,z,2.08,2.08,2.08,-Math.PI/2,0,Math.PI/6);
        batch.bar(frame,[side*13.65,12.36,z-3.75],[side*13.65,12.36,z+3.75],.097);
        batch.bar(frame,[side*13.64,12.36,z],[side*20.8,13.22,z],.117);
      }
      for (let i=0;i<2;i++) {
        const drone=this.group(side*14.4,7+i*1.37,i ? 14 : -14,'Broadcast camera drone');
        const hull=new ArenaPropBatch(drone);
        hull.box(white,0,0,0,.70,.31,.51);
        hull.box(cap,0,-.18,.037,.51,.14,.34);
        hull.box(frame,0,.025,0,1.21,.075,.28);
        for (const pilot of [-1,1]) {
          hull.put(new T.CylinderGeometry(.15,.15,1,10),frame,pilot*.56,.076,0,1,.044,1);
          hull.box(blue,pilot*.51,.012,.153,.222,.029,.034);
        }
        hull.finish();
        const lens=new T.Group();lens.position.set(0,-.23,.14);drone.add(lens);
        this.mesh(new T.SphereGeometry(.14,10,7),frame,0,0,0,0,0,0,lens);
        this.mesh(new T.CylinderGeometry(.093,.093,.10,13),blue,0,0,.09,Math.PI/2,0,0,lens);
        const target=new T.Vector3();
        this.animate(drone,59,(time,ball)=>{
          drone.position.x=side*(14.55+Math.sin(time*.39+i)*.32);
          drone.position.y=7.09+i*1.31+Math.sin(time*.83)*.23;
          drone.position.z=(i ? 12 : -12)+Math.sin(time*.51+side)*4.2;
          target.copy(ball ?? this.root.position);
          lens.lookAt(target);
        });
      }
    }
  }

  plume(x,y,z,count,color,width,height,hot) {
    const T=window.THREE, g=new T.BufferGeometry();
    const data=new Float32Array(count*3);
    for (let i=0;i<count;i++) {
      data.set([seeded(i+5+x),seeded(i+51+z),seeded(i+111+y)],i*3);
    }
    g.setAttribute('position',new T.BufferAttribute(data,3));
    const material=new T.ShaderMaterial({
      uniforms:{clock:this.clock,tint:{value:new T.Color(color)},spread:{value:width},rise:{value:height},hot:{value:hot ? 1 : 0}},
      vertexShader:`uniform float clock;uniform float spread;uniform float rise;uniform float hot;varying float fade;
        void main(){float t=fract(position.x+clock*(.38+hot*.39));
          float a=position.z*6.283+clock*.37;
          float fan=spread*position.y*(.15+t*.86);
          vec3 p=vec3(cos(a)*fan,t*rise,sin(a)*fan*.63);
          vec4 eye=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(mix(118.,61.,hot)/max(-eye.z,1.),1.,23.);
          fade=smoothstep(0.,.14,t)*(1.-smoothstep(.46,1.,t));}`,
      fragmentShader:`uniform vec3 tint;uniform float hot;varying float fade;void main(){
        float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(tint,(1.-smoothstep(.06,1.,r))*fade*mix(.35,.68,hot));
        #include <encodings_fragment>
      }`,transparent:true,depthWrite:false,toneMapped:false,blending:hot ? T.AdditiveBlending : T.NormalBlending
    });
    const vapor=new T.Points(g,material);
    vapor.position.set(x,y,z);
    vapor.frustumCulled=false;
    this.root.add(vapor);
    this.animate(vapor,53);
  }
}
