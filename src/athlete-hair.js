const ATHLETE_HEAD_PROFILE=[
  [-.039,0,0,.048],[-.021,.048,.055,.043],[.011,.088,.086,.026],[.058,.115,.106,.016],
  [.103,.137,.119,.003],[.152,.143,.124,.004],[.210,.137,.126,-.004],
  [.254,.107,.102,-.009],[.282,.051,.054,-.016],[.291,0,0,-.018]
];
const ATHLETE_HAIR_PARTS={
  fringe:{pivot:[0,.250,.093],flex:.49,phase:.56},
  crown:{pivot:[0,.246,-.035],flex:.37,phase:1.42},
  left:{pivot:[.115,.234,-.072],flex:.72,phase:2.23},
  right:{pivot:[-.115,.234,-.072],flex:.72,phase:3.66},
  back:{pivot:[0,.231,-.108],flex:.83,phase:1.88},
  tail:{pivot:[0,.191,-.161],flex:1,phase:2.86}
};

const ATHLETE_CUTS={
  striker(cut) {
    cut.cap(.121,.222,.019);
    for (let i=0;i<15;i++) {
      const lane=i%5-2,row=Math.floor(i/5);
      const x=lane*.046,z=-.125+row*.067,y=.27+Math.sin(i*.73)*.028;
      cut.lock([[x*.74,.225,z],[x,y+.039,z+.026],[x+.020,y+.063,z+.087],
        [x+.038,y+.038-(row===2 ? .027 : 0),z+.169]],.042-row*.004,row===2 ? 'fringe' : 'crown',row===0);
    }
    for (const side of [-1,1]) cut.side(side,.119,-.146);
  },
  crown(cut) {
    cut.cap(.133,.210,.026);
    for (let i=0;i<18;i++) {
      const a=i*2.399963,x=Math.cos(a),z=Math.sin(a),h=.304+(i%5)*.018;
      cut.lock([[x*.071,.255,z*.064-.016],[x*.113,.293,z*.093-.02],
        [x*.155,h,z*.142-.025],[x*.201+.015,h+.041*(i%3===0),z*.184-.024]],
      .039+(i%4)*.006,z>.41 ? 'fringe' : 'crown',i%3===0);
    }
    cut.nape(7,.085,.169);
  },
  curtain(cut) {
    cut.cap(.120,.233,.014);
    for (const side of [-1,1]) for (let i=0;i<7;i++) {
      const x=.018+i*.015;
      cut.lock([[side*x,.279-i*.006,-.034],[side*(x+.013),.284-i*.006,.065],
        [side*(x+.035),.215-i*.007,.138-i*.006],[side*(x+.021),.119-i*.003,.144-i*.013]],
      .030, i<4 ? 'fringe' : side>0 ? 'left' : 'right',i>4);
    }
    cut.nape(8,.112,.153);
  },
  rival(cut) {
    cut.cap(.135,.226,.018);
    for (let i=0;i<9;i++) {
      const x=.119-i*.017;
      cut.lock([[x,.247+i*.004,-.040],[x-.051,.283-i*.002,.087],
        [x-.132,.209-i*.004,.153],[x-.176,.118+i*.003,.144-i*.006]],
      .033+(i%3)*.003,'fringe',i>5);
    }
    for (let i=0;i<5;i++) {
      const y=.180+i*.017;
      cut.lock([[.113,y,.062],[.135,y+.018,-.027],[.126,y-.011,-.108],
        [.086,y-.046,-.164]],.024,'static',i<2);
    }
    cut.nape(8,.097,.172);
  },
  wolf(cut) {
    cut.cap(.092,.223,.021);
    for (const side of [-1,1]) {
      for (let i=0;i<8;i++) {
        const z=.066-i*.028;
        cut.lock([[side*(.041+i*.007),.282-i*.004,z],[side*.131,.245,z+.026],
          [side*(.156+(i%3)*.014),.136,z+.004],
          [side*(.181+(i%3)*.012),.004+(i%3)*.017,z-.073]],
        .033,side>0 ? 'left' : 'right',i>4);
      }
    }
    for (let i=0;i<9;i++) {
      const x=(i-4)*.032;
      cut.lock([[x*.65,.223,-.116],[x,.125,-.163],[x*.99,.012,-.187],
        [x*1.27,-.091-(i%3)*.019,-.216]],.037,'back',true);
    }
  },
  knot(cut) {
    cut.cap(.126,.224,.012);
    for (let i=0;i<12;i++) {
      const x=(i-5.5)*.020;
      cut.lock([[x,.209,.093],[x*.85,.279,.021],[x*.66,.228,-.136],[x*.20,.152,-.183]],
        .025,'static',Math.abs(x)>.080);
    }
    cut.tie(0,.147,-.179,.047);
    for (let i=0;i<9;i++) {
      const a=i*.698;
      const path=Array.from({length:8},(_,j)=>{
        const t=j/7,b=a+t*1.93;
        return [Math.cos(b)*(.035+.030*Math.sin(Math.PI*t)),.140+Math.sin(b)*.059,
          -.183-.077*Math.sin(Math.PI*t)];
      });
      cut.lock(path,.028,'tail',i>4);
    }
    for (const side of [-1,1]) cut.lock([[side*.076,.265,.052],[side*.114,.219,.115],
      [side*.13,.112,.128],[side*.151,.036,.106]],.023,side>0 ? 'left' : 'right',false);
  },
  fade(cut) {
    cut.cap(.191,.223,.007);
    for (let i=0;i<13;i++) {
      const lane=i%7-3,row=Math.floor(i/7),x=lane*.025,z=-.056+row*.069;
      cut.lock([[x,.229,z-.056],[x-.026,.284,z-.006],[x-.055,.334-row*.021,z+.045],
        [x-.081,.373-row*.039,z+.124]],.035+(i%3)*.004,'crown',row===0);
    }
    for (const side of [-1,1]) for (let i=0;i<4;i++) {
      const y=.180+i*.014;
      cut.lock([[side*.126,y,.046],[side*.142,y+.008,-.025],
        [side*.137,y+.010,-.080],[side*.119,y+.008,-.118]],.006,'static',true);
    }
  },
  ace(cut) {
    cut.cap(.135,.217,.012);
    for (let i=0;i<13;i++) {
      const x=(i-6)*.019;
      cut.lock([[x,.201,.115-Math.abs(x)*.19],[x*.96,.283,.078],[x*.89,.300,-.047],
        [x*.73,.238,-.160],[x*.61,.156,-.166]],.025+(i%3)*.0019,'static',i<2||i>10);
    }
    cut.nape(6,.105,.153);
  },
  texture(cut) {
    cut.cap(.145,.208,.009);
    for (let i=0;i<16;i++) {
      const lane=i%8-3.5,row=Math.floor(i/8),x=lane*.029,z=row===0 ? -.057 : .035;
      cut.lock([[x,.253,z],[x+.009,.286+(i%4)*.008,z+.015],
        [x-.018,.274+(i%3)*.014,z+.058],[x-.009,.226+(i%3)*.017,z+.104]],
        .024+(i%4)*.002,row ? 'fringe' : 'crown',row===0);
    }
    cut.nape(7,.140,.149);
  },
  wavy(cut) {
    cut.cap(.112,.221,.019);
    for (let i=0;i<16;i++) {
      const a=i/16*Math.PI*2,x=Math.sin(a),z=Math.cos(a),s=i%2 ? 1 : -1;
      cut.lock([[x*.065,.286,z*.0-.039],[x*.112+s*.024,.303+(i%3)*.016,z*.081],
        [x*.164-s*.022,.231,z*.135],[x*.164+s*.022,.148,z*.153],
        [x*.158,.075+(i%4)*.012,z*.155]],.044+(i%3)*.004,
      z>.32 ? 'fringe' : z<-.51 ? 'back' : x>0 ? 'left' : 'right',i%3===0);
    }
    cut.nape(8,.071,.159);
  },
  cornrows(cut) {
    cut.cap(.159,.220,.006);
    for (let i=0;i<8;i++) {
      const x=(i-3.5)*.031,edge=Math.abs(x);
      for (let weave=0;weave<2;weave++) {
        const path=Array.from({length:11},(_,j)=>{
          const t=j/10,a=t*Math.PI*9+weave*Math.PI;
          return [x*(1-.47*t)+Math.cos(a)*.007,.207+Math.sin(t*Math.PI)*(.092-edge*.31)-
            t*.052+Math.sin(a)*.005,.114-t*.277];
        });
        cut.lock(path,.013,'static',i%2===1,.95);
      }
      const base=x*.54;
      cut.tie(base,.154,-.165,.014);
      for (let weave=0;weave<2;weave++) {
        const path=Array.from({length:13},(_,j)=>{
          const t=j/12,a=t*Math.PI*9+weave*Math.PI;
          return [base*(1+.40*t)+Math.cos(a)*.011,.151-t*(.18+i%3*.018)+Math.sin(a)*.008,
            -.171-t*.072+.009*Math.sin(a)];
        });
        cut.lock(path,.018,i<4 ? 'left' : 'right',i%2===1,.9);
      }
    }
  },
  mane(cut) {
    cut.cap(.097,.231,.023);
    for (const side of [-1,1]) for (let i=0;i<8;i++) {
      const x=.017+i*.012;
      cut.lock([[side*x,.281,-.054],[side*(x+.035),.271,.061],[side*(.112+i*.006),.198,.136-i*.012],
        [side*(.149+i*.006),.043,.125-i*.017],[side*(.181+i*.007),-.090-(i%3)*.020,-.087-i*.017]],
      .038+i*.0011,side>0 ? 'left' : 'right',i>4);
    }
    for (let i=0;i<12;i++) {
      const x=(i-5.5)*.024;
      cut.lock([[x*.66,.258,-.095],[x*1.03,.167,-.157],[x*.99,.049,-.218],
        [x*1.16,-.126,-.249],[x*1.36,-.219-(i%4)*.015,-.249]],.038+(i%3)*.005,'back',i%3!==1);
    }
  }
};

