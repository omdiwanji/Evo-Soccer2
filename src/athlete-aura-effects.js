/* Entries share activation and eye glow. Each style supplies its own geometry and motion. */
class AthleteAuraEffect {
  constructor(style,color) {
    const T=window.THREE;
    this.root=new T.Group();
    this.root.name=`Flow ${style}`;
    this.root.visible=false;
    this.tint=new T.Color(color);
    this.dummy=new T.Object3D();
    this[style]();
  }

  dispose() {
    const resources=new Set();
    this.root.traverse(object=>{
      if (object.geometry) resources.add(object.geometry);
      if (object.material) resources.add(object.material);
      if (object.isInstancedMesh) resources.add(object);
    });
    for (const item of resources) item.dispose();
    this.root.removeFromParent();
  }

  basic(color=this.tint,blending) {
    const T=window.THREE;
    return new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false,
      blending:blending ?? T.AdditiveBlending,side:T.DoubleSide});
  }

  instances(geometry,material,count) {
    const T=window.THREE, mesh=new T.InstancedMesh(geometry,material,count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.renderOrder=5;
    this.root.add(mesh);
    return mesh;
  }

  place(mesh,index,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    const dummy=this.dummy;
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.rotation.set(rx,ry,rz);
    dummy.updateMatrix();
    mesh.setMatrixAt(index,dummy.matrix);
  }

  ribbon(count,rows,fragment,blending) {
    const T=window.THREE, geometry=new T.BufferGeometry(), uv=[],indices=[];
    const vertices=new Float32Array(count*rows*6);
    for (let n=0;n<count;n++) for (let j=0;j<rows;j++) {
      uv.push(j/(rows-1),0,j/(rows-1),1);
      const i=(n*rows+j)*2;
      if (j<rows-1) indices.push(i,i+1,i+2,i+1,i+3,i+2);
    }
    geometry.setAttribute('position',new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    const material=new T.ShaderMaterial({
      uniforms:{tint:{value:this.tint},alpha:{value:0},clock:{value:0}},
      vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform vec3 tint;uniform float alpha;uniform float clock;varying vec2 p;
        void main(){float ends=smoothstep(0.,.11,p.x)*(1.-smoothstep(.61,1.,p.x));
          float edge=1.-smoothstep(.05,.5,abs(p.y-.5));
          ${fragment}
          #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,blending:blending ?? T.AdditiveBlending
    });
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;
    mesh.renderOrder=5;
    this.root.add(mesh);
    return (time,opacity,point)=>{
      material.uniforms.alpha.value=opacity;
      material.uniforms.clock.value=time;
      const position=geometry.attributes.position;
      for (let n=0;n<count;n++) for (let j=0;j<rows;j++) {
        const [x,y,z,dx,dy,dz]=point(n,j/(rows-1),j);
        const i=(n*rows+j)*2;
        position.setXYZ(i,x-dx,y-dy,z-dz);
        position.setXYZ(i+1,x+dx,y+dy,z+dz);
      }
      position.needsUpdate=true;
    };
  }

  puzzle() {
    const T=window.THREE;
    const outline=new T.Shape();
    const corners=[[-.5,-.33],[-.16,-.33],[-.11,-.58],[.12,-.58],[.17,-.33],[.46,-.33],
      [.48,-.07],[.21,-.06],[.2,.16],[.49,.16],[.47,.41],[-.04,.46],[-.08,.22],[-.34,.22],[-.37,.43],[-.5,.41]];
    corners.forEach(([x,y],i)=>i ? outline.lineTo(x,y) : outline.moveTo(x,y));
    outline.closePath();
    const shards=this.instances(new T.ExtrudeGeometry(outline,{depth:.098,bevelEnabled:true,bevelSize:.026,bevelThickness:.025,bevelSegments:1}),this.basic(),15);
    const chips=this.instances(new T.OctahedronGeometry(.65),this.basic(0xc9f5ff),18);
    this.draw=({clock,strength,speed,pulse})=>{
      const snap=Math.max(0,.82-pulse.age*3.1)*pulse.gain;
      shards.material.opacity=Math.min(.82,strength*.78);
      chips.material.opacity=Math.min(.76,strength*.59);
      for (let i=0;i<15;i++) {
        const age=clock*(.83+speed*.14)+i*2.39996;
        const step=Math.floor(age*3.1)/3.1;
        const turn=step+(age-step)*.43;
        const group=i%5, orbit=.37+group*.057+snap*(.22+group*.044);
        const size=(.074+group*.027)*(.65+strength*.45);
        this.place(shards,i,Math.cos(turn)*orbit,.46+group*.24+Math.sin(age*.75)*.10,
          Math.sin(turn)*orbit-speed*.027,size,size,size,turn,turn*.8,step*1.71);
      }
      for (let i=0;i<18;i++) {
        const a=i*2.39996+clock*1.37,reach=.36+(i%6)*.068+snap*.56;
        const size=(.025+(i%4)*.010)*(.56+strength*.48);
        this.place(chips,i,Math.cos(a)*reach,.3+(i%9)*.145,Math.sin(a)*reach-speed*.049,size,size,size,a,a*.59,clock);
      }
      shards.instanceMatrix.needsUpdate=chips.instanceMatrix.needsUpdate=true;
    };
  }

  monster() {
    const T=window.THREE;
    const flame=this.ribbon(8,15,`
      float split=pow(abs(sin(p.x*36.+p.y*11.-clock*14.)),3.);
      vec3 coal=mix(vec3(.135,.007,.019),tint,edge*.72+split*.28);
      coal=mix(coal,vec3(1.,.60,.12),pow(edge,2.)*split*.83);
      gl_FragColor=vec4(coal,alpha*ends*edge*(.36+split*.42));
    `,T.NormalBlending);
    const fang=new T.ConeGeometry(.33,1,4,1);
    const claws=this.instances(fang,this.basic(0x5a1a0b,T.NormalBlending),8);
    this.draw=({clock,strength,pulse,charge})=>{
      flame(clock,Math.min(1,strength), (n,t,j)=>{
        const side=n%2===0 ? 1 : -1, lane=Math.floor(n/2);
        const kink=Math.sin(j*2.6+n*1.8+clock*6.4)*.07*t;
        const reach=Math.sin(t*2.3+clock*3.8+lane)*(.18+.15*strength)*t;
        return [side*(.23+lane*.06+kink+reach),.83+lane*.105+t*(.72+strength*.36+charge*.24),
          -.18-lane*.06-t*(.16+strength*.15),side*(.092+.071*strength)*(1-t),.021,.02];
      });
      claws.material.opacity=Math.min(.81,strength*.76);
      for (let i=0;i<8;i++) {
        const side=i%2 ? 1 : -1, tier=Math.floor(i/2), grow=Math.max(0,1-pulse.age*2)*.23;
        this.place(claws,i,side*(.29+tier*.10),1.02+tier*.073,-.23-tier*.086,
          .21,.43+strength*.40+grow,.22,-.28+Math.sin(clock*5.4+i)*.16,0,-side*(.43+tier*.11));
      }
      claws.instanceMatrix.needsUpdate=true;
    };
  }

  speed() {
    const T=window.THREE;
    const slip=this.ribbon(3,17,`
      float filament=pow(edge,2.5);
      float dashes=.54+.46*pow(abs(sin(p.x*31.-clock*19.)),3.);
      gl_FragColor=vec4(mix(tint,vec3(.73,1.,.67),filament*.43),alpha*ends*filament*dashes);
    `);
    const leaf=new T.BufferGeometry();
    leaf.setAttribute('position',new T.Float32BufferAttribute([
      0,-.51,0, -.29,-.04,-.068, 0,.06,.112, .31,-.02,-.068,
      -.19,.30,-.06, .17,.28,-.065, .064,.61,0
    ],3));
    leaf.setAttribute('color',new T.Float32BufferAttribute([
      .42,.70,.31,.42,.72,.21,.89,1,.55,.45,.74,.30,.71,.92,.36,.58,.86,.29,.86,.96,.53
    ],3));
    leaf.setIndex([0,1,2,0,2,3,1,4,2,2,5,3,2,4,6,2,6,5]);
    leaf.computeVertexNormals();
    const ink=new T.MeshStandardMaterial({color:0xffffff,emissive:0x2f7b17,emissiveIntensity:.55,roughness:.74,
      transparent:true,depthWrite:false,side:T.DoubleSide,vertexColors:true});
    const leaves=this.instances(leaf,ink,33);
    leaves.name='Leaf Speed slipstream leaves';
    const color=new T.Color();
    for (let i=0;i<leaves.count;i++) leaves.setColorAt(i,color.setHSL(.19+i%7*.019,.65,.53+i%4*.074));
    this.draw=({clock,speed,strength,pulse,preview,burst})=>{
      const dash=pulse.event==='dash' ? Math.max(0,1-pulse.age*2.9) : 0;
      const wake=Math.max(dash,burst*.38);
      slip(clock,Math.min(.48,strength*.40),(n,t)=>{
        const side=n%2 ? 1 : -1, h=n%3;
        const wave=Math.sin(t*12.-clock*11.+n)*.067*t;
        return [side*(.29+t*.24)+wave,.22+h*.43+wave,
          .20-t*(.83+speed*.156+wake*.80),.019*(1-t),(.045+strength*.034)*(1-t),0];
      });
      leaves.material.opacity=Math.min(.90,strength*.91);
      for (let i=0;i<leaves.count;i++) {
        const life=(clock*(.92+i%5*.092)+i*.6180339)%1;
        const side=i%2 ? 1 : -1,twirl=i*2.39996+life*8.1+clock*1.4;
        const x=side*(.24+life*.58)+Math.sin(twirl)*(.056+life*.25);
        const y=.22+(i%6)*.18+Math.sin(twirl*.91)*life*.30;
        const z=.13-life*(1.25+speed*.18+wake*.71+(preview ? .30 : 0));
        const size=(.12+i%5*.032)*Math.pow(Math.sin(Math.PI*life),.61);
        this.place(leaves,i,x,Math.max(.07,y),z,size,size,size,twirl,twirl*1.74,-twirl*.58);
      }
      leaves.instanceMatrix.needsUpdate=true;
    };
  }

  water() {
    const T=window.THREE;
    const current=this.ribbon(4,30,`
      float swell=sin(p.x*39.-clock*9.+sin(p.y*6.+p.x*20.));
      float foam=pow(max(0.,swell),5.)*.57+pow(abs(p.y-.5)*2.,6.)*.64;
      vec3 water=mix(vec3(.01,.18,.36),tint,edge*.65+.18);
      gl_FragColor=vec4(mix(water,vec3(.87,.98,1.),foam),alpha*ends*(.31+edge*.58)*( .68+swell*.21+foam*.30));
    `,T.NormalBlending);
    const drops=this.instances(new T.IcosahedronGeometry(1,1),this.basic(0x78e5ff),31);
    this.draw=({clock,strength,speed,pulse})=>{
      const surge=Math.max(0,1-pulse.age*2.7)*pulse.gain;
      current(clock,Math.min(.95,strength*.95),(n,t)=>{
        const angle=n*Math.PI*.5+clock*(1.9+n*.1)+t*5.7;
        const r=.34+t*.41+.15*surge+Math.sin(t*15+clock*5+n)*.08;
        const band=n%2 ? .45+t*.85 : .12+t*.44;
        return [Math.cos(angle)*r,band+Math.sin(angle)*.13,Math.sin(angle)*r-t*speed*.073,
          Math.cos(angle)*.072,.087*(1-.48*t)*strength,Math.sin(angle)*.072];
      });
      drops.material.opacity=Math.min(.8,strength*.74);
      for (let i=0;i<drops.count;i++) {
        const life=(clock*(.91+i%3*.21)+i*.618)%1,angle=i*2.39996+clock*2.1;
        const r=.42+life*(.56+surge*.38),size=(.031+i%4*.011)*Math.sin(life*Math.PI);
        this.place(drops,i,Math.cos(angle)*r,Math.max(.052,(i%5)*.13+Math.sin(life*Math.PI)*(.34+i%7*.12)),
          Math.sin(angle)*r-life*speed*.09,size,size*(1.38+life*.75),size,angle*.41,0,-Math.cos(angle)*.72);
      }
      drops.instanceMatrix.needsUpdate=true;
    };
  }

  icebound() {
    const T=window.THREE;
    const cold=this.ribbon(5,20,`
      float wisps=pow(.5+.5*sin(p.x*19.-clock*3.4+p.y*9.),3.);
      gl_FragColor=vec4(mix(tint,vec3(.88,.98,1.),wisps*.67),alpha*ends*edge*(.21+wisps*.67));
    `);
    const crystals=this.instances(new T.CylinderGeometry(.014,.46,1.4,5,1),this.basic(0x92ddff),13);
    const flurries=this.instances(new T.OctahedronGeometry(1),this.basic(0xf0fcff),26);
    this.draw=({clock,strength,speed,pulse})=>{
      const freeze=Math.max(0,1-pulse.age*1.8)*pulse.gain;
      cold(clock,Math.min(.68,strength*.66),(n,t)=>{
        const angle=clock*(1.18+n*.13)+n*1.256+t*2.62;
        const r=.34+t*(.64+freeze*.25);
        const lift=(n%3)*.15+t*.19+Math.sin(t*7+n+clock*2.1)*.061;
        return [Math.sin(angle)*r,.18+lift,Math.cos(angle)*r-t*speed*.09,.014,.10+.05*t,.015];
      });
      crystals.material.opacity=Math.min(.78,strength*.67);
      flurries.material.opacity=Math.min(.93,strength*.76);
      for (let i=0;i<crystals.count;i++) {
        const a=i*2.39996+clock*.72,r=.55+(i%4)*.075+freeze*.15;
        this.place(crystals,i,Math.cos(a)*r,.21+(i%5)*.19+Math.sin(clock*2+i)*.12,Math.sin(a)*r,
          .10+(i%4)*.025,.19+(i%4)*.068+freeze*.07,.10+(i%4)*.025,Math.sin(a)*.83,a,Math.cos(a)*.68);
      }
      for (let i=0;i<flurries.count;i++) {
        const life=(clock*.43+i*.371)%1,a=i*2.39996+clock*.65,r=.45+life*.74;
        const size=(.019+i%3*.012)*Math.sin(Math.PI*life);
        this.place(flurries,i,Math.cos(a)*r,1.50-life*1.44,Math.sin(a)*r-life*speed*.093,size,size*.72,size,a,clock,life*6.2);
      }
      crystals.instanceMatrix.needsUpdate=flurries.instanceMatrix.needsUpdate=true;
    };
  }

  neon() {
    const T=window.THREE, color=new T.Color();
    const leds=this.instances(new T.BoxGeometry(1,1,1),this.basic(0xffffff),66);
    const diode=this.instances(new T.OctahedronGeometry(1),this.basic(0xffffff),12);
    this.draw=({clock,strength,speed,pulse})=>{
      const surge=Math.max(0,1-pulse.age*2.4)*pulse.gain;
      leds.material.opacity=Math.min(.85,strength*.74);
      diode.material.opacity=Math.min(.93,strength*.84);
      for (let i=0;i<leds.count;i++) {
        const lane=Math.floor(i/22),u=(i%22)/21,a=u*4.72+lane*2.09+clock*(lane===1 ? -1.8 : 2.2);
        const radius=.41+lane*.105+surge*.20;
        const gate=.45+.55*Math.sin(Math.PI*u),f=.48+.52*Math.cos(u*9-clock*5)**2;
        this.place(leds,i,Math.cos(a)*radius,.30+lane*.44+.16*Math.sin(a*1.4),Math.sin(a)*radius-speed*.038,
          .017+.015*f,.035*f,.102*gate*(1+surge*.25),0,-a,.14);
        leds.setColorAt(i,color.setHSL((clock*.30+u*.47+lane*.28)%1,.98,.56+.13*f));
      }
      for (let i=0;i<diode.count;i++) {
        const a=i*Math.PI/6+clock*2.3,r=.57+surge*.36,s=.039+i%3*.011;
        this.place(diode,i,Math.cos(a)*r,.32+i%4*.38+Math.sin(a)*.11,Math.sin(a)*r-speed*.042,s,s*.73,s,a,a*2,0);
        diode.setColorAt(i,color.setHSL((clock*.33+i*.16)%1,.98,.68));
      }
      leds.instanceMatrix.needsUpdate=diode.instanceMatrix.needsUpdate=true;
      leds.instanceColor.needsUpdate=diode.instanceColor.needsUpdate=true;
    };
  }
}
