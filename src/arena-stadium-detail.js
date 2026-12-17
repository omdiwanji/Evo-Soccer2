/* Exterior props use visual meshes only. The arena and ball own the collision boundaries. */
class ArenaPropBatch {
  constructor(root) {
    const T=window.THREE;
    this.root=root;
    this.cube=new T.BoxGeometry();
    this.tube=new T.CylinderGeometry(1,1,1,8);
    this.parts=new Map();
    this.dummy=new T.Object3D();
    this.up=new T.Vector3(0,1,0);
    this.a=new T.Vector3();
    this.b=new T.Vector3();
  }
  put(geometry,material,x,y,z,w,h,d,rx=0,ry=0,rz=0,order='XYZ') {
    this.dummy.position.set(x,y,z);
    this.dummy.scale.set(w,h,d);
    this.dummy.rotation.set(rx,ry,rz,order);
    this.record(geometry,material);
  }
  box(material,x,y,z,w,h,d,ry=0) { this.put(this.cube,material,x,y,z,w,h,d,0,ry); }
  bar(material,from,to,radius) {
    this.a.set(...from);
    this.b.set(...to).sub(this.a);
    this.dummy.position.copy(this.a).addScaledVector(this.b,.5);
    this.dummy.scale.set(radius,this.b.length(),radius);
    this.dummy.quaternion.setFromUnitVectors(this.up,this.b.normalize());
    this.record(this.tube,material);
  }
  record(geometry,material) {
    if (!this.parts.has(geometry)) this.parts.set(geometry,new Map());
    const byMaterial=this.parts.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material,[]);
    this.dummy.updateMatrix();
    byMaterial.get(material).push(this.dummy.matrix.clone());
  }
  finish({castShadow=false,receiveShadow=false}={}) {
    const T=window.THREE;
    for (const [geometry,byMaterial] of this.parts) {
      for (const [material,matrices] of byMaterial) {
        const mesh=new T.InstancedMesh(geometry,material,matrices.length);
        mesh.castShadow=castShadow;
        mesh.receiveShadow=receiveShadow;
        matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
        mesh.computeBoundingSphere();
        this.root.add(mesh);
      }
    }
    this.parts.clear();
  }
}

const STADIUM_SEATS={
  neon:[0x25334c,0x456e8d,0x7c84ae,0x588bae],
  favela:[0x62464a,0x995b48,0xa77e67,0x785646],
  ice:[0x568497,0xa7bbbb,0x7394b4,0xbfcad1],
  pro:[0x263754,0x6683ad,0x405e7e,0x9dafe2]
};

class ArenaStadiumDetails {
  constructor(arena) {
    const T=window.THREE;
    this.arena=arena;
    this.root=new T.Group();
    this.root.name='Stadium tiers, tunnels and perimeter fittings';
    arena.group.add(this.root);
    this.far=new ArenaPropBatch(this.root);
    this.lod=[];
    this.clock=arena.environment.time;
    this.shell=mat(arena.style.wall,.73,.21);
    this.metal=mat(arena.style.stone,.49,.37);
    this.recess=mat(0x111824,.83);
    this.indicator=new T.MeshBasicMaterial({
      color:new T.Color(arena.style.line).multiplyScalar(.44),toneMapped:false
    });
    this.cornerBolts=new T.CylinderGeometry(1,1,1,6);
  }
  sector(name,x,y,z,range) {
    const T=window.THREE, group=new T.Group();
    group.name=name;
    this.root.add(group);
    const distant=new T.Group();
    distant.name='Distant seating silhouettes';
    distant.visible=false;
    this.root.add(distant);
    const sector={group,distant,anchor:new T.Vector3(x,y,z),range};
    this.lod.push(sector);
    return sector;
  }
  step(camera) {
    if (!camera) return;
    for (const {group,distant,anchor,range} of this.lod) {
      const threshold=range+(group.visible ? 2.75 : 0);
      group.visible=camera.position.distanceToSquared(anchor)<threshold*threshold;
      distant.visible=!group.visible;
    }
  }

