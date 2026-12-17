const VENUE_WAYFINDING = {
  neon: ['Sky Court', 'Roof access', 0x59b6ff, 'tower'],
  ocean: ['Evo Carrier', 'Crew deck', 0x9de8ff, 'wake'],
  favela: ['Inferno Forge', 'Furnace service', 0xf6a66d, 'forge'],
  ice: ['Glacier Dome', 'Observation deck', 0xbcecff, 'summit'],
  pro: ['Evo Stratum', 'Match operations', 0x91ceff, 'stratum'],
  moss: ['Jungle Canopy', 'Canopy access', 0xb3e2a0, 'leaf']
};

class ArenaVenueProps {
  constructor(arena) {
    const T=window.THREE;
    this.arena=arena;
    this.root=new T.Group();
    this.root.name=`${arena.style.arena} pitchside detail`;
    arena.group.add(this.root);
    this.batch=new ArenaPropBatch(this.root);
    this.motion=[];
    const [,,color]=VENUE_WAYFINDING[arena.theme];
    this.dark=mat(0x111923,.85,.27);
    this.frame=mat(arena.style.wall,.61,.44);
    this.metal=mat(arena.style.stone,.67,.42);
    this.porcelain=mat(0xdbe8ee,.68,.29);
    this.trim=glow(color,.32);
    arena.lighting.bind(this.trim,{color:'line',emissive:'line'},{emissiveIntensity:'lamps'});
    this.cylinder=new T.CylinderGeometry(1,1,1,12);
    this.hoop=new T.TorusGeometry(1,.15,7,30);
    this.stencilBoards();
    this.drainage();
    const build={neon:'rooftopPlant',ocean:'deckWorkstations',favela:'furnaceWalk',ice:'glacierInstruments',pro:'broadcastPits',moss:'canopyBridges'}[arena.theme];
    this[build]();
    this.batch.finish();
    this.step();
  }

  step() {
    const clock=this.arena.environment.reduced ? 0 : this.arena.environment.time.value;
    for (const animate of this.motion) animate(clock);
  }

  mount(name,x,y,z,yaw=0) {
    const model=new window.THREE.Group();
    model.name=name;
    model.position.set(x,y,z);
    model.rotation.y=yaw;
    this.root.add(model);
    return model;
  }

  stencilBoards() {
    const T=window.THREE,canvas=document.createElement('canvas');
    const [venue,access,tint,mark]=VENUE_WAYFINDING[this.arena.theme];
    canvas.width=640; canvas.height=160;
    const ink=canvas.getContext('2d');
    ink.fillStyle='#101823'; ink.fillRect(0,0,640,160);
    ink.fillStyle='#26354b'; ink.fillRect(0,0,640,6);
    ink.fillRect(0,154,640,6);
    ink.fillStyle=`#${tint.toString(16)}`;
    ink.fillRect(131,22,3,116);
    ink.font='700 25px Arial'; ink.fillText(access.toUpperCase(),157,53,448);
    ink.fillStyle='#ecf4ff';
    ink.font='900 49px Arial'; ink.fillText(venue.toUpperCase(),157,116,450);
    ink.strokeStyle=`#${tint.toString(16)}`; ink.lineWidth=6; ink.lineCap='round'; ink.lineJoin='round';
    ink.save(); ink.translate(34,41);
    const glyph={
      tower:[[[0,72],[0,27],[25,27],[25,0],[65,0],[65,72]],[[7,47],[16,47]],[[37,23],[54,23]],[[37,45],[54,45]]],
      wake:[[[0,43],[69,43],[52,66],[14,66],[0,43]],[[23,41],[23,12],[53,12],[53,41]],[[3,79],[15,77],[28,81],[42,77],[56,81],[68,78]]],
      forge:[[[2,8],[69,8],[55,32],[45,32],[45,68],[63,72],[63,79],[3,79],[3,72],[27,68],[27,32],[14,32],[2,8]]],
      summit:[[[0,70],[28,22],[40,41],[52,15],[74,70],[0,70]],[[18,38],[28,45],[35,36]],[[46,27],[52,34],[58,26]]],
      stratum:[[[2,38],[20,5],[54,5],[73,38],[54,73],[20,73],[2,38]],[[21,28],[46,28]],[[31,39],[57,39]],[[17,51],[43,51]]],
      leaf:[[[7,73],[10,45],[24,25],[70,9],[60,55],[43,70],[7,73]],[[1,80],[51,29]],[[23,57],[19,43]],[[36,44],[52,45]]]
    }[mark];
    for (const line of glyph) {
      ink.beginPath();
      line.forEach(([x,y],i)=>i ? ink.lineTo(x,y) : ink.moveTo(x,y));
      ink.stroke();
    }
    ink.restore();
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    const face=new T.MeshBasicMaterial({map,color:0xc4ced8,toneMapped:false});
    const panel=new T.PlaneGeometry(3.46,.86);
    const {halfLength:l,halfWidth:w}=this.arena;
    for (const end of [-1,1]) for (const side of [-1,1]) {
      const x=side*(w*.59),y=1.59,z=end*(l+.51),yaw=end===1 ? Math.PI : 0;
      this.batch.box(this.dark,x,y,z,3.56,.96,.115,yaw);
      this.batch.put(panel,face,x,y,z-end*.059,1,1,1,0,yaw,0);
      for (const dx of [-1.46,1.46]) {
        this.batch.box(this.metal,x+dx,.99,z,.108,1.12,.13);
        this.batch.box(this.dark,x+dx,.06,z,.22,.12,.24);
      }
    }
  }

