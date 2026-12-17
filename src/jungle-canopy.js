const CANOPY_NIGHT=0x121a2f;
const CANOPY_BLACK=0x0b0d12;
const CANOPY_BLUE=0x00a8ff;

class JungleCanopy {
  constructor(arena) {
    const T=window.THREE;
    this.arena=arena;
    this.clock=arena.environment.time;
    this.reduced=arena.environment.reduced;
    this.root=new T.Group();
    this.root.name='Jungle Canopy';
    arena.group.add(this.root);
    this.bark=this.wood(0x4e4031,false);
    this.branch=this.wood(0x5d5039,true);
    this.vine=this.wood(0x567049,true);
    this.plank=this.wood(0x4c5140,false);
    this.steel=mat(CANOPY_NIGHT,.64,.49);
    this.recess=mat(CANOPY_BLACK,.85,.28);
    this.stone=mat(0x7b8271,.91,.08);
    this.trim=glow(CANOPY_BLUE,.72);
    this.lantern=glow(0xd7efff,.92);
    this.leaves=this.leafMaterial();
    this.forms={trunks:[],clumps:[],fans:[]};
    this.accent(this.trim,.78);
    this.accent(this.lantern,1.08);
    this.accent(this.vine,.32);
    this.ancientTree();
    this.platform();
    this.canopy();
    this.sunbeams();
    this.flocks=new JungleFlocks(this.root);
    this.step();
  }

  mesh(name,geometry,material) {
    const mesh=new window.THREE.Mesh(geometry,material);
    mesh.name=name;
    this.root.add(mesh);
    return mesh;
  }

  wood(color,moves) {
    const material=mat(color,.94,.03);
    material.userData.canopyWood={moves};
    this.bindSurface(material,moves,.0,moves ? .22 : 0);
    return material;
  }

  accent(material,gain) {
    const wood=material.userData.canopyWood;
    this.bindSurface(material,Boolean(wood?.moves),gain,wood ? .22 : 0);
  }

