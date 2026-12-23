/* Pitch physics stay at y=0. The city and the six-story venue extend below it. */
class NeonRooftop {
  constructor(arena) {
    const T=window.THREE;
    this.arena=arena;
    this.streetY=-17.4;
    this.root=new T.Group();
    this.root.name='Neon Night rooftop district';
    arena.group.add(this.root);
    this.batch=new ArenaPropBatch(this.root);
    this.face=new T.PlaneGeometry();
    this.fan=new T.CylinderGeometry(1,1,1,10);
    this.frame=mat(0x293344,.71,.31);
    this.dark=mat(0x151d2a,.79,.17);
    this.stone=mat(0x485567,.78,.10);
    this.rubber=mat(0x202b37,.94);
    this.blue=this.lens(0x1e90ff,.74);
    this.cyan=this.lens(0x60dfff,.68);
    this.warm=this.lens(0xffc28a,.56);
    this.boothGlass=new T.MeshPhysicalMaterial({color:0x28425b,roughness:.36,metalness:.21,clearcoat:.55});
    arena.lighting.bind(this.blue,{color:'line'});
    arena.lighting.bind(this.cyan,{color:'rim'});
    this.facades=[
      this.facade(0x2c3541,1.72,2.82,.54),
      this.facade(0x38393f,2.18,2.82,.50),
      this.facade(0x212d41,1.45,3.12,.51)
    ];
    this.roof();
    this.blocks();
    this.roads();
    this.batch.finish();
    this.buildTraffic();
    this.step();
  }