  drainage() {
    const b=this.batch,{halfWidth:w,halfLength:l,theme}=this.arena;
    const grate=theme==='moss' ? mat(0x3b4831,.94) : mat(0x5b6878,.79,.34);
    for (const side of [-1,1]) for (let bay=-4;bay<=4;bay++) {
      const x=side*(w+.41),z=bay*(l-1.45)/4.5;
      b.box(this.dark,x,.018,z,.45,.048,1.15);
      b.box(grate,x-side*.172,.045,z,.043,.023,1.09);
      b.box(grate,x+side*.172,.045,z,.043,.023,1.09);
      for (let i=0;i<10;i++) b.box(grate,x,.046,z+(i-4.5)*.105,.344,.021,.034);
      for (const end of [-1,1]) b.put(this.cylinder,this.metal,x,.062,z+end*.52,.027,.018,.027);
    }
  }

  rooftopPlant() {
    const {halfWidth:w,halfLength:l}=this.arena,b=this.batch;
    for (const end of [-1,1]) for (const side of [-1,1]) {
      const x=side*(w-2.8),z=end*(l+2);
      b.box(this.dark,x,.057,z,2.64,.13,1.63);
      b.box(this.metal,x,.50,z,2.38,.93,1.28);
      b.box(this.frame,x,.52,z-end*.64,2.19,.78,.081);
      for (let i=0;i<9;i++) b.box(this.dark,x+(i-4)*.214,.50,z-end*.694,.088,.57,.044);
      b.box(this.trim,x,.818,z-end*.694,2.01,.021,.035);
      b.box(this.metal,x,1.004,z,2.49,.12,1.39);
      b.bar(this.frame,[x+side*.86,.45,z+end*.51],[x+side*1.52,.45,z+end*1.18],.135);
      b.bar(this.metal,[x+side*1.52,.45,z+end*1.18],[x+side*1.52,2.23,z+end*1.18],.133);
      b.box(this.frame,x+side*1.52,2.27,z+end*1.18,.38,.093,.43);
      b.box(this.dark,x-side*1.24,1.22,z,.36,2.49,.42);
      b.box(this.trim,x-side*1.28,2.31,z-end*.21,.23,.035,.025);
      for (const offset of [-.56,.57]) {
        const fan=this.mount('Rooftop condenser fan',x+offset,1.077,z);
        const spins=new ArenaPropBatch(fan);
        spins.put(this.hoop,this.dark,0,0,0,.39,.39,.39,Math.PI/2);
        spins.put(this.cylinder,this.metal,0,.032,0,.094,.056,.094);
        for (let i=0;i<5;i++) {
          const a=i*Math.PI*.4;
          spins.box(this.frame,Math.cos(a)*.18,.025,Math.sin(a)*.18,.31,.031,.08,-a+.32);
        }
        spins.finish();
        this.motion.push(t=>{fan.rotation.y=t*2.6+offset;});
      }
    }
  }