  bindSurface(material,wind,gain,grain) {
    const {lighting}=this.arena;
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,lighting.uniforms);
      shader.uniforms.canopyTime=this.clock;
      shader.uniforms.canopyGlow={value:gain};
      shader.uniforms.barkGain={value:grain || (material.userData.canopyWood ? .32 : 0)};
      shader.vertexShader='uniform float canopyTime;varying vec3 forestPoint;varying vec2 barkUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        barkUV=uv;
        ${wind ? 'float move=uv.x*uv.x; transformed.x+=move*sin(canopyTime*1.17+position.z*.14)*.22; transformed.z+=move*sin(canopyTime*.83+position.x*.21)*.13;' : ''}
        vec4 shape=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          shape=instanceMatrix*shape;
        #endif
        forestPoint=(modelMatrix*shape).xyz;
      `);
      shader.fragmentShader=ARENA_GOAL_SURFACE+'uniform float canopyGlow,barkGain;varying vec3 forestPoint;varying vec2 barkUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float furrow=sin(barkUV.y*170.+sin(barkUV.x*27.+barkUV.y*23.)*.85);
        float bristle=sin(barkUV.y*740.+sin(forestPoint.x*.94+forestPoint.z*.77)*1.8);
        float crease=pow(.5+.5*furrow,8.);
        float lichen=smoothstep(.53,.91,sin(forestPoint.y*.68+forestPoint.z*.96)*cos(forestPoint.x*.62+forestPoint.y*.36));
        diffuseColor.rgb*=1.-barkGain*(crease*.58+bristle*.045);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.095,.138,.061),lichen*barkGain*.32);
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float run=abs(fract((forestPoint.z+forestPoint.x*.51)*.045-arenaCueTime*.61)-.5);
        vec3 blue=mix(vec3(.015,.36,1.),arenaCueTint,.20);
        totalEmissiveRadiance+=blue*arenaCue*canopyGlow*(.27+exp(-20.*run)*.95+arenaProjection(forestPoint,1.)*.27);
      `);
    };
    material.customProgramCacheKey=()=>`evo-tree-surface-${Number(wind)}`;
  }

  bough(name,points,radii,material=this.bark,sides=13,steps=26) {
    const T=window.THREE;
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const frames=path.computeFrenetFrames(steps,false);
    const positions=[],uv=[],indices=[];
    const vertex=new T.Vector3();
    for (let i=0;i<=steps;i++) {
      const u=i/steps, along=u*(radii.length-1), section=Math.min(radii.length-2,Math.floor(along));
      const radius=T.MathUtils.lerp(radii[section],radii[section+1],along-section);
      const center=path.getPointAt(u);
      for (let j=0;j<=sides;j++) {
        const t=j/sides, roll=t*Math.PI*2;
        const angle=roll+Math.sin(u*5)*.19+u*.24;
        const wood=radius*(1+.12*Math.cos(roll*5+u*2.6)+.065*Math.sin(roll*9-u*6)+.025*Math.cos(roll*3+u*19));
        vertex.copy(center).addScaledVector(frames.normals[i],Math.cos(angle)*wood).addScaledVector(frames.binormals[i],Math.sin(angle)*wood);
        positions.push(...vertex.toArray()); uv.push(u,t);
        if (i<steps&&j<sides) {
          const a=i*(sides+1)+j,b=a+sides+1;
          indices.push(a,a+1,b,a+1,b+1,b);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return this.mesh(name,geo,material);
  }

  ancientTree() {
    this.bough('Ancient main trunk',[[-15,-55,-12],[-16,-32,-10],[-19,-12,-9],[-19.5,4,-11],[-21,17,-15],[-23,29,-18]],
      [11.3,9.2,7.25,4.67,2.98,.35],this.bark,30,47);
    const braces=[
      [[-19,-14,-11],[-12,-8,-3],[-4,-3.35,7],[8,-2.75,13],[16,-2.5,19]],
      [[-17,-21,-11],[-10,-13,-13],[1,-7.4,-17],[12,-4.9,-20],[19,-3.2,-26]],
      [[-17,-29,-12],[-11,-21,-21],[-5,-13,-28],[8,-7.4,-30],[17,-4,-33]],
      [[-19,-8,-8],[-20,-3.4,3],[-21,-3,16],[-24.8,-2.1,26],[-28,-.1,31]],
      [[-18,-39,-11],[-3,-31,6],[11,-23,16],[23,-20,28]]
    ];
    for (const [i,path] of braces.entries()) this.bough(`Load-bearing bough ${i+1}`,path,[i===0 ? 4.8 : 4.25,3.4,2.2,1.37,.25],this.bark,17,31);
    for (let i=0;i<6;i++) {
      const a=i*Math.PI/3, x=Math.cos(a),z=Math.sin(a);
      this.bough('Root buttress',[[-15,-43,-12],[-15+x*8,-49,-12+z*8],[-15+x*20,-54,-12+z*20],[-15+x*27,-55,-12+z*27]],
        [4.7,3.5,1.85,.09],this.bark,12,15);
    }
    const crown=[
      [[-20,3,-11],[-23,8,1],[-24,13,12],[-22,15.7,19]],
      [[-21,14,-14],[-15,19,-22],[-4,21.4,-24],[7,21.5,-25]],
      [[-23,17,-15],[-27,21,-8],[-30,21,4],[-32,24.7,9]],
      [[-23,22,-17],[-22,26,-6],[-15,28,4],[-2,27.7,11]],
      [[-21,14,-15],[-23,17,-26],[-19,20,-38],[-11,20.9,-42]],
      [[-22,24,-19],[-28,29,-28],[-40,33,-32]]
    ];
    for (const [i,path] of crown.entries()) {
      this.bough('Forked canopy limb',path,[3.2,2.28,1.26,.11],this.branch,17,25);
      const [x,y,z]=path.at(-1);
      for (let j=0;j<6;j++) {
        const a=j*2.39+i*.52;
        this.crownCluster(x+Math.cos(a)*(3.1+j*.65),y+seeded(i*44+j)*2.9,z+Math.sin(a)*(3.1+j*.56),5.9+j*.27,i*12+j,true);
      }
      for (let j=0;j<4;j++) {
        const a=i*9+j, start=[x-3+seeded(a)*6,y+1.2,z-3+seeded(a+21)*6];
        this.hangingVine(start,4.8+seeded(a+39)*8,a);
      }
    }
    for (let i=0;i<7;i++) {
      const x=-14.6-i*.36, z=-13.5+i*1.64;
      this.bough('Twisting root vine',[[x,13.4,z],[x-1.8,5.9,z+1.43],[x+1.22,-2.6,z+.8],[x-2.4,-11.4,z-1.7]],
        [.15,.18,.13,.043],this.vine,7,20);
    }
  }

  platform() {
    const T=window.THREE,{halfWidth:w,halfLength:l}=this.arena;
    const dry=new ArenaPropBatch(this.root);
    const wood=[this.plank,mat(0x666049,.92),mat(0x514b3c,.92)];
    const nail=new T.CylinderGeometry(1,1,1,6);
    dry.box(this.recess,0,-.46,0,w*2+1.02,.84,l*2+1.6);
    for (const side of [-1,1]) {
      const outer=side*(w+1.64);
      dry.box(this.steel,side*(w+.77),-.57,0,.32,1.07,l*2+.9);
      dry.box(this.steel,side*(w+2.6),-.59,0,.28,.88,l*2+2.25);
      dry.box(this.trim,side*(w+2.72),-.28,0,.032,.046,l*2-2.1);
      for (let i=-27;i<=27;i++) dry.box(wood[(i+30)%3],outer,-.16,i*.866,2.17,.24,.828);
      for (const z of [-21,-14,-7,0,7,14,21]) {
        dry.box(this.steel,side*(w+1.9),-1.05,z,3.28,.72,.56);
        dry.bar(this.steel,[side*(w+2.55),-.58,z],[side*(w+.26),-3.93,z-.63],.135);
        dry.box(this.stone,side*(w+2.58),.31,z,.46,.86,.47);
        dry.box(this.trim,side*(w+2.60),.72,z,.285,.075,.288);
        for (const x of [.52,2.18]) dry.put(nail,this.steel,side*(w+x),-.027,z,.062,.028,.062);
      }
      this.weave(dry,true,side,0,l-1.27);
      for (const end of [-1,1]) {
        dry.box(this.steel,side*7.41,-.48,end*(l+1.34),16.45,.72,2.9);
        for (let i=0;i<17;i++) dry.box(wood[i%3],side*(i*.91+.46),-.14,end*(l+1.41),.86,.22,2.67);
        this.weave(dry,false,end,side*((w+3.58)*.5),(w-3.93)*.5);
        this.goalLantern(dry,side,end);
        this.carvedPier(dry,side,end);
        const x=side*17,z=end*16;
        this.bough('Floodlight mast',[[side*(w+1.8),-3.5,z],[x,-.7,z],[x,.9,z],[x,10.86,z]],
          [.48,.32,.24,.15],this.bark,10,25);
        dry.bar(this.steel,[side*(w+1.57),-2.04,z-.74],[x,.71,z],.11);
        dry.bar(this.steel,[side*(w+1.57),-2.04,z+.74],[x,.71,z],.11);
        dry.box(this.steel,x,10.72,z,.66,.26,.57);
        dry.box(this.trim,x-side*.113,10.55,z,.080,.047,.43);
      }
    }
    for (const z of [-22,-12.6,0,12.6,22]) {
      dry.box(this.steel,0,-1.34,z,w*2+5,.67,.65);
      dry.bar(this.steel,[-15.49,-1.35,z],[9.15,-4.9,z+1.73],.125);
      dry.bar(this.recess,[15.42,-1.35,z],[-7.22,-4.7,z-1.81],.122);
    }
    dry.finish();
  }

  weave(batch,alongZ,side,center,half) {
    const edge=side*(alongZ ? this.arena.halfWidth+.43 : this.arena.halfLength+.47);
    for (const base of [.70,.92,1.14]) {
      for (const across of [-1,1]) {
        const points=[];
        const count=Math.ceil(half*2/1.30);
        for (let i=0;i<=count;i++) {
          const u=center-half+i/count*half*2;
          const wave=across*Math.cos(i*1.47)*.070*side;
          const y=base+Math.sin(i*1.24+base*7+across*.9)*.06;
          points.push(alongZ ? [edge+wave,y,u] : [u,y,edge+wave]);
        }
        for (let i=1;i<points.length;i++) batch.bar(across>0 ? this.plank : this.vine,points[i-1],points[i],.069);
      }
    }
    const rail=Array.from({length:9},(_,i)=>{
      const u=center-half+i*half/4,y=1.29+.067*Math.sin(i*1.8);
      return alongZ ? [edge+.36*side,y,u] : [u,y,edge+.40*side];
    });
    this.bough('Overlapping branch handrail',rail,[.116,.084,.106],this.branch,8,22);
  }

  goalLantern(batch,side,end) {
    const T=window.THREE,l=this.arena.halfLength,x=side*4.18,z=end*(l+1.97);
    this.bough('Goal canopy arch',[[x*1.26,-.45,z+end*.35],[x,1.84,z],[x*.79,3.84,z-end*.20],[x*.28,4.42,z-end*.09],[0,4.34,z]],
      [.53,.39,.242,.12,.047],this.branch,11,24);
    this.bough('Reactive climbing vine',[[x*1.24,-.12,z-end*.13],[x*1.02,1.06,z-end*.22],[x*.88,2.58,z+end*.04],[x*.70,4.03,z+end*.08]],
      [.071,.098,.081,.028],this.vine,7,18);
    const shell=new T.CylinderGeometry(1,1,1,6), core=new T.OctahedronGeometry(1,0);
    const px=x*.84, pz=z-end*.27;
    batch.bar(this.steel,[px,3.79,pz],[px,3.11,pz],.027);
    batch.put(shell,this.steel,px,3.08,pz,.28,.16,.28);
    batch.put(core,this.lantern,px,2.82,pz,.168,.266,.168);
    batch.put(shell,this.steel,px,2.55,pz,.23,.087,.23);
    batch.put(shell,this.trim,px,2.585,pz,.24,.028,.24);
    for (let i=0;i<4;i++) {
      const a=(i+.5)*Math.PI*.5;
      batch.bar(this.steel,[px+Math.cos(a)*.197,3.10,pz+Math.sin(a)*.197],[px+Math.cos(a)*.153,2.54,pz+Math.sin(a)*.153],.022);
    }
  }

  carvedPier(batch,side,end) {
    const x=side*(this.arena.halfWidth+1.42), z=end*(this.arena.halfLength-1.14),yaw=Math.atan2(side,end);
    batch.box(this.steel,x,.29,z,1.26,.58,1.26,yaw);
    batch.box(this.stone,x,.95,z,.89,1.42,.91,yaw);
    batch.box(this.plank,x,1.72,z,.98,.23,.98,yaw);
    const face=z-end*.466;
    const px=x-side*.01;
    for (const lift of [.58,.84,1.10]) {
      batch.bar(this.recess,[px-.21,lift+.105,face],[px,lift,face-end*.019],.052);
      batch.bar(this.recess,[px,lift,face-end*.019],[px+.21,lift+.105,face],.052);
      batch.bar(this.trim,[px-.17,lift+.127,face-end*.031],[px,lift+.047,face-end*.046],.021);
      batch.bar(this.trim,[px,lift+.047,face-end*.046],[px+.17,lift+.127,face-end*.031],.021);
    }
  }

  hangingVine(start,drop,seed) {
    const [x,y,z]=start, bend=.6+seeded(seed+5)*1.38;
    this.bough('Hanging liana',[[x,y,z],[x+bend*.34,y-drop*.26,z-.33],[x+bend,y-drop*.68,z+.24],[x+bend*.68,y-drop,z+.57]],
      [.076,.063,.041,.011],this.vine,6,14);
  }

  leafMaterial() {
    const material=new window.THREE.MeshStandardMaterial({color:0xffffff,roughness:.87,vertexColors:true,side:window.THREE.DoubleSide});
    material.onBeforeCompile=shader=>{
      shader.uniforms.canopyTime=this.clock;
      shader.vertexShader='uniform float canopyTime;varying vec3 leafPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 seed=instanceMatrix[3].xyz;
          float gust=sin(canopyTime*1.03+seed.x*.18+seed.z*.16);
          transformed.x+=gust*(.031+position.y*.055);
          transformed.z+=.033*sin(canopyTime*1.76+seed.z*.33+position.x*2.1);
        #endif
        leafPoint=position;
      `);
      shader.fragmentShader='varying vec3 leafPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float veins=.5+.5*sin(leafPoint.x*21.8+leafPoint.z*16.1+leafPoint.y*14.7);
        diffuseColor.rgb*=.89+veins*.12+clamp(leafPoint.y*.10,-.085,.13);
      `);
    };
    material.customProgramCacheKey=()=> 'evo-canopy-foliage';
    return material;
  }

  leafFan() {
    const T=window.THREE,pos=[],index=[],tints=[];
    const tones=[0x457137,0x4a7338,0x5b8141,0x396f39,0x649543].map(h=>new T.Color(h));
    // Parabolic compound fronds with individual, folded leaflets and gaps along their ribs.
    for (let stem=0;stem<7;stem++) {
      const a=stem*2.3999,cs=Math.cos(a),sn=Math.sin(a), length=.76+seeded(stem+33)*.61;
      for (let joint=1;joint<=7;joint++) for (const side of [-1,1]) {
        const u=joint/8, span=(.10+.39*Math.sin(u*Math.PI))*length, width=span*.22;
        const rootX=cs*u*length,rootZ=sn*u*length, rootY=.14+Math.sin(u*Math.PI*.92)*.44-u*u*.13;
        const dx=cs*.45-sn*side*.89,dz=sn*.45+cs*side*.89,base=pos.length/3;
        const color=tones[(stem+joint+(side>0 ? 1 : 0))%tones.length];
        for (const [along,across,lift] of [[0,0,0],[.39,-1,.015],[.50,0,.063],[.53,1,.012],[1,0,-.071]]) {
          pos.push(rootX+along*dx*span-dz*across*width,rootY+lift,rootZ+along*dz*span+dx*across*width);
          tints.push(color.r*(1+lift),color.g*(1+lift),color.b*(1+lift));
        }
        index.push(base,base+1,base+2,base,base+2,base+3,base+1,base+4,base+2,base+2,base+4,base+3);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  }

  crownCluster(x,y,z,size,seed,detailed) {
    const vertical=size*(.32+seeded(seed+12)*.23);
    const clearOfPitch=(cx,cy,cz,width,height)=>{
      const {halfWidth:w,halfLength:l}=this.arena;
      return cy+height<-1.2 || cy-height>7.8 || Math.abs(cx)>w+1.0+width || Math.abs(cz)>l+1.0+width;
    };
    if (!clearOfPitch(x,y,z,size*1.16,vertical*1.2)) return;
    this.forms.clumps.push([x,y,z,size,vertical,size*(.78+seeded(seed)*.28),seed]);
    if (detailed) for (let i=0;i<4;i++) {
      const a=i*2.3999+seed*.63, r=size*(.43+i*.115);
      const tx=x+Math.cos(a)*r,ty=y+size*(.12+seeded(seed+i)*.24),tz=z+Math.sin(a)*r;
      if (clearOfPitch(tx,ty,tz,size*.96,size*.38)) {
        this.forms.fans.push([tx,ty,tz,size*.63,size*.63,size*.63,seed+i]);
        this.forms.clumps.push([tx,ty-size*.21,tz,size*.47,vertical*.47,size*.44,seed+i]);
      }
    }
  }

  canopy() {
    const T=window.THREE;
    // These rings overlap vertically so looking over the barrier reveals foliage well below the deck.
    for (const [tier,count,ring] of [[0,15,39],[1,25,59],[2,34,92],[3,41,133]]) {
      for (let i=0;i<count;i++) {
        const k=tier*101+i,a=i/count*Math.PI*2+tier*.29, v=seeded(k+92), radius=ring+v*(tier ? 25 : 13);
        const x=Math.cos(a)*radius,z=Math.sin(a)*radius;
        const y=-10+v*22+Math.cos(a*.96+tier)*5-tier*1.89;
        const stem=2.1+v*2.1;
        this.forms.trunks.push([x,(y-54)*.5,z,stem,y+54,stem,k]);
        if (tier===0 && i%3!==2) {
          const spread=5+v*6;
          this.bough('Neighboring fork',[[x,y-11,z],[x+Math.sin(a)*spread*.63,y-6,z-Math.cos(a)*spread*.58],
            [x+Math.sin(a)*spread,y-2.06,z-Math.cos(a)*spread]], [stem*.39,stem*.21,.11],this.branch,8,12);
          this.hangingVine([x+Math.sin(a)*spread,y-1.6,z-Math.cos(a)*spread],5.1+v*8,k);
        }
        for (let j=0;j<4;j++) {
          const turn=j*2.3999+k, scale=6.0+seeded(k*3+j)*(tier<2 ? 5.3 : 9.4), depth=j===3 ? -7.9 : 1.4;
          this.crownCluster(x+Math.cos(turn)*j*3.46,y+depth+j*.76,z+Math.sin(turn)*j*3.35,scale,k*11+j,tier===0 && j<2);
        }
      }
    }
    for (let i=0;i<72;i++) {
      const a=i*2.39996,r=26+seeded(i+106)*111;
      this.crownCluster(Math.cos(a)*r,-28+seeded(i+87)*9,Math.sin(a)*r,7+seeded(i+101)*5,i+266,false);
    }
    const mound=new T.IcosahedronGeometry(1,2);
    const p=mound.getAttribute('position'), normals=mound.getAttribute('normal'),colors=[];
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const curl=Math.sin(x*9.1+y*6.1+z*7.9)*Math.sin(z*7.2-x*4.6);
      const grain=Math.sin(x*30.1+y*28.3+z*36.7);
      const r=.96+curl*.116+grain*.037;
      p.setXYZ(i,x*r,y*r,z*r);
      normals.setXYZ(i,x,y,z);
      const shade=.81+y*.14+curl*.105+grain*.045;
      colors.push(shade*.97,shade,shade*.94);
    }
    mound.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    this.vegetation('Layered foliage crowns',mound,this.leaves,this.forms.clumps,[0x345b36,0x416340,0x2d523a,0x45653d,0x224d3a]);
    this.vegetation('Wind-bent compound fronds',this.leafFan(),this.leaves,this.forms.fans,[0xc6dcc0,0xa4c59c,0x9dc9a5]);
    this.vegetation('Neighboring giant trunks',new T.CylinderGeometry(.72,1.16,1,8),this.bark,this.forms.trunks,[0xb3a59a,0x9a998c,0xb7b3a1]);
    const banks=new ArenaPropBatch(this.root),land=mat(0x496450,.96),shadow=mat(0x304339,.95);
    const ridge=new T.IcosahedronGeometry(1,1);
    for (let i=0;i<29;i++) {
      const a=i/29*Math.PI*2,r=139+seeded(i+188)*20;
      banks.put(ridge,i%3===0 ? land : shadow,Math.cos(a)*r,-23,Math.sin(a)*r,20+seeded(i)*9,16+seeded(i+55)*30,23+seeded(i+91)*11,0,i*.81);
    }
    banks.box(shadow,0,-56,0,378,2,378);
    banks.finish();
  }

  vegetation(name,geometry,material,forms,palette) {
    const T=window.THREE, mesh=new T.InstancedMesh(geometry,material,forms.length);
    const transform=new T.Object3D(), color=new T.Color();
    forms.forEach(([x,y,z,w,h,d,k],i)=>{
      transform.position.set(x,y,z);
      transform.scale.set(w,h,d);
      transform.rotation.set((seeded(k+95)-.5)*.11,k*2.3999,(seeded(k+12)-.5)*.12);
      transform.updateMatrix();
      mesh.setMatrixAt(i,transform.matrix);
      mesh.setColorAt(i,color.setHex(palette[i%palette.length]));
    });
    mesh.name=name;
    mesh.computeBoundingSphere();
    this.root.add(mesh);
  }

  sunbeams() {
    const T=window.THREE;
    const shader=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      uniforms:{strength:{value:.099},cue:this.arena.lighting.uniforms.arenaCue},
      vertexShader:`varying vec2 p;varying vec3 eye,n;void main(){p=uv;vec4 e=modelViewMatrix*vec4(position,1.);
        eye=normalize(-e.xyz);n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*e;}`,
      fragmentShader:`uniform float strength,cue;varying vec2 p;varying vec3 eye,n;void main(){
        float body=pow(abs(dot(normalize(eye),normalize(n))),1.23);
        float fade=smoothstep(.04,.35,p.y)*(1.-smoothstep(.84,1.,p.y));
        gl_FragColor=vec4(.92,.95,.66,body*fade*strength*(1.-cue*.62));
        #include <encodings_fragment>
      }`});
    const shaft=new T.CylinderGeometry(.35,2.7,1,18,1,true),up=new T.Vector3(0,1,0);
    for (const [x,y,z,len,wide] of [[-29,18,-16,28,1],[-30,21,12,32,1.35],[23,18,-24,31,.9],
      [33,17,8,37,1.23],[-37,26,-36,41,1.43],[12,23,32,35,.91],[-28,24,-4,28,.74]]) {
      const ray=this.mesh('Canopy sunlight shaft',shaft,shader);
      ray.position.set(x,y-len*.38,z);
      ray.quaternion.setFromUnitVectors(up,new T.Vector3(-.43,1,.24).normalize());
      ray.scale.set(wide,len,wide);
      ray.renderOrder=2;
    }
  }

  step() { this.flocks.step(this.reduced ? 0 : this.clock.value); }
}

