const OCEAN_WATERLINE=-13.35;
const CARGO_HULL_STATIONS=[
  [-60,16.7,-6.05],[-55,20.2,-6.05],[-44,22.05,-6.05],[-22,22.15,-6.05],
  [16,22.15,-6.05],[29,21.7,-5.99],[39,19.42,-5.69],[47,16.25,-5.17],
  [54,11.13,-4.81],[59,6.16,-4.42],[63,1.24,-4.11],[64.2,.12,-4.04]
];

const CARGO_WATER_VERTEX=`
  uniform float clock,waterline;
  varying vec3 surfacePoint,surfaceNormal;
  varying vec2 waveCell;
  void wave(vec2 q,vec2 dir,float length,float height,float rate,float chop,inout vec3 p,inout vec3 dx,inout vec3 dz){
    float k=6.283185/length;
    float theta=k*dot(dir,q)-clock*rate;
    float h=sin(theta),v=cos(theta), steep=chop*height;
    p+=vec3(dir.x*steep*v,height*h,dir.y*steep*v);
    vec3 change=vec3(-dir.x*steep*h,height*v,-dir.y*steep*h)*k;
    dx+=change*dir.x;
    dz+=change*dir.y;
  }
  void main(){
    waveCell=position.xz;
    vec3 p=vec3(position.x,waterline,position.z),dx=vec3(1.,0.,0.),dz=vec3(0.,0.,1.);
    wave(waveCell,vec2(.35,.93675),22.,1.0,1.79,.77,p,dx,dz);
    wave(waveCell,vec2(-.72,.694),13.,.48,2.24,.61,p,dx,dz);
    wave(waveCell,vec2(.91,.4146),8.7,.29,2.76,.54,p,dx,dz);
    wave(waveCell,vec2(-.28,-.96),5.7,.12,3.27,.42,p,dx,dz);
    surfacePoint=(modelMatrix*vec4(p,1.)).xyz;
    surfaceNormal=normalize(cross(dz,dx));
    gl_Position=projectionMatrix*viewMatrix*vec4(surfacePoint,1.);
  }`;