  deckWorkstations() {
    const T=window.THREE,{halfWidth:w,halfLength:l}=this.arena,b=this.batch;
    const rope=mat(0xaeb7b2,.96), hazard=mat(0xee8759,.69,.08);
    for (const end of [-1,1]) for (const side of [-1,1]) {
      const x=side*(w-2.8), z=end*(l+1.15);
      b.box(this.frame,x,-.09,z,3.18,.27,1.72);
      // The narrow work platform is braced to the fixed container foundation.
      for (const j of [-1,1]) {
        b.bar(this.metal,[x+j*1.15,-.14,z],[x+j*1.15,-.87,z-end*.87],.078);
        b.box(this.porcelain,x+j*1.32,.43,z+end*.60,.083,.88,.082);
      }
      b.bar(this.porcelain,[x-1.32,.87,z+end*.60],[x+1.32,.87,z+end*.60],.039);
      b.bar(this.porcelain,[x-1.32,.51,z+end*.60],[x+1.32,.51,z+end*.60],.027);
      b.box(this.dark,x,.13,z,1.62,.22,.66);
      b.put(this.cylinder,this.metal,x,.51,z,.285,1.31,.285,0,0,Math.PI/2);
      b.put(this.cylinder,this.frame,x,.52,z,.224,1.05,.224,0,0,Math.PI/2);
      for (const j of [-1,1]) {
        b.put(this.cylinder,this.porcelain,x+j*.58,.51,z,.34,.084,.34,0,0,Math.PI/2);
        b.put(this.cylinder,this.dark,x+j*.64,.51,z,.15,.057,.15,0,0,Math.PI/2);
      }
      for (let turn=-5;turn<=5;turn++) b.put(this.hoop,rope,x+turn*.081,.52,z,.226,.226,.226,0,Math.PI/2);
      b.box(this.frame,x+side*1.10,.87,z,.16,1.49,.24);
      b.put(this.hoop,hazard,x+side*1.1,1.18,z-end*.144,.354,.354,.36);
      for (const j of [-1,1]) {
        b.box(this.porcelain,x+side*1.10+j*.25,1.18,z-end*.151,.107,.122,.139,-j*.18);
      }
      const flag=this.mount('Deck signal pennant',x-side*1.29,1.06,z+end*.47);
      b.bar(this.metal,[x-side*1.29,.063,z+end*.47],[x-side*1.29,1.56,z+end*.47],.038);
      const shape=new T.Shape();
      shape.moveTo(0,.48); shape.lineTo(.64,.38); shape.lineTo(.54,.205); shape.lineTo(0,.13); shape.closePath();
      addMesh(flag,new T.ShapeGeometry(shape),new T.MeshBasicMaterial({color:0x4299e1,side:T.DoubleSide}),undefined,undefined,false);
      this.motion.push(t=>{flag.rotation.y=side*(.56+Math.sin(t*2.46+x)*.38); flag.rotation.z=.083*Math.sin(t*3.18);});
    }
  }