  lens(color,level) {
    const T=window.THREE;
    return new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(level),toneMapped:false});
  }

  facade(color,width,height,density) {
    const T=window.THREE;
    const material=new T.MeshBasicMaterial({color});
    material.onBeforeCompile=shader=>{
      shader.uniforms.cityFloor={value:new T.Vector2(width,height)};
      shader.uniforms.cityDensity={value:density};
      shader.vertexShader='varying vec2 wallMeters;varying float wallSeed;varying vec3 roomRay;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        wallMeters=uv;
        wallSeed=0.;
        mat4 facadeFrame=modelMatrix;
        #ifdef USE_INSTANCING
          facadeFrame=modelMatrix*instanceMatrix;
          wallMeters*=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
          wallSeed=dot(instanceMatrix[3].xz,vec2(.169,.283));
        #endif
        vec3 sight=(facadeFrame*vec4(position,1.)).xyz-cameraPosition;
        roomRay=vec3(dot(sight,normalize(facadeFrame[0].xyz)),dot(sight,normalize(facadeFrame[1].xyz)),dot(sight,normalize(facadeFrame[2].xyz)));
      `);
      shader.fragmentShader=`
        uniform vec2 cityFloor;uniform float cityDensity;varying vec2 wallMeters;varying float wallSeed;varying vec3 roomRay;
        float windowHash(vec2 p) {return fract(sin(dot(p,vec2(17.13,117.79))+wallSeed*11.71)*24653.43);}
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 grid=wallMeters/cityFloor;
        grid.x+=.10;
        vec2 room=floor(grid),st=fract(grid);
        vec2 edge=abs(st-vec2(.51,.55));
        vec2 aa=clamp(fwidth(grid)*.72,vec2(.009),vec2(.14));
        vec2 pane=1.-smoothstep(vec2(.33,.27)-aa,vec2(.33,.27)+aa,edge);
        float glass=pane.x*pane.y;
        float cell=windowHash(room);
        float lit=step(1.-cityDensity,cell);
        float mullion=1.-smoothstep(.014-aa.x,.033+aa.x,abs(st.x-.51));
        float sill=(1.-smoothstep(.012,.048,abs(st.y-.25)))*pane.x;
        float blinds=step(.66,windowHash(room+13.))*smoothstep(.12,.81,st.y);
        vec3 lamp=mix(vec3(.42,.213,.075),vec3(.096,.247,.415),step(.67,windowHash(room+31.)));
        lamp*=.64+windowHash(room+71.)*.55;
        diffuseColor.rgb*=.85+.14*windowHash(room)+sill*.68;
        // Intersect the eye ray with a recessed room in cell coordinates.
        vec3 ray=vec3(roomRay.xy/cityFloor,abs(roomRay.z)/(3.+cell*4.));
        vec3 origin=vec3(st,0.);
        vec3 exitDist=abs(step(vec3(0.),ray)-origin)/max(abs(ray),vec3(.0001));
        vec3 hit=origin+ray*min(exitDist.x,min(exitDist.y,exitDist.z));
        float back=step(exitDist.z,min(exitDist.x,exitDist.y));
        float ceiling=step(exitDist.y,min(exitDist.x,exitDist.z))*step(0.,ray.y);
        float fixture=ceiling*(1.-smoothstep(.12,.23,length((hit.xz-.5)*vec2(1.,.65))));
        float desk=back*step(hit.y,.24)*step(abs(hit.x-.5),.38);
        float roomLight=(.53+.33*back+.24*ceiling+.24*hit.y+fixture*.96)*(1.-.77*desk);
        vec3 viewGlass=vec3(.010,.018,.037)+lit*lamp*(1.-blinds*.62)*roomLight;
        diffuseColor.rgb=mix(diffuseColor.rgb,viewGlass,glass*(1.-mullion*.65));
      `);
    };
    material.customProgramCacheKey=()=> 'evo-city-window-facade';
    return material;
  }

  walls(x,z,w,d,base,top,kind) {
    const height=top-base, y=(top+base)*.5;
    const skin=this.facades[kind];
    this.batch.box(this.dark,x,y,z,w-.20,height,d-.20);
    for (const side of [-1,1]) {
      this.batch.put(this.face,skin,x,y,z+side*d*.5,w,height,1,0,side>0 ? 0 : Math.PI);
      this.batch.put(this.face,skin,x+side*w*.5,y,z,d,height,1,0,side*Math.PI/2);
    }
    this.batch.box(this.stone,x,top+.07,z,w+.23,.15,d+.23);
  }

  roof() {
    const {halfWidth:w,halfLength:l,lighting}=this.arena;
    const tx=w+4.75,tz=l+7.82,b=this.batch;
    this.walls(0,0,tx*2,tz*2,this.streetY,-.40,0);
    b.box(this.rubber,0,-.27,0,tx*2+.35,.47,tz*2+.35);
    for (const side of [-1,1]) {
      for (const y of [-.65,-4.58,-10.22,-15.9]) {
        b.box(this.frame,side*(tx+.10),y,0,.32,.24,tz*2+.23);
        b.box(this.frame,0,y,side*(tz+.10),tx*2+.23,.24,.32);
      }
      for (const z of [-25,-17,-8,0,8,17,25]) {
        b.box(this.frame,side*tx,-8.84,z,.29,16.4,.23);
      }
      b.box(this.stone,side*(tx-.16),.07,0,.33,.38,tz*2);
      b.box(this.stone,0,.07,side*(tz-.16),tx*2,.38,.33);
      b.box(this.blue,side*(tx+.272),-.38,0,.026,.054,tz*2);
      b.box(this.blue,0,-.38,side*(tz+.272),tx*2,.054,.026);
      for (const y of [.39,.91]) {
        b.box(this.frame,side*(tx-.16),y,0,.062,.062,tz*2);
        b.box(this.frame,0,y,side*(tz-.16),tx*2,.062,.062);
      }
      for (let z=-28;z<=28;z+=2.8) b.box(this.frame,side*(tx-.16),.56,z,.073,.81,.07);
      for (let x=-16;x<=16;x+=2.65) b.box(this.frame,x,.56,side*(tz-.16),.071,.81,.075);
      this.bleachers(side,w);
      this.sign(side*(tx+.29),-2.62,side*15,side*Math.PI/2,'NEON NIGHT','SKY COURT  /  LEVEL 06',8.5,1.88);
      this.sign(0,3.0,side*(l+3.5),side>0 ? Math.PI : 0,'SKY COURT','EAST DISTRICT LEAGUE',4.05,.91);
      for (const x of [-9,9]) this.hvac(x,.02,side*(tz-1.55),.86);
    }
    for (const {lamp} of lighting.spots) this.floodlight(lamp.position);
  }

  bleachers(side,halfWidth) {
    const b=this.batch, x=side*(halfWidth+2.5);
    for (const center of [-11,10.5]) {
      for (let row=0;row<3;row++) {
        const y=.31+row*.42, tier=x+side*row*.54;
        b.box(this.frame,tier,y*.5,center,.55,y,8.1);
        for (let column=0;column<15;column++) {
          if (column===7) continue;
          const z=center+(column-7)*.53;
          b.box(this.rubber,tier,y+.11,z,.38,.078,.37);
          b.box(this.dark,tier+side*.14,y+.245,z,.061,.24,.37);
        }
      }
      b.box(this.blue,x-side*.28,.22,center,.024,.029,7.87);
    }
    b.box(this.frame,x+side*.80,1.3,0,1.86,2.66,3.05);
    b.box(this.boothGlass,x-side*.14,1.69,0,.035,.81,2.78);
    for (const z of [-.47,.47]) b.box(this.frame,x-side*.17,1.69,z,.035,.86,.05);
    b.box(this.cyan,x-side*.17,1.24,0,.035,.05,2.74);
  }

  floodlight(head) {
    const b=this.batch, {x,y,z}=head;
    const half=.32, top=y-.24;
    b.box(this.stone,x,.19,z,1.06,.38,1.06);
    for (const u of [-half,half]) for (const v of [-half,half]) {
      b.bar(this.frame,[x+u,.31,z+v],[x+u,top,z+v],.057);
    }
    for (let a=.46;a<top-1.2;a+=1.6) {
      for (const v of [-half,half]) b.bar(this.stone,[x-half,a,z+v],[x+half,a+1.6,z+v],.041);
      for (const u of [-half,half]) b.bar(this.frame,[x+u,a,z-half],[x+u,a+1.6,z+half],.044);
    }
    b.box(this.frame,x,top,z,1.24,.20,.82);
    b.box(this.blue,x,top-.074,z-Math.sign(z)*.42,1.21,.06,.038);
  }

  blocks() {
    for (const side of [-1,1]) {
      for (const [i,z] of [-24,-11,4,18].entries()) {
        const seed=i+(side+1)*17;
        const top=i===(side>0 ? 1 : 2) ? 23+seeded(seed)*5 : -3+seeded(seed+62)*13;
        this.tower(side*(35.5+seeded(seed+4)*2),z,10.2+seeded(seed+21)*5.2,10.1+seeded(seed+30),top,seed);
      }
      for (const end of [-1,1]) {
        const seed=71+side*3+end;
        this.tower(side*37,end*47.0,14.4,12.2,seed%3===0 ? 29.8 : 14.9,seed);
      }
      for (const [i,z] of [-46,-26,-10,9,26,47,64].entries()) {
        const seed=101+i+(side+1)*11;
        this.tower(side*(66+seeded(seed+16)*4.2),z,12+seeded(seed+12)*5.1,12+seeded(seed+19)*2.5,
          13+seeded(seed+5)*32,seed);
      }
      for (const [i,x] of [-15,1,16].entries()) {
        const seed=166+i+(side+1)*11;
        this.tower(x,side*47.1,10.8+seeded(seed)*3.4,10.2+seeded(seed+3)*2.2,
          i===1 ? 3.6 : 6.6+seeded(seed+6)*19.5,seed);
      }
      for (const [i,x] of [-48,-30,-10,8,25,44].entries()) {
        const seed=228+i+(side+1)*11;
        this.tower(x,side*(70+seeded(seed)*3),11.5+seeded(seed+3)*4,10.2+seeded(seed+7)*3,
          12+seeded(seed+2)*36,seed);
      }
    }
  }

  tower(x,z,w,d,top,seed) {
    const style=seed%3,b=this.batch;
    const setback=top>10 && (seed%4!==1);
    const shoulders=top-(setback ? 5.7 : 0);
    this.walls(x,z,w,d,this.streetY,shoulders,style);
    let crownX=x,crownZ=z;
    if (setback) {
      const offset=(seed%2 ? 1 : -1)*w*.07;
      crownX+=offset;
      crownZ+=offset*.68;
      this.walls(crownX,crownZ,w*.72,d*.78,shoulders+.15,top,style);
    }
    if (style===1 && Math.abs(x)<52 && Math.abs(z)<58) {
      for (let y=this.streetY+3.05;y<shoulders-.5;y+=2.82) {
        b.box(this.frame,x,y,z+Math.sign(z||1)*(-d*.5-.14),w*.84,.135,.87);
        b.box(this.stone,x,y+.43,z+Math.sign(z||1)*(-d*.5-.51),w*.84,.055,.045);
      }
    }
    if (style===2) {
      const inward=x-Math.sign(x)*w*.36;
      b.box(this.frame,inward,shoulders+.23,z,w*.27,.46,d*.92);
      b.box(this.blue,inward,shoulders+.42,z,d*.92*.045,.065,d*.92);
    }
    this.hvac(crownX-.86,top+.15,crownZ+.61,.72+seeded(seed+4)*.75);
    b.box(this.stone,crownX+1.72,top+.9,crownZ-.61,1.55,1.55,1.35);
    if (top>14 || seed%3===0) {
      const h=1.3+seeded(seed+31)*3.65, mastY=top+1.65, mx=crownX+1.72;
      b.bar(this.frame,[mx,mastY,crownZ-.61],[mx,mastY+h,crownZ-.61],.067);
      b.box(this.stone,mx,mastY+h*.70,crownZ-.61,1.43,.042,.066);
      b.box(this.warm,mx,mastY+h,crownZ-.61,.16,.13,.15);
    }
  }

  hvac(x,y,z,scale) {
    const b=this.batch;
    b.box(this.dark,x,y+.37*scale,z,1.70*scale,.66*scale,1.28*scale);
    for (const side of [-1,1]) {
      b.put(this.fan,this.stone,x+side*.39*scale,y+.72*scale,z,.29*scale,.12*scale,.29*scale);
      b.put(this.fan,this.dark,x+side*.39*scale,y+.79*scale,z,.21*scale,.028*scale,.21*scale);
    }
    for (let i=-3;i<=3;i++) b.box(this.frame,x+i*.18*scale,y+.40*scale,z+.65*scale,.065*scale,.33*scale,.027);
  }

  sign(x,y,z,yaw,title,sub,w,h) {
    const T=window.THREE, canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=116;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#142239';ctx.fillRect(0,0,512,116);
    ctx.fillStyle='#1e90ff';ctx.fillRect(15,20,5,78);
    ctx.fillStyle='#dbecfa';ctx.font='800 47px Arial';ctx.fillText(title,34,62);
    ctx.fillStyle='#94b8d6';ctx.font='700 17px monospace';ctx.fillText(sub,35,92);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    addMesh(this.root,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}),[x,y,z],[0,yaw,0],false);
  }

  roads() {
    const b=this.batch,y=this.streetY;
    const asphalt=this.lens(0x1d2934,.87);
    const sidewalk=this.lens(0x36404b,.8);
    const paint=this.lens(0x8a938e,.56);
    const lantern=this.lens(0xffd2ad,.64);
    const pool=this.lens(0xd39864,.58);
    Object.assign(pool,{transparent:true,opacity:.46,depthWrite:false,blending:window.THREE.AdditiveBlending});
    pool.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 lampUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlampUV=uv;');
      shader.fragmentShader='varying vec2 lampUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 offset=lampUV-.5;
        float radius=dot(offset,offset);
        diffuseColor.a*=exp(-8.5*radius)*(1.-smoothstep(.04,.25,radius));
      `);
    };
    pool.customProgramCacheKey=()=> 'evo-street-lamp-pool';
    b.box(sidewalk,0,y-.24,0,154,.36,164);
    const lanes=[{axis:'z',runs:[-51,-23.5,23.5,51],length:154},{axis:'x',runs:[-59.5,-35.5,35.5,59.5],length:146}];
    this.routes=lanes;
    for (const {axis,runs,length} of lanes) for (const fixed of runs) {
      const alongZ=axis==='z';
      const put=(mat,at,cross,w,d,h=.032,raise=0)=>b.box(mat,
        alongZ ? fixed+cross : at,y+h*.5+raise,alongZ ? at : fixed+cross,alongZ ? w : d,h,alongZ ? d : w);
      put(asphalt,0,0,6.25,length);
      for (const side of [-1,1]) put(sidewalk,0,side*3.13,.163,length,.065);
      for (let at=-length/2+4;at<length/2-3;at+=7.0) {
        const crossing=(alongZ ? lanes[1] : lanes[0]).runs.find(cross=>Math.abs(at-cross)<4.65);
        if (crossing===undefined) put(paint,at,0,.095,1.88,.011,.031);
      }
      for (const crossing of (alongZ ? lanes[1] : lanes[0]).runs) {
        for (let stripe=-4;stripe<=4;stripe++) {
          put(paint,crossing-4.23,stripe*.62,.28,.87,.011,.033);
        }
      }
      for (let at=-length/2+10;at<length/2-5;at+=12.3) {
        const x=alongZ ? fixed+3.56 : at,z=alongZ ? at : fixed+3.56;
        if ((alongZ ? lanes[1] : lanes[0]).runs.some(cross=>Math.abs(at-cross)<4.3)) continue;
        b.bar(this.frame,[x,y,z],[x,y+3.31,z],.066);
        put(this.frame,at,3.30,.68,.17,.13,3.15);
        put(lantern,at,3.02,.22,.13,.059,3.17);
        b.put(this.face,pool,alongZ ? x-1.51 : x,y+.061,alongZ ? z : z-1.51,4.6,3.35,1,-Math.PI/2,0,alongZ ? 0 : Math.PI/2);
      }
    }
  }

  buildTraffic() {
    const T=window.THREE;
    const trails=(color,tail)=>new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,
      opacity:tail ? .64 : .79,toneMapped:false,blending:T.AdditiveBlending});
    const geometry=new T.PlaneGeometry();
    const colors=[trails(0xff5545,true),trails(0xffdda2,false)];
    for (const m of colors) {
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec2 carUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncarUV=uv;');
        shader.fragmentShader='varying vec2 carUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float track=exp(-min(13.,abs(carUV.x-.20)*27.));
          track=max(track,exp(-min(13.,abs(carUV.x-.80)*27.)));
          diffuseColor.a*=track*smoothstep(.01,.93,carUV.y);
        `);
      };
      m.customProgramCacheKey=()=> 'evo-moving-tail-lights';
    }
    this.vehicles=this.routes.flatMap(({axis,runs,length},row)=>runs.flatMap((fixed,block)=>
      Array.from({length:4},(_,index)=>({axis,fixed,length,row,block,index}))));
    const body=new T.BoxGeometry(1.24,.48,2.65);
    this.carBody=new T.InstancedMesh(body,this.frame,this.vehicles.length);
    this.carRoof=new T.InstancedMesh(new T.BoxGeometry(.97,.30,1.45),this.dark,this.vehicles.length);
    this.traffic=colors.map(m=>new T.InstancedMesh(geometry,m,this.vehicles.length));
    this.dummy=new T.Object3D();
    this.movingMeshes=[this.carBody,this.carRoof,...this.traffic];
    for (const mesh of this.movingMeshes) {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled=false;
      this.root.add(mesh);
    }
  }

  step() {
    const time=this.arena.environment.reduced ? 0 : this.arena.environment.time.value;
    if (time===this.trafficTime) return;
    this.trafficTime=time;
    const dummy=this.dummy,y=this.streetY;
    for (const [i,car] of this.vehicles.entries()) {
      const {axis,fixed,length,row,block,index}=car;
      const direction=index%2 ? 1 : -1, alongZ=axis==='z';
      const start=seeded(23+i*36)*.49+Math.floor(index/2)*.50;
      const traveled=(start*length+time*(5.5+seeded(81+block*5+index*3+row)*2.4))%length;
      const across=fixed+direction*1.58*(alongZ ? -1 : 1);
      const yaw=(alongZ ? 0 : Math.PI/2)+(direction<0 ? Math.PI : 0);
      const at=(traveled-length*.5)*direction;
      const place=(mesh,offset,raise,width,depth,flat,angle)=>{
        const travel=at+offset*direction;
        dummy.position.set(alongZ ? across : travel,y+raise,alongZ ? travel : across);
        dummy.rotation.set(flat ? -Math.PI/2 : 0,yaw+angle,0,'YXZ');
        dummy.scale.set(width,depth,1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
      };
      place(this.carBody,0,.33,1,1,false,0);
      place(this.carRoof,-.13,.68,1,1,false,0);
      place(this.traffic[0],-2.94,.15,1.45,3.45,true,Math.PI);
      place(this.traffic[1],1.51,.17,1.39,.49,true,0);
    }
    for (const mesh of this.movingMeshes) mesh.instanceMatrix.needsUpdate=true;
  }
}