class AthleteHairCut {
  constructor(id,head,material,trim) {
    this.T=window.THREE;
    this.id=id;
    this.material=material;
    this.trim=trim;
    this.root=new this.T.Group();
    this.root.name=`Hair ${id}`;
    this.root.userData.cut=this;
    head.add(this.root);
    this.parts=new Map();
    this.static=new this.T.Vector3();
    this.meshes=[];
    this.previousY=0;
    this.previousPitch=0;
    this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  build() {
    if (!Object.hasOwn(ATHLETE_CUTS,this.id)) return false;
    ATHLETE_CUTS[this.id](this);
    return true;
  }

  node(part) {
    if (part==='static') return this.root;
    if (!this.parts.has(part)) {
      const info=ATHLETE_HAIR_PARTS[part],node=new this.T.Group();
      node.position.set(...info.pivot);
      this.root.add(node);
      this.parts.set(part,{node,info,velocity:this.static.clone()});
    }
    return this.parts.get(part).node;
  }

  cap(nape,forehead,volume) {
    const T=this.T, radials=36, rows=12, vertices=[],indices=[],layers=[];
    for (let row=0;row<=rows;row++) for (let column=0;column<=radials;column++) {
      const a=column/radials*Math.PI*2,back=Math.cos(a),t=row/rows;
      const line=nape+(forehead-nape)*Math.pow(back*.5+.5,.65);
      const y=line+(.306-line)*t;
      const [w,d,z]=AthleteMesh.profileAt(ATHLETE_HEAD_PROFILE,Math.min(y,.291));
      const fullness=volume*Math.sin(Math.PI*(.25+t*.75))+.004*(1-t);
      const radiusX=Math.max(.0001,w+fullness),radiusZ=Math.max(.0001,d+fullness);
      vertices.push(Math.sin(a)*radiusX,y,Math.cos(a)*radiusZ+z);
      layers.push((1-t)**2*(.58-.42*back));
      if (row<rows&&column<radials) {
        const i=row*(radials+1)+column,k=i+radials+1;
        indices.push(i,i+1,k,i+1,k+1,k);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('strandProgress',new T.Float32BufferAttribute(new Float32Array(layers.length),1));
    geometry.setAttribute('hairUnder',new T.Float32BufferAttribute(layers,1));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    this.add(geometry,'static',true);
  }

  lock(points,width,part='static',under=false,flatten=.63) {
    const T=this.T;
    const key=`hair-${this.id}-${this.meshes.length}`;
    const geometry=AthleteMesh.strand(key,points,width,flatten).clone();
    const position=geometry.attributes.position, layers=new Float32Array(position.count);
    if (under) {
      const progress=geometry.attributes.strandProgress;
      for (let i=0;i<layers.length;i++) layers[i]=.60+.40*progress.getX(i);
    }
    geometry.setAttribute('hairUnder',new T.BufferAttribute(layers,1));
    // Below the jaw, keep low layers outside the collar's shoulder and nape envelope.
    for (let i=0;i<position.count;i++) {
      const y=position.getY(i),x=position.getX(i),z=position.getZ(i);
      const outside=T.MathUtils.smoothstep(-y,.047,.141);
      const min=.179+outside*.034;
      const distance=Math.hypot(x,z);
      if (outside>0&&distance<min&&distance>1e-5) {
        const factor=1+(min/distance-1)*outside;
        position.setXYZ(i,x*factor,y,z*factor);
      }
    }
    this.add(geometry,part,false);
  }

  add(geometry,part,cap) {
    const node=this.node(part);
    if (node!==this.root) geometry.translate(-node.position.x,-node.position.y,-node.position.z);
    geometry.computeVertexNormals();
    const mesh=new this.T.Mesh(geometry,this.material);
    mesh.castShadow=true;
    node.add(mesh);
    this.meshes.push({mesh,base:geometry,fitted:null,node,cap});
  }

  tie(x,y,z,radius) {
    const mesh=new this.T.Mesh(new this.T.TorusGeometry(radius,.006,6,18),this.trim);
    mesh.position.set(x,y,z);
    this.root.add(mesh);
  }

  nape(count,y,depth) {
    for (let i=0;i<count;i++) {
      const a=Math.PI*.18+i/Math.max(1,count-1)*Math.PI*.64;
      const x=Math.cos(a),z=-Math.sin(a);
      this.lock([[x*.103,.250,z*.083],[x*.137,.218,z*.126],[x*.139,.162,z*.155],
        [x*.124,y+(i%3)*.010,z*depth-.028]],.027,'back',i%3!==1);
    }
  }

  side(side,y,z) {
    this.lock([[side*.078,.275,-.031],[side*.140,.251,-.065],[side*.151,.191,-.106],
      [side*.137,y,z]],.032,side>0 ? 'left' : 'right',true);
  }

  fit(headgear) {
    const fitted=headgear!=='off';
    if (this.fitted===fitted) return;
    this.fitted=fitted;
    for (const piece of this.meshes) {
      if (fitted&&!piece.fitted) piece.fitted=this.bandGeometry(piece);
      piece.mesh.geometry=fitted ? piece.fitted : piece.base;
    }
    this.reset();
  }

  bandGeometry({base,node,cap}) {
    const T=this.T, geometry=base.clone(),p=geometry.attributes.position;
    const pivot=node===this.root ? this.static : node.position;
    const beltAt=y=>T.MathUtils.smoothstep(y,.113,.145)*(1-T.MathUtils.smoothstep(y,.222,.269));
    if (cap) {
      for (let i=0;i<p.count;i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)+.005;
        const radius=Math.hypot(x,z);
        if (radius>.143) {
          const k=1-(1-.143/radius)*beltAt(y);
          p.setXYZ(i,x*k,y,z*k-.005);
        }
      }
    } else {
      // Move each cross section intact so the fitted locks retain their volume at the band.
      const progress=geometry.attributes.strandProgress;
      const minimum=node===this.root ? .166 : .189;
      for (let start=0;start<p.count;) {
        let end=start+1, x=0,z=0,shift=0;
        while (end<p.count&&progress.getX(end)===progress.getX(start)) end++;
        for (let i=start;i<end;i++) {
          const vx=p.getX(i)+pivot.x,vz=p.getZ(i)+pivot.z+.005;
          x+=vx; z+=vz;
          shift=Math.max(shift,(minimum-Math.hypot(vx,vz))*beltAt(p.getY(i)+pivot.y));
        }
        const length=Math.max(.0001,Math.hypot(x,z));
        for (let i=start;i<end;i++) p.setXYZ(i,p.getX(i)+x/length*shift,p.getY(i),p.getZ(i)+z/length*shift);
        start=end;
      }
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }

  movingNodes() { return Array.from(this.parts.values(),part=>part.node); }

  reset() {
    this.ready=false;
    for (const {node,velocity} of this.parts.values()) {
      node.rotation.set(0,0,0);
      velocity.set(0,0,0);
    }
  }

  step(dt,speed,turn,motion,rig) {
    const {clamp,smoothstep}=this.T.MathUtils;
    if (this.reduced||!dt) return;
    const height=rig.group.position.y+motion.actionOutput.hop, pitch=rig.group.rotation.x+rig.head.rotation.x;
    const dy=this.ready ? (height-this.previousY)/dt : 0;
    const swing=pitch-this.previousPitch;
    const tumble=this.ready ? Math.atan2(Math.sin(swing),Math.cos(swing))/dt : 0;
    this.previousY=height;
    this.previousPitch=pitch;
    this.ready=true;
    const run=smoothstep(speed,.75,9.7);
    const air=clamp(dy*.035,-.13,.13);
    const kick=clamp(-tumble*.021,-.19,.19);
    const yaw=clamp(turn,-1,1);
    for (const [part,{node,info,velocity}] of this.parts) {
      const wave=Math.sin(motion.phase+info.phase);
      const flex=info.flex*(this.fitted ? .63 : 1);
      const drag=part==='fringe' ? .11 : part==='crown' ? .072 : .185;
      const x=clamp((run*(wave*.046-drag)+air+kick)*flex,-.26,.21);
      const y=(yaw*.12+wave*.026*run)*flex;
      const z=(yaw*.15+Math.cos(motion.phase+info.phase)*run*.041)*flex;
      const stiffness=part==='tail' || part==='back' ? 12 : 19;
      this.spring(node.rotation,velocity,'x',x,stiffness,dt);
      this.spring(node.rotation,velocity,'y',y,stiffness,dt);
      this.spring(node.rotation,velocity,'z',z,stiffness,dt);
    }
  }

  spring(angles,velocity,axis,target,stiffness,dt) {
    const offset=angles[axis]-target;
    const momentum=velocity[axis]+stiffness*offset;
    const fade=Math.exp(-stiffness*dt);
    angles[axis]=target+(offset+momentum*dt)*fade;
    velocity[axis]=(velocity[axis]-stiffness*momentum*dt)*fade;
  }
}