  furnaceWalk() {
    const {halfWidth:w,halfLength:l}=this.arena,b=this.batch;
    const brick=mat(0x513329,.89,.18),warm=glow(0xf26a2f,.44),steel=mat(0x544a4b,.76,.51);
    for (const end of [-1,1]) for (const side of [-1,1]) {
      const x=side*(w-.94),z=end*(l+2.28);
      b.box(brick,x,.78,z,2.18,1.66,1.74);
      b.box(this.dark,x,1.52,z,2.37,.193,1.92);
      b.box(this.dark,x,.81,z-end*.89,1.72,1.06,.077);
      b.box(warm,x,.84,z-end*.927,1.53,.81,.045);
      for (let i=0;i<6;i++) b.box(steel,x+(i-2.5)*.259,.83,z-end*.974,.078,.88,.075);
      b.box(this.metal,x,1.33,z-end*.977,1.83,.112,.112);
      b.box(this.metal,x,.37,z-end*.977,1.83,.092,.108);
      for (const branch of [-1,1]) {
        const pipe=x+branch*.72;
        b.bar(steel,[pipe,1.56,z],[pipe,3.11,z],.155);
        b.bar(steel,[pipe,3.08,z],[pipe,3.08,z+end*.98],.151);
        for (const y of [1.87,2.65,3.03]) b.put(this.cylinder,this.metal,pipe,y,z,.192,.108,.192);
      }
      const valve=this.mount('Forge damper wheel',x,.85,z-end*1.095);
      const wheel=new ArenaPropBatch(valve);
      wheel.put(this.hoop,this.metal,0,0,0,.41,.41,.41);
      for (let i=0;i<3;i++) {
        const a=i*2.094;
        wheel.bar(steel,[0,0,0],[Math.cos(a)*.41,Math.sin(a)*.41,0],.036);
      }
      wheel.put(this.cylinder,this.dark,0,0,0,.095,.18,.095,Math.PI/2);
      wheel.finish();
      this.motion.push(t=>{valve.rotation.z=Math.sin(t*.35+side)*.44;});
    }
  }

  glacierInstruments() {
    const T=window.THREE,{halfWidth:w,halfLength:l}=this.arena,b=this.batch;
    const insulated=mat(0x434e65,.79,.29),ice=mat(0xa0c3d8,.44,.35);
    const shard=new T.IcosahedronGeometry(1,0);
    for (const end of [-1,1]) for (const side of [-1,1]) {
      const x=side*(w-1.36),z=end*(l+2.16);
      b.box(insulated,x,.77,z,1.49,1.51,1.71);
      b.box(this.porcelain,x,1.52,z,1.61,.145,1.86);
      b.box(this.dark,x,1.08,z-end*.874,1.08,.44,.063);
      b.box(this.trim,x,1.12,z-end*.916,.90,.106,.035);
      for (let i=0;i<6;i++) b.box(this.metal,x+(i-2.5)*.186,.59,z-end*.906,.072,.28,.042);
      b.bar(this.metal,[x,.12,z],[x,3.09,z],.071);
      b.box(this.porcelain,x,2.77,z,.38,.25,.34);
      const station=this.mount('Glacier weather anemometer',x,3.11,z);
      const sensor=new ArenaPropBatch(station);
      for (let i=0;i<3;i++) {
        const a=i*2.094,r=.36;
        sensor.bar(this.porcelain,[0,0,0],[Math.cos(a)*r,0,Math.sin(a)*r],.035);
        sensor.put(this.cylinder,insulated,Math.cos(a)*r,0,Math.sin(a)*r,.097,.109,.107,0,a,.66);
      }
      sensor.finish();
      this.motion.push(t=>{station.rotation.y=t*1.72+end*.94;});
      for (let n=0;n<9;n++) {
        const h=.10+seeded(n+side*48)*.63;
        b.put(shard,n%3===0 ? this.porcelain : ice,x+side*(.48+seeded(n+12)*1.45),h*.33,
          z-end*(.41+seeded(n+44)*1.37),.24,h,.31,0,n*.89,side*.17);
      }
    }
  }