class JungleFlocks {
  constructor(root) {
    const T=window.THREE;
    const routes=[
      {seconds:31, phase:.04, count:7, points:[[-30,8,-26],[-13,9,-38],[17,12,-38],[31,10,-22],[38,9,11],[24,11,35],[-5,11,39],[-34,10,21]]},
      {seconds:25, phase:.11, count:6, points:[[31,17,-37],[23,16,-11],[11,14,17],[-3,16,36],[-25,15,39],[-38,16,18],[-29,17,-18],[2,18,-36]]}
    ];
    this.form=new T.Object3D();
    this.hinge=new T.Object3D();
    this.heading=new T.Vector3();
    this.ahead=new T.Vector3();
    this.across=new T.Vector3();
    this.composed=new T.Matrix4();
    this.birds=routes.flatMap(({seconds,phase,count,points})=>{
      const path=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)),true,'centripetal');
      return Array.from({length:count},(_,i)=>{
        const row=Math.ceil(i/2), side=i%2===0 ? -1 : 1;
        return {path,seconds,phase:phase-row*.016,spacing:side*row*1.98,lift:row*.21,scale:.92+seeded(i+31)*.49};
      });
    });
    const palette=[0xe86535,0xffca59,0x32bddd,0x48ad91,0xec463e];
    const color=new T.Color(), white=new T.Color(0xffffff);
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.79,side:T.DoubleSide});
    const right=this.wing();
    this.meshes=[this.body(),right.clone().scale(-1,1,1),right].map((geometry,j)=>{
      const mesh=new T.InstancedMesh(geometry,material,this.birds.length);
      mesh.name=['Macaw bodies','Left flight feathers','Right flight feathers'][j];
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      for (let i=0;i<this.birds.length;i++) {
        color.setHex(palette[i%palette.length]);
        if (j===0) color.lerp(white,.29);
        mesh.setColorAt(i,color);
      }
      root.add(mesh);
      return mesh;
    });
    this.step(0);
  }

  body() {
    const T=window.THREE;
    const parts=[
      [.001,0,-.06,.142,.142,.32,0xffffff],
      [0,.069,.214,.118,.122,.146,0xffffff],
      [0,-.03,.335,.070,.073,.096,0x343748],
      [.086,.083,.278,.035,.063,.068,0xffecd6],
      [-.086,.083,.278,.035,.063,.068,0xffecd6],
      [.110,.099,.301,.014,.019,.018,0x171c22],
      [-.110,.099,.301,.014,.019,.018,0x171c22],
      [.039,-.033,-.417,.037,.046,.274,0x5f8390],
      [-.039,-.033,-.417,.037,.046,.274,0x5f8390]
    ];
    const position=[], tints=[], indices=[],color=new T.Color();
    const shape=new T.SphereGeometry(1,9,6);
    const vertices=shape.getAttribute('position'),elements=shape.getIndex().array;
    for (const [x,y,z,w,h,d,hex] of parts) {
      const start=position.length/3;
      color.setHex(hex);
      for (let i=0;i<vertices.count;i++) {
        position.push(x+vertices.getX(i)*w,y+vertices.getY(i)*h,z+vertices.getZ(i)*d);
        tints.push(color.r,color.g,color.b);
      }
      for (const index of elements) indices.push(start+index);
    }
    shape.dispose();
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  wing() {
    const T=window.THREE;
    const profile=[[0,0,.19],[.28,.053,.225],[.63,.072,.134],[.95,.036,-.10],[1.046,.004,-.23],
      [.91,.005,-.224],[.96,-.007,-.35],[.77,-.015,-.30],[.78,-.035,-.423],[.593,-.019,-.342],
      [.51,-.028,-.375],[.33,-.019,-.27],[0,-.01,-.19]];
    const position=[[.34,.069,-.07],...profile], colors=[], indices=[];
    for (const [x] of position) {
      const tip=T.MathUtils.smoothstep(x,.45,1.01);
      colors.push(1-tip*.53,1-tip*.34,1-tip*.20);
    }
    for (let i=1;i<=profile.length;i++) indices.push(0,i,i%profile.length+1);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(position.flat(),3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  step(time) {
    if (this.time===time) return;
    this.time=time;
    for (const [i,bird] of this.birds.entries()) {
      const {form,hinge,heading,ahead,across,composed,meshes}=this;
      const u=((time/bird.seconds+bird.phase)%1+1)%1;
      bird.path.getPointAt(u,form.position);
      bird.path.getTangentAt(u,heading);
      bird.path.getTangentAt((u+.018)%1,ahead);
      across.set(heading.z,0,-heading.x).normalize();
      form.position.addScaledVector(across,bird.spacing+.27*Math.sin(time*1.21+i));
      form.position.y+=bird.lift+.29*Math.sin(time*2.15+i*.74);
      const turn=heading.z*ahead.x-heading.x*ahead.z;
      form.rotation.set(-Math.asin(heading.y),Math.atan2(heading.x,heading.z),
        clamp(-turn*2.35,-.46,.46)+.062*Math.sin(time*2.42+i),'YXZ');
      form.scale.setScalar(bird.scale);
      form.updateMatrix();
      meshes[0].setMatrixAt(i,form.matrix);
      const glide=.16+.84*window.THREE.MathUtils.smoothstep(Math.sin(time*1.19+i*.82),.09,.74);
      const flap=.08+Math.sin(time*13.7+i*.94)*.82*glide;
      for (const side of [-1,1]) {
        hinge.position.x=side*.089;
        hinge.rotation.z=side*flap;
        hinge.updateMatrix();
        meshes[side<0 ? 1 : 2].setMatrixAt(i,composed.multiplyMatrices(form.matrix,hinge.matrix));
      }
    }
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate=true;
  }
}