const CARGO_WATER_FRAGMENT=ARENA_GOAL_SURFACE+`
  uniform float clock,waterline;
  uniform vec3 sun,sky;
  varying vec3 surfacePoint,surfaceNormal;
  varying vec2 waveCell;
  float hash(vec2 p){return fract(sin(dot(p,vec2(21.17,92.41)))*43758.5453);}
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  float hullBeam(float z){
    if(z< -55.) return mix(15.95,19.18,smoothstep(-60.,-55.,z));
    if(z< -44.) return mix(19.18,20.97,smoothstep(-55.,-44.,z));
    if(z< 29.) return 21.;
    if(z< 47.) return mix(20.5,15.4,(z-29.)/18.);
    if(z< 59.) return mix(15.4,5.8,(z-47.)/12.);
    return mix(5.8,.08,smoothstep(59.,64.3,z));
  }
  void main(){
    vec3 view=normalize(cameraPosition-surfacePoint);
    float distanceToEye=distance(cameraPosition,surfacePoint);
    vec2 p=waveCell;
    vec2 ripple=vec2(sin(p.x*3.7+p.y*1.1+clock*2.8)+.52*sin(-p.x*6.4+p.y*5.2-clock*3.6),
      cos(p.x*2.9-p.y*3.94-clock*2.4)+.51*sin(p.x*5.9+p.y*6.3-clock*4.7));
    float detail=1.-smoothstep(28.,105.,distanceToEye);
    vec3 n=normalize(surfaceNormal+vec3(ripple.x,0.,ripple.y)*(.041+detail*.044));
    vec3 halfVector=normalize(sun+view);
    float fresnel=.033+.64*pow(1.-max(0.,dot(view,n)),4.3);
    float horizonLight=clamp(dot(reflect(-view,n),sun)*.40+.48,0.,1.);
    float height=surfacePoint.y-waterline;
    float swell=smoothstep(-1.42,1.47,height);
    vec3 deep=vec3(.007,.039,.105), scatter=vec3(.021,.22,.43);
    vec3 reflection=mix(vec3(.063,.180,.348),sky*.78,horizonLight);
    vec3 water=mix(mix(deep,scatter,swell*(.45+.55*max(0.,dot(n,sun)))),reflection,fresnel);
    float specular=max(0.,dot(halfVector,n));
    water+=vec3(.95,.86,.68)*(pow(specular,105.)*.59+pow(specular,23.)*.125)*(1.-fresnel*.54);

    // The bow throws two diverging arms, with shorter wavelets alongside the hull.
    float behind=max(0.,63.-p.y),a=abs(p.x);
    float broadNoise=noise(vec2(a*.46,p.y*.34+clock*1.07));
    float lace=noise(vec2(a*1.64,p.y*2.11+clock*2.1));
    float churning=smoothstep(.21,.78,broadNoise*.60+lace*.40);
    float arms=smoothstep(0.,7.,behind)*(1.-smoothstep(117.,208.,behind));
    float wakeEdge=a-(.75+behind*.56);
    float wake=exp(-abs(wakeEdge)*.69)+exp(-abs(wakeEdge-3.2-behind*.037)*.91)*.48;
    float diverging=(.72+.28*sin(p.y*.82+a*1.91+clock*2.63+3.*broadNoise));
    float alongHull=a-hullBeam(p.y);
    float rub=smoothstep(-.90,.35,alongHull)*(1.-smoothstep(.65,4.1,alongHull));
    rub*=smoothstep(-62.,-53.,p.y)*(1.-smoothstep(62.7,65.,p.y));
    float churnAft=max(0.,-58.-p.y);
    float wash=smoothstep(0.,4.,churnAft)*(1.-smoothstep(51.,139.,churnAft));
    wash*=exp(-a*a/pow(5.0+churnAft*.16,2.));
    float foam=smoothstep(1.01,1.66,height+(lace-.51)*.59)*(.27+.55*churning);
    foam=max(foam,arms*wake*diverging*(.44+churning*.50));
    foam=max(foam,rub*(.41+churning*.53));
    foam=max(foam,wash*churning*(.59+.16*sin(p.y*.88+a*.33+clock*4.4)));
    water=mix(water,vec3(.67,.82,.94),clamp(foam,0.,.93));
    water+=arenaCueTint*(arenaCue*.20)*(foam+.33*arenaProjection(surfacePoint,0.));
    water=mix(water,sky,smoothstep(115.,228.,distanceToEye));
    gl_FragColor=vec4(water,1.);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }`;

/* The field uses a fixed origin. Only the hull and visual deck fittings ride the swell. */
class OceanCargoShip {
  constructor(arena) {
    const T=window.THREE;
    this.arena=arena;
    this.clock=arena.environment.time;
    this.reduced=arena.environment.reduced;
    this.root=new T.Group();
    this.root.name='EVO Carrier';
    this.exterior=new T.Group();
    this.exterior.name='Floating hull and deck equipment';
    this.foundation=new T.Group();
    this.foundation.name='Fixed container pitch foundation';
    arena.group.add(this.root);
    this.root.add(this.exterior,this.foundation);
    this.navy=mat(0x121a2f,.65,.52);
    this.black=mat(0x0b0d12,.76,.36);
    this.steel=mat(0x3b4f69,.55,.60);
    this.white=mat(0xd9e6ef,.65,.30);
    this.blue=mat(0x1e90ff,.55,.34);
    this.glass=new T.MeshPhysicalMaterial({color:0x152943,roughness:.23,metalness:.32,clearcoat:.6});
    this.trim=glow(0x00a8ff,.75);
    this.lamps=glow(0xd5eaff,1.22);
    this.goalLighting(this.trim,.52);
    this.goalLighting(this.lamps,.67);
    this.goalLighting(this.steel,.14);
    this.goalLighting(this.blue,.22);
    this.goalLighting(this.navy,.14);
    this.goalLighting(this.white,.13);
    this.ribs=this.corrugation();
    this.ocean();
    this.hull();
    this.containers();
    this.deck();
    this.spray();
    this.step();
  }