  broadcastPits() {
    const T=window.THREE,{halfWidth:w,halfLength:l}=this.arena,b=this.batch;
    const screenMat=new T.MeshBasicMaterial({map:this.arena.scoreTexture,color:0xaabdd6,toneMapped:false});
    const screen=new T.PlaneGeometry(1.60,.60);
    for (const end of [-1,1]) for (const side of [-1,1]) {
      const x=side*(w-1.94),z=end*(l+1.93),yaw=end===1 ? Math.PI : 0;
      b.box(this.frame,x,.115,z,2.11,.23,1.73);
      b.box(this.porcelain,x,1.14,z,1.97,1.74,.79);
      b.box(this.dark,x,1.52,z-end*.425,1.76,.70,.105);
      b.put(screen,screenMat,x,1.52,z-end*.482,1,1,1,0,yaw,0);
      b.box(this.frame,x,.95,z-end*.35,1.90,.13,.87);
      b.box(this.trim,x,.98,z-end*.80,1.81,.036,.042);
      for (const s of [-1,1]) b.box(this.metal,x+s*.98,1.20,z,.08,1.62,.82);
      const camera=this.mount('Pitchside broadcast camera',x,2.38,z);
      const kit=new ArenaPropBatch(camera);
      b.put(this.cylinder,this.dark,x,2.08,z,.15,.40,.15);
      kit.box(this.frame,0,0,0,.46,.34,.59);
      kit.box(this.porcelain,0,.13,0,.47,.083,.57);
      kit.put(this.cylinder,this.dark,0,-.015,.387,.134,.31,.134,Math.PI/2);
      kit.put(this.cylinder,this.metal,0,-.015,.557,.108,.035,.108,Math.PI/2);
      kit.box(this.trim,.151,.108,.303,.078,.040,.019);
      kit.finish();
      this.motion.push(t=>{camera.rotation.y=yaw+.31*Math.sin(t*.58+side);});
    }
  }

  canopyBridges() {
    const T=window.THREE,{halfWidth:w}=this.arena,b=this.batch;
    const rope=mat(0x766046,.88),wood=mat(0x6d573b,.91,.05),plank=mat(0x514937,.92);
    const lamp=new T.OctahedronGeometry(.16);
    const link=(side,u,edge=0)=>{
      const x=side*(w+2.37+u*10.96), y=-.095-.61*Math.sin(u*Math.PI)+u*.59, z=side*(7+u*2.76);
      return [x,y,z+edge];
    };
    for (const side of [-1,1]) {
      for (let i=0;i<29;i++) {
        const t=i/28,[x,y,z]=link(side,t), slope=(.59-.61*Math.PI*Math.cos(t*Math.PI))/10.96;
        b.put(b.cube,i%5===0 ? wood : plank,x,y,z,.391,.118,1.87,0,-side*.215,slope*side);
      }
      for (const rail of [-1,1]) {
        for (let i=0;i<28;i++) {
          const a=link(side,i/28,rail*.87),d=link(side,(i+1)/28,rail*.87);
          b.bar(rope,a,d,.043);
          b.bar(rope,[a[0],a[1]+.9,a[2]],[d[0],d[1]+.9,d[2]],.035);
          if (i%2===0) b.bar(rope,[a[0],a[1]+.05,a[2]],[d[0],d[1]+.89,d[2]],.018);
        }
        for (let j=0;j<5;j++) {
          const [x,y,z]=link(side,j/4,rail*.88);
          b.box(wood,x,y+.43,z,.114,1.08,.114);
          b.put(lamp,this.trim,x,y+.91,z,.77,1.11,.77);
        }
      }
      const [x,y,z]=link(side,1);
      b.put(this.cylinder,wood,x+side*.42,y-1.75,z,.91,3.95,.90,0,0,side*.24);
      b.put(this.cylinder,this.frame,x+side*.30,y-.26,z,1.39,.25,1.38);
      b.bar(this.frame,[x,y-.05,z-.76],[x+side*.68,y-2.3,z-.48],.085);
      b.bar(this.frame,[x,y-.05,z+.76],[x+side*.68,y-2.3,z+.48],.085);
    }
  }
}