  cageBay(x,z,nx,nz,yaw,width) {
    const count=Math.max(1,Math.floor(width/3.35));
    for (let i=0;i<count;i++) {
      const u=(i-(count-1)*.5)*width/count;
      const ax=x+u*nz,az=z-u*nx;
      // The entire hardware profile sits behind the glass or flush with its existing kickboard.
      this.far.box(this.metal,ax+nx*.20,1.13,az+nz*.20,.48,.37,.21,yaw);
      this.far.box(this.recess,ax+nx*.087,1.185,az+nz*.087,.29,.145,.02,yaw);
      this.far.box(this.indicator,ax+nx*.073,1.201,az+nz*.073,.195,.026,.009,yaw);
      this.far.box(this.metal,ax+nx*.124,.56,az+nz*.124,.86,.27,.09,yaw);
      this.far.box(this.recess,ax+nx*.072,.56,az+nz*.072,.59,.13,.017,yaw);
      for (const sign of [-1,1]) {
        this.far.put(this.cornerBolts,this.metal,ax+nx*.061+sign*.34*nz,.56,az+nz*.061-sign*.34*nx,
          .04,.03,.04,Math.PI/2,yaw);
      }
    }
  }

  build() {
    this.corners();
    this.pitchInsets();
    if (!this.arena.openAir) {
      this.seating();
      this.tunnels();
    }
    this.far.finish();
  }

  corners() {
    const {halfWidth:w,halfLength:l,cornerRadius:r}=this.arena;
    for (const xSide of [-1,1]) for (const zSide of [-1,1]) {
      const x=xSide*(w-r+(r+.49)*Math.SQRT1_2);
      const z=zSide*(l-r+(r+.49)*Math.SQRT1_2);
      const yaw=Math.atan2(xSide,zSide);
      this.far.box(this.shell,x,2.63,z,.59,5.26,.44,yaw);
      this.far.box(this.metal,x,.33,z,.84,.66,.71,yaw);
      this.far.box(this.metal,x,5.28,z,.77,.16,.64,yaw);
      for (const y of [1.40,3.05,4.60]) {
        this.far.box(this.recess,x-xSide*.17,y,z-zSide*.17,.42,.57,.114,yaw);
        this.far.box(this.indicator,x-xSide*.218,y+.12,z-zSide*.218,.225,.047,.018,yaw);
      }
      this.far.bar(this.metal,[x+xSide*.16,.18,z+zSide*.16],[x+xSide*.76,2.96,z+zSide*.76],.091);
    }
  }

  pitchInsets() {
    const {halfWidth:w,halfLength:l,goalHalfWidth:g}=this.arena;
    const housing=mat(0x23313b,.86);
    for (const side of [-1,1]) {
      for (let z=-20;z<=20;z+=1.6) {
        this.far.box(housing,side*(w-.094),.013,z,.087,.016,1.27);
        this.far.box(this.indicator,side*(w-.094),.023,z,.022,.008,1.13);
      }
      for (let x=-10;x<=10;x+=1.25) {
        if (Math.abs(x)<g+.7) continue;
        this.far.box(housing,x,.013,side*(l-.09),1.07,.016,.086);
        this.far.box(this.indicator,x,.023,side*(l-.09),.94,.008,.022);
      }
    }
  }