  mesh(parent,name,geometry,material) {
    const mesh=new window.THREE.Mesh(geometry,material);
    mesh.name=name;
    parent.add(mesh);
    return mesh;
  }

  goalLighting(material,strength) {
    const {lighting}=this.arena;
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,lighting.uniforms);
      shader.uniforms.cargoCueGain={value:strength};
      shader.vertexShader='varying vec3 cargoPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 cargoVertex=vec4(position,1.);
        #ifdef USE_INSTANCING
          cargoVertex=instanceMatrix*cargoVertex;
        #endif
        cargoPoint=(modelMatrix*cargoVertex).xyz;
      `);
      shader.fragmentShader=ARENA_GOAL_SURFACE+'varying vec3 cargoPoint;uniform float cargoCueGain;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if (arenaCue>.001) {
          float sweep=exp(-18.*abs(fract(cargoPoint.z*.038-arenaCueTime*.73+cargoPoint.y*.07)-.5));
          totalEmissiveRadiance+=arenaCueTint*arenaCue*cargoCueGain*(.21+sweep*.65+arenaProjection(cargoPoint,1.)*.36);
        }
      `);
    };
    material.customProgramCacheKey=()=> 'evo-cargo-goal-lights';
    if (material.emissive.getHex()!==0) lighting.bind(material,{emissive:'line'},{emissiveIntensity:'lamps'});
  }

  hull() {
    const T=window.THREE;
    // Cross-sections flare toward the deck and narrow sharply at the stem and keel.
    const section=[[0,-21.8],[.46,-20.5],[.79,-17.8],[.93,-14.62],[.955,-13.54],
      [.968,-12.98],[.983,-10.47],[.987,-10.12],[1,null],[-1,null],[-.987,-10.12],
      [-.983,-10.47],[-.968,-12.98],[-.955,-13.54],[-.93,-14.62],[-.79,-17.8],[-.46,-20.5]];
    const positions=[],index=[];
    const bands=section.length;
    for (const [z,w,deck] of CARGO_HULL_STATIONS) {
      for (const [beam,y] of section) positions.push(w*beam,y ?? deck,z);
    }
    const geometry=new T.BufferGeometry();
    const lower=mat(0x111c2c,.62,.49), wet=mat(0x236389,.46,.57), upper=mat(0x192b44,.61,.48);
    const stripe=mat(0x369cf4,.52,.47), deck=mat(0x23354a,.91,.24);
    for (let type=0;type<5;type++) {
      const start=index.length;
      for (let band=0;band<bands;band++) {
        const material=band===8 ? 4 : band===6 || band===10 ? 3 : band===4 || band===12 ? 1 : band>=5 && band<=11 ? 2 : 0;
        if (material!==type) continue;
        for (let i=0;i<CARGO_HULL_STATIONS.length-1;i++) {
          const a=i*bands+band,b=i*bands+(band+1)%bands;
          index.push(a,b,a+bands,b,b+bands,a+bands);
        }
      }
      if (type===2) for (let i=1;i<bands-1;i++) {
        const forward=(CARGO_HULL_STATIONS.length-1)*bands;
        index.push(0,i+1,i,forward,forward+i,forward+i+1);
      }
      geometry.addGroup(start,index.length-start,type);
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.mesh(this.exterior,'Lofted bow, sheer deck and hull',geometry,[lower,wet,upper,stripe,deck]);
    const seams=new ArenaPropBatch(this.exterior);
    for (const side of [-1,1]) {
      for (let i=2;i<CARGO_HULL_STATIONS.length-2;i++) {
        const [z,w,y]=CARGO_HULL_STATIONS[i], [nextZ,nextW,nextY]=CARGO_HULL_STATIONS[i+1];
        seams.bar(this.steel,[side*w,y+.08,z],[side*nextW,nextY+.08,nextZ],.13);
        seams.bar(this.white,[side*(w-.38),y+1.05,z],[side*(nextW-.38),nextY+1.05,nextZ],.047);
        seams.bar(this.steel,[side*(w-.38),y+.54,z],[side*(nextW-.38),nextY+.54,nextZ],.037);
        const count=Math.ceil((nextZ-z)/2.4);
        for (let j=0;j<count;j++) {
          const t=j/count, x=side*(w+(nextW-w)*t-.38), h=y+(nextY-y)*t, p=z+(nextZ-z)*t;
          seams.bar(this.steel,[x,h+.04,p],[x,h+1.07,p],.058);
        }
      }
      for (const z of [-47,-33,-19,-5,9,23]) {
        seams.box(this.black,side*21.92,-11.49,z,.18,.71,1.67);
        seams.box(this.steel,side*22.03,-11.09,z,.18,.11,1.76);
        seams.box(this.white,side*21.1,-5.94,z,.09,.045,1.89);
      }
    }
    seams.finish();
    this.brand(this.exterior,16.72,-7.30,46.45,1.19,8.2,'EVO CARRIER','CONTAINER SERVICE');
    this.brand(this.exterior,-16.72,-7.30,46.45,-1.19,8.2,'EVO CARRIER','CONTAINER SERVICE');
  }

  corrugation() {
    const T=window.THREE, positions=[],indices=[];
    for (let i=0;i<19;i++) {
      for (const [fraction,depth] of [[0,0],[.21,.095],[.57,.095],[.78,0]]) {
        const z=(i+fraction)/19-.5;
        positions.push(depth,-.5,z,depth,.5,z);
      }
    }
    positions.push(0,-.5,.5,0,.5,.5);
    for (let i=0;i<positions.length/3-2;i+=2) indices.push(i,i+1,i+2,i+1,i+3,i+2);
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    mesh.setIndex(indices);
    mesh.computeVertexNormals();
    return mesh;
  }

  container(batch,skin,x,y,z,detail=true) {
    const width=3.48, height=2.76, length=11.29;
    batch.box(skin,x,y,z,width,height,length);
    if (!detail) return;
    for (const side of [-1,1]) {
      const edge=x+side*width*.5;
      batch.put(this.ribs,skin,edge+side*.008,y,z,.81,height-.27,length-.29,0,side<0 ? Math.PI : 0);
      for (const level of [-1,1]) batch.box(this.steel,edge,y+level*1.34,z,.14,.14,length);
      for (const end of [-1,1]) for (const level of [-1,1]) {
        batch.box(this.steel,edge-side*.08,y+level*1.32,z+end*5.57,.28,.24,.29);
        batch.box(this.black,edge+side*.071,y+level*1.32,z+end*5.57,.023,.094,.119);
      }
    }
    for (const end of [-1,1]) {
      const face=z+end*(length*.5+.014);
      batch.box(this.navy,x,y,face,3.20,2.39,.048);
      batch.box(this.black,x,y,face+end*.021,.031,2.40,.016);
      for (const side of [-1,1]) {
        batch.box(skin,x+side*.81,y,face+end*.034,1.56,2.30,.049);
        for (const gap of [.27,1.21]) {
          const bar=x+side*gap;
          batch.box(this.steel,bar,y,face+end*.093,.042,2.34,.076);
          batch.box(this.white,bar+side*.083,y-.41,face+end*.11,.18,.044,.032);
        }
        for (const h of [-.93,.93]) batch.box(this.steel,x+side*1.55,y+h,face+end*.076,.20,.132,.062);
      }
    }
  }

  containers() {
    const locked=new ArenaPropBatch(this.foundation), cargo=new ArenaPropBatch(this.exterior);
    const colors=[this.black,this.navy,this.steel,this.white,this.blue];
    for (let row=-3;row<=3;row++) for (let bay=0;bay<4;bay++) for (let tier=0;tier<2;tier++) {
      this.container(locked,colors[(row+bay+tier+9)%colors.length],row*3.72,-4.52+tier*2.94,(bay-1.5)*11.57,
        Math.abs(row)===3 || bay===0 || bay===3);
    }
    locked.box(this.black,0,-.192,0,27.18,.30,46.98);
    for (const side of [-1,1]) {
      locked.box(this.steel,side*13.47,-.125,0,.75,.21,46.98);
      locked.box(this.trim,side*13.76,-.084,0,.063,.036,46.7);
      for (const end of [-1,1]) {
        locked.box(this.steel,0,-.155,end*23.49,27.01,.25,.61);
        for (let z=0;z<4;z++) locked.box(this.white,side*(3.94+z*.37),-.014,end*23.49,.165,.026,.29);
      }
      for (let bay=0;bay<5;bay++) {
        const z=(bay-2)*11.55+(side>0 ? 1.15 : -1.65);
        this.container(cargo,colors[(bay+2+side)%5],side*15.82,-4.59,z);
        if (bay!==2) this.container(cargo,colors[(bay+side+5)%5],side*15.82,-1.70,z);
        if (bay===0 || bay===4) this.container(cargo,bay===0 ? this.navy : this.blue,side*15.82,1.18,z);
        if (bay!==0 && bay!==4) this.container(cargo,colors[(bay+side+6)%5],side*19.58,-4.60,z);
      }
      for (const end of [-1,1]) {
        this.container(cargo,end>0 ? this.blue : this.white,side*8.27,-4.55,end*31.25);
        this.container(cargo,end>0 ? this.navy : this.blue,side*8.27,-1.63,end*31.25);
        if (end>0) this.container(cargo,this.white,side*8.27,1.25,end*31.25);
      }
    }
    locked.finish();
    cargo.finish();
  }

  brand(parent,x,y,z,yaw,width,title,subtitle) {
    const T=window.THREE, surface=document.createElement('canvas');
    surface.width=512;
    surface.height=112;
    const ctx=surface.getContext('2d');
    ctx.fillStyle='#10223a'; ctx.fillRect(0,0,512,112);
    ctx.fillStyle='#00a8ff'; ctx.fillRect(19,16,9,81);
    ctx.fillStyle='#ffffff'; ctx.font='bold 54px sans-serif'; ctx.fillText(title,43,60);
    ctx.fillStyle='#a4c6e0'; ctx.font='bold 18px sans-serif'; ctx.fillText(subtitle,45,87);
    const texture=new T.CanvasTexture(surface);
    texture.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshStandardMaterial({map:texture,roughness:.89});
    const panel=this.mesh(parent,title,new T.PlaneGeometry(width,width*112/512),material);
    panel.position.set(x,y,z);
    panel.rotation.y=yaw;
  }

  deck() {
    const T=window.THREE, batch=new ArenaPropBatch(this.exterior);
    const tread=mat(0x243748,.92,.31), rubber=mat(0x101923,.94,.10);
    const stair=new T.BoxGeometry(), drum=new T.CylinderGeometry(1,1,1,16);
    const stack=new T.CylinderGeometry(1,1,1,12);
    // A stepped stern accommodates the engine casing, navigation bridge and radar deck.
    for (const [y,w,d] of [[-3.6,20.2,14.1],[.34,18.1,12.5],[3.45,15.65,10.75],[6.15,13.80,8.7]]) {
      const forward=-48+d/2;
      batch.box(this.white,0,y,-48,w,3.10,d);
      batch.box(this.navy,0,y+1.53,-48,w+.36,.25,d+.44);
      batch.box(this.steel,0,y-.76,forward+.026,w-.61,.12,.15);
      for (let i=-4;i<=4;i++) {
        batch.box(this.glass,i*w*.098,y+.20,forward+.06,w*.076,.72,.10);
        batch.box(this.blue,i*w*.098,y-.22,forward+.12,w*.078,.035,.059);
      }
      for (const side of [-1,1]) {
        for (const z of [-50.5,-47.0,-43.9]) batch.box(this.glass,side*(w*.5+.021),y+.06,z,.070,.65,1.54);
        batch.box(this.steel,side*(w*.5-.28),y-1.10,forward+.26,.54,.30,.96);
      }
    }
    batch.box(this.white,0,8.57,-47.35,19.1,2.25,8.2);
    batch.box(this.glass,0,8.84,-43.224,17.91,.85,.12);
    batch.box(this.blue,0,8.30,-43.13,18.44,.19,.13);
    for (let x=-8.24;x<8.5;x+=1.38) batch.box(this.navy,x,8.84,-43.148,.083,.93,.14);
    batch.box(this.navy,0,9.83,-47.37,19.0,.23,8.40);
    batch.box(this.steel,0,11.27,-48.02,6.08,.33,4.08);
    batch.bar(this.white,[0,9.75,-48],[0,16.91,-48],.12);
    batch.bar(this.white,[-2.63,12.75,-48],[2.63,12.75,-48],.074);
    for (const side of [-1,1]) {
      batch.bar(this.steel,[side*2.12,9.86,-49.1],[0,14.68,-48],.065);
      batch.put(drum,this.white,side*2.05,13.10,-48,.39,.53,.39);
      batch.put(stack,this.navy,side*6.14,9.75,-52,1.12,3.81,1.02);
      batch.put(stack,this.blue,side*6.14,11.15,-52,1.17,.47,1.05);
      batch.put(stack,this.black,side*6.14,11.76,-52,1.03,.33,.91);
    }
    const radar=new T.Group();
    radar.position.set(0,15.72,-48);
    this.exterior.add(radar);
    this.radar=radar;
    const scanner=new ArenaPropBatch(radar);
    scanner.box(this.white,0,0,0,3.02,.133,.37);
    scanner.box(this.blue,0,0,.21,2.94,.065,.05);
    scanner.finish();
    this.brand(this.exterior,0,7.45,-43.15,0,6.18,'EVO CARRIER','NAVIGATION BRIDGE');

    for (const side of [-1,1]) {
      for (let i=0;i<12;i++) {
        const y=-5.84+i*.305, z=-38.4-i*.425;
        batch.put(stair,tread,side*12.65,y,z,1.35,.16,.43);
      }
      batch.bar(this.white,[side*13.26,-4.9,-38.16],[side*13.26,-1.33,-43.32],.047);
      for (let z=-34;z<=32;z+=2.6) {
        batch.box(tread,side*20.76,-6.004,z,2.29,.061,2.53);
        for (let i=0;i<4;i++) batch.box(this.steel,side*(20.17+i*.40),-5.962,z,.105,.035,.91,side*.39);
      }
      for (const z of [-44,-34,32,40,47,52]) {
        const x=side*(z>45 ? 7.8 : z>36 ? 14.6 : 19.4);
        const y=z>43 ? -4.89 : -5.79;
        batch.put(drum,this.steel,x,y,z,.51,.29,.51);
        batch.put(drum,rubber,x,y+.23,z,.29,.45,.29);
        batch.box(this.white,x,y+.49,z,.42,.08,.12);
      }
      this.crane(batch,side,side>0 ? 25 : -25);
    }
    batch.box(tread,0,-4.51,49.14,12.51,.51,10.2);
    batch.box(this.black,0,-4.12,50.25,7.05,.32,5.51);
    batch.box(this.steel,0,-3.90,51.48,4.82,.22,3.41);
    const loop=new T.TorusGeometry(.17,.044,5,9);
    for (const side of [-1,1]) {
      batch.put(drum,this.steel,side*2.02,-3.41,51.78,.54,1.34,.54,0,0,Math.PI/2);
      for (let i=0;i<12;i++) {
        batch.put(loop,this.black,side*(1.88-i*.078),-4.11+i*.037,52.6+i*.75,1.08,.65,1.38,Math.PI/2,0,i%2 ? .21 : 0);
      }
    }
    batch.bar(this.steel,[0,-4.12,58.15],[0,5.30,58.15],.14);
    batch.bar(this.white,[-2.27,3.56,58.15],[2.27,3.56,58.15],.069);
    batch.put(drum,this.lamps,0,5.15,58.15,.18,.35,.18);
    for (const [x,y,z] of this.arena.lighting.preset.spots) this.tower(batch,x,y,z);
    batch.finish();
  }

  crane(batch,side,z) {
    const T=window.THREE, x=side*19.0,y=-5.96;
    const pivot=[x,y+12.7,z], tip=[x+side*12.1,y+22.1,z+8.9];
    const drum=new T.CylinderGeometry(1,1,1,12);
    batch.put(drum,this.black,x,y+.26,z,2.10,.58,2.10);
    batch.put(drum,this.navy,x,y+2.70,z,1.39,4.8,1.39);
    for (const dx of [-1,1]) for (const dz of [-1,1]) {
      const foot=[x+dx*1.13,y+.67,z+dz*1.13], head=[x+dx*.76,pivot[1],z+dz*.76];
      batch.bar(this.steel,foot,head,.135);
      for (let i=0;i<5;i++) {
        const level=y+3.0+i*2.02;
        batch.bar(this.steel,[x+dx*.96,level,z+dz*.99],[x-dx*.95,level+1.89,z+dz*.89],.065);
      }
    }
    batch.box(this.navy,x,pivot[1]-.30,z,3.92,1.73,3.18);
    batch.box(this.glass,x,pivot[1]-.05,z+1.65,2.34,.91,.12);
    batch.box(this.trim,x,pivot[1]+.47,z+1.687,2.60,.045,.045);
    for (const rail of [-.58,.58]) {
      const a=[pivot[0],pivot[1]+rail,pivot[2]], b=[tip[0],tip[1]+rail*.65,tip[2]];
      batch.bar(this.steel,a,b,.124);
      for (let i=0;i<7;i++) {
        const f=i/7,g=(i+1)/7;
        const p=a.map((v,j)=>v+(b[j]-v)*f), q=a.map((v,j)=>v+(b[j]-v)*g);
        q[1]-=rail*1.55;
        batch.bar(this.white,p,q,.052);
      }
    }
    batch.bar(this.black,[x,pivot[1]+3.32,z-1.25],tip,.041);
    batch.bar(this.steel,[x,pivot[1],z],[x,pivot[1]+3.32,z-1.25],.10);
    batch.bar(this.black,tip,[tip[0],12.6,tip[2]],.029);
    batch.box(this.blue,tip[0],12.32,tip[2],.31,.57,.34);
  }

  tower(batch,x,y,z) {
    const base=-5.95;
    for (const u of [-.47,.47]) for (const v of [-.47,.47]) {
      batch.bar(this.steel,[x+u,base,z+v],[x+u*.52,y,z+v*.52],.068);
      for (let level=base+.5;level<y-1.6;level+=2.05) {
        batch.bar(this.steel,[x+u,level,z+v],[x-u*.64,level+1.92,z+v*.71],.039);
      }
    }
    batch.box(this.navy,x,y-.33,z,2.01,.57,.96);
    for (const dx of [-.62,0,.62]) {
      batch.box(this.black,x+dx,y,z,.54,.38,.68);
      batch.box(this.lamps,x+dx,y-.016,z+Math.sign(-z)*.36,.44,.26,.04);
      batch.box(this.trim,x+dx,y-.22,z,.35,.045,.67);
    }
  }

  ocean() {
    const T=window.THREE;
    const grid=new T.PlaneGeometry(2,2,136,142);
    const vertices=grid.getAttribute('position');
    // A dense center follows the vessel. Long perimeter cells reach the haze line in one draw call.
    for (let i=0;i<vertices.count;i++) {
      const x=vertices.getX(i),z=-vertices.getY(i);
      vertices.setXYZ(i,x*78+142*x**5,0,z*106+114*z**5);
    }
    const uniforms={clock:this.clock,waterline:{value:OCEAN_WATERLINE},
      sun:{value:new T.Vector3(...this.arena.lighting.preset.disk).normalize()},
      sky:{value:new T.Color(this.arena.style.horizon)}, ...this.arena.lighting.uniforms};
    const sea=new T.ShaderMaterial({uniforms,vertexShader:CARGO_WATER_VERTEX,fragmentShader:CARGO_WATER_FRAGMENT});
    this.water=this.mesh(this.root,'Gerstner ocean and integrated ship wake',grid,sea);
    this.arena.lighting.bind(uniforms.sky,{value:'fog'});
  }

  spray() {
    const T=window.THREE, settings=new Float32Array(162*3);
    for (let i=0;i<162;i++) {
      settings[i*3]=i%2===0 ? -1 : 1;
      settings[i*3+1]=seeded(i*7.3+4);
      settings[i*3+2]=i<84 ? 0 : i<128 ? 1 : 2;
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(settings,3));
    const shader=new T.ShaderMaterial({uniforms:{clock:this.clock,waterline:{value:OCEAN_WATERLINE}},
      vertexShader:`uniform float clock,waterline;varying float opacity;varying float vapor;
        void main(){float side=position.x,seed=position.y,mode=position.z;
          float t=fract(seed+clock*(mode==2. ? .13 : .37+seed*.12));
          float fate=sin(seed*556.7),salt=fract(seed*43.18);
          vec3 p;
          if(mode==0.) p=vec3(side*(4.+salt*7.+t*(6.+seed*4.)),waterline+t*(4.1-2.6*t),59.5-salt*6.-t*9.);
          else if(mode==1.) p=vec3(side*(21.7+t*(5.+seed*3.)),waterline+t*(2.6-t*2.),fate*40.-t*6.);
          else p=vec3(side*(15.4+salt*3.+t*3.),-.34+t*(1.13+seed*1.41),fate*26.-t*5.);
          vec4 view=modelViewMatrix*vec4(p,1.);
          vapor=step(1.5,mode);
          opacity=smoothstep(0.,.16,t)*(1.-smoothstep(.48,1.,t))*mix(.62,.20,vapor);
          gl_PointSize=clamp(mix(112.,440.,vapor)*(1.+t*1.4)/max(1.,-view.z),1.,34.);
          gl_Position=projectionMatrix*view;}`,
      fragmentShader:`varying float opacity,vapor;void main(){float d=length(gl_PointCoord-.5)*2.;
        float mask=exp(-d*d*mix(4.5,3.3,vapor))*(1.-smoothstep(.69,1.,d));
        gl_FragColor=vec4(.74,.90,.97,mask*opacity);
        #include <encodings_fragment>
      }`, transparent:true,depthWrite:false,toneMapped:false});
    const mist=new T.Points(geometry,shader);
    mist.name='Bow spray and drifting sea mist';
    mist.frustumCulled=false;
    this.root.add(mist);
  }

  step() {
    if (this.reduced) return;
    const t=this.clock.value;
    this.exterior.rotation.set(.0054*Math.sin(t*.71+.2),0,.0112*Math.sin(t*.83)+.0041*Math.sin(t*1.53+1.8));
    this.exterior.position.y=.16*Math.sin(t*.91+.36);
    this.radar.rotation.y=t*1.08;
  }
}