  seating() {
    const T=window.THREE, {halfWidth:w,theme}=this.arena;
    const palette=STADIUM_SEATS[theme];
    const seatMaterials=palette.map(color=>mat(color,.83));
    const deck=mat(new T.Color(this.arena.style.stone).multiplyScalar(.67),.84);
    const seats=new T.BoxGeometry(1,1,1);
    seats.translate(0,.07,0);
    const body=new T.CapsuleGeometry(.141,.31,2,7);
    body.translate(0,.337,0);
    const head=new T.SphereGeometry(.108,8,6);
    head.translate(0,.65,0);
    const coarse=new T.BoxGeometry(.26,.57,.20);
    coarse.translate(0,.31,0);
    const crowdMaterial=mat(0xffffff,.93);
    crowdMaterial.onBeforeCompile=shader=>{
      shader.uniforms.standsClock=this.clock;
      shader.vertexShader='uniform float standsClock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 seat=instanceMatrix[3].xyz;
          float rhythm=sin(standsClock*(.83+fract(seat.z*.37)*.9)+seat.x*1.7+seat.z*.81);
          transformed.x+=rhythm*smoothstep(.13,.69,position.y)*.042;
          transformed.y+=abs(rhythm)*.029*smoothstep(.29,.68,position.y);
        #endif
      `);
    };
    crowdMaterial.customProgramCacheKey=()=> 'evo-seated-spectators';
    for (const side of [-1,1]) for (const center of [-16,0,16]) {
      const {group,distant}=this.sector('Seating and spectators',side*(w+4.2),4.1,center,23);
      const details=new ArenaPropBatch(group);
      const crowd=[];
      for (const upper of [0,1]) {
        const rows=upper ? 3 : 5;
        for (let row=0;row<rows;row++) {
          const y=(upper ? 3.88 : .48)+row*.48;
          const x=side*(w+(upper ? 4.2 : 2.04)+row*.48);
          if (upper) {
            this.far.box(deck,x,y-.19,center,.53,.38,14.7);
            for (const z of [center-6.8,center,center+6.8]) {
              this.far.bar(this.shell,[x+side*.13,y-.42,z],[side*(w+5.1),2.78,z],.062);
            }
          } else this.far.box(deck,x,y*.5,center,.53,y,14.7);
          this.far.box(seatMaterials[(row+upper)%palette.length],x-side*.237,y-.072,center,.029,.135,14.55);
          for (let column=0;column<24;column++) {
            if (column===7 || column===15) continue;
            const z=center+(column-11.5)*.61;
            const seed=column*31+row*109+center*17+side*111+upper*493;
            const seat=seatMaterials[(row+Math.floor(column/4)+upper)%palette.length];
            details.put(seats,seat,x,y+.07,z,.315,.106,.43);
            details.box(seat,x+side*.14,y+.225,z,.085,.266,.42);
            if (seeded(seed)>.22) crowd.push([x-side*.051,y+.14,z,seed]);
          }
        }
      }
      for (const aisle of [-3.05,2.1]) {
        this.far.bar(this.metal,[side*(w+1.78),.86,center+aisle],[side*(w+5.16),4.16,center+aisle],.035);
        for (let s=0;s<8;s++) details.box(this.indicator,side*(w+1.98+s*.43),.54+s*.39,center+aisle,.15,.018,.22);
      }
      const upperX=side*(w+4.82);
      const trussY=VENUE_STRUCTURE[theme].upper-.42;
      this.truss(this.far,upperX,trussY,center,14.4);
      this.far.box(this.recess,upperX,trussY+.25,center,2.02,.14,14.4);
      this.far.box(this.indicator,upperX-side*.95,trussY-.13,center,.05,.046,14.35);
      for (const z of [center-6.7,center+6.7]) this.far.bar(this.shell,[upperX,.04,z],[upperX,trussY+.2,z],.087);
      this.spectators(group,crowd,body,head,crowdMaterial,palette);
      const silhouettes=crowd.filter((_,i)=>i%3!==1).map(([x,y,z])=>[x,y,z,1,1,1]);
      arenaInstances(distant,coarse,this.shell,silhouettes);
      details.finish();
    }
  }

  spectators(group,people,body,head,material,palette) {
    const T=window.THREE, bodies=new T.InstancedMesh(body,material,people.length);
    const faces=new T.InstancedMesh(head,material,people.length);
    const figure=new T.Object3D(), tint=new T.Color();
    const skin=[0xa97960,0x88594f,0xcba17e,0x655153];
    for (const [i,[x,y,z,seed]] of people.entries()) {
      const variant=seeded(seed+20);
      figure.position.set(x,y,z);
      figure.scale.set(.74+variant*.28,.72+variant*.28,.76+seeded(seed+33)*.25);
      figure.rotation.y=x>0 ? -Math.PI/2 : Math.PI/2;
      figure.updateMatrix();
      bodies.setMatrixAt(i,figure.matrix);
      bodies.setColorAt(i,tint.setHex(palette[i%palette.length]).multiplyScalar(.53+variant*.43));
      faces.setMatrixAt(i,figure.matrix);
      faces.setColorAt(i,tint.setHex(skin[i%skin.length]).multiplyScalar(.55+variant*.36));
    }
    bodies.computeBoundingSphere();
    faces.computeBoundingSphere();
    group.add(bodies,faces);
  }

  truss(batch,x,y,z,length) {
    for (const level of [y,y-.62]) {
      batch.bar(this.metal,[x,level,z-length/2],[x,level,z+length/2],.045);
    }
    for (let i=0;i<8;i++) {
      const a=z-length/2+i*length/8,b=a+length/8;
      batch.bar(this.metal,[x,y,a],[x,y-.62,b],.029);
      batch.bar(this.metal,[x,y-.62,a],[x,y,b],.025);
    }
  }

  tunnels() {
    const T=window.THREE, {theme,halfLength:l,style}=this.arena;
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=128;
    const ctx=canvas.getContext('2d');
    const tunnelName={pro:'TEAM TUNNEL',ice:'COLD LOCK',favela:'FORGE ACCESS'}[theme];
    ctx.fillStyle='#121c2b';ctx.fillRect(0,0,512,128);
    ctx.fillStyle=`#${style.line.toString(16).padStart(6,'0')}`;
    ctx.fillRect(19,18,5,92);
    ctx.font='700 23px monospace';ctx.fillText(theme==='pro' ? 'EVO TRAINING STRATUM 03' : style.arena.toUpperCase(),43,46);
    ctx.fillStyle='#eef5fb';ctx.font='900 42px Arial';ctx.fillText(tunnelName,43,94);
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    const sign=new T.MeshBasicMaterial({map:texture,toneMapped:false});
    for (const end of [-1,1]) for (const side of [-1,1]) {
      const x=side*7.65,z=end*(l+3.02);
      this.far.box(this.recess,x,1.65,z+end*2.88,4.86,3.35,.25);
      for (const jamb of [-1,1]) {
        this.far.box(this.shell,x+jamb*2.52,1.66,z+end*1.23,.52,3.3,4);
        this.far.box(this.metal,x+jamb*2.37,1.72,z-end*.8,.21,3.47,.24);
        this.far.box(this.indicator,x+jamb*2.26,1.64,z-end*.93,.06,2.83,.057);
      }
      this.far.box(this.shell,x,3.45,z+end*1.2,5.45,.37,4.06);
      this.far.box(this.metal,x,3.32,z-end*.88,5.48,.27,.22);
      this.far.box(this.metal,x,.074,z+end*.88,4.83,.12,3.92);
      for (let step=0;step<4;step++) {
        this.far.box(this.indicator,x,3.21,z+end*(step*.89-.24),3.5,.034,.069);
      }
      addMesh(this.root,new T.PlaneGeometry(3.19,.795),sign,[x,3.88,z-end*.91],[0,end===1 ? Math.PI : 0,0],false);
    }
  }
}

function addGoalFittings(arena,group) {
  const T=window.THREE, batch=new ArenaPropBatch(group);
  const {goalHalfWidth:width,goalHeight:height,style}=arena;
  const brace=mat(style.stone,.44,.55), foot=mat(style.wall,.59,.32);
  const marker=new T.MeshBasicMaterial({color:new T.Color(style.line).multiplyScalar(.49),toneMapped:false});
  const bolt=new T.CylinderGeometry(1,1,1,6);
  for (const side of [-1,1]) {
    const x=side*(width+.13);
    batch.box(foot,x,.06,.14,.43,.12,.36);
    batch.box(brace,x,.081,1.65,.53,.16,.46);
    batch.bar(brace,[x,.10,1.76],[x,height-.05,1.23],.059);
    batch.bar(brace,[x,height-.04,1.26],[side*width,height,.095],.052);
    batch.bar(brace,[x,.16,1.67],[x,height*.70,.19],.024);
    batch.bar(brace,[x,height*.47,.07],[x,.11,1.60],.018);
    const joints=[.22,height*.80,height-.10];
    for (const y of joints) {
      batch.box(foot,x+side*.051,y,.096,.19,.129,.17);
      batch.box(marker,x+side*.054,y+.039,.019,.125,.022,.013);
    }
    for (const s of [-1,1]) {
      batch.put(bolt,brace,x+s*.163,.174,1.65,.038,.032,.038);
      batch.put(bolt,brace,x+s*.142,.133,.15,.032,.026,.032);
    }
  }
  batch.bar(brace,[-width,height-.047,1.21],[width,height-.047,1.21],.041);
  batch.bar(brace,[-width,.076,1.77],[width,.076,1.77],.037);
  for (let i=-7;i<=7;i++) {
    const x=i*width/7.4;
    batch.box(brace,x,height+.015,.035,.063,.066,.062);
    batch.bar(brace,[x,height+.02,.074],[x,height-.066,.22],.009);
  }
  batch.finish();
}
