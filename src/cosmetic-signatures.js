/* Equipping and the preview both call these scene effects. No texture or audio downloads. */
class GoalSignature {
  constructor(scene) {
    this.root = new window.THREE.Group();
    scene.add(this.root);
    this.actions = [];
    this.clear();
  }
  clear() {
    const resources = new Set();
    this.root.traverse(node=>{
      if (node.geometry) resources.add(node.geometry);
      if (node.material) resources.add(node.material);
      if (node.isInstancedMesh) resources.add(node);
    });
    for (const resource of resources) resource.dispose();
    this.root.clear();
    this.root.visible = false;
    this.actions.length = 0;
  }
  surface(color,opacity=.8) {
    const T=window.THREE;
    return new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.57,metalness:.21,roughness:.31,
      side:T.DoubleSide,transparent:true,opacity,depthWrite:false});
  }
  mesh(geometry,material,x=0,y=0,z=0) {
    const mesh=new window.THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.renderOrder=6;
    this.root.add(mesh);
    return mesh;
  }
  shader(color,phase,fragment) {
    const T=window.THREE;
    return new T.ShaderMaterial({
      uniforms:{tint:{value:new T.Color(color)},phase},
      vertexShader:`varying vec2 coord;varying vec3 n;varying vec3 eye;void main(){coord=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`uniform vec3 tint;uniform float phase;varying vec2 coord;varying vec3 n;varying vec3 eye;
        void main(){float rim=pow(1.-abs(dot(normalize(n),normalize(eye))),2.); ${fragment}
        #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false
    });
  }
  start(position,item,arena) {
    this.clear();
    const builders={wave:'tsunami',grid:'cyber',solar:'inferno',shatter:'frost',shock:'stadium',pollen:'canopy','evo-grid':'evoGrid',
      ion:'ion',orbital:'orbital'};
    const builder=builders[item.style];
    if (!builder) return false;
    this.root.visible = true;
    this.root.position.copy(position).setY(.03);
    this.root.rotation.y = position.z< -5 ? Math.PI : 0;
    this.age = 0;
    this.duration = {wave:2.05,grid:1.32,solar:3.14,shatter:1.72,pollen:3.37,'evo-grid':2.38}[item.style] ?? 1.43;
    this.phase = {value:0};
    this[builder](item,arena);
    this.step(0);
    return true;
  }
  sparkPoints(count,size,color,update) {
    const T=window.THREE, g=new T.BufferGeometry();
    const position=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',position);
    const particles=new T.Points(g,new T.PointsMaterial({color,size,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    particles.frustumCulled=false;
    particles.renderOrder=7;
    this.root.add(particles);
    this.actions.push((p,t)=>{
      particles.material.opacity=Math.min(1,(1-p)*2.4);
      for (let i=0;i<count;i++) update(position,i,p,t);
      position.needsUpdate=true;
    });
  }
  chunks(count,geometry,material,update) {
    const T=window.THREE;
    const dummy=new T.Object3D();
    const shards=new T.InstancedMesh(geometry,material,count);
    shards.frustumCulled=false;
    shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
    shards.renderOrder=6;
    this.root.add(shards);
    this.actions.push((p,t)=>{
      material.opacity=Math.min(.94,(1-p)*3);
      for (let i=0;i<count;i++) {
        update(dummy,i,p,t);
        dummy.updateMatrix();
        shards.setMatrixAt(i,dummy.matrix);
      }
      shards.instanceMatrix.needsUpdate=true;
    });
  }
  tsunami(item) {
    const T=window.THREE, across=39, rows=22;
    const g = new T.PlaneGeometry(1,1,across-1,rows-1);
    const water=this.shader(item.color,this.phase,`
      float foam=smoothstep(.78,1.,coord.y+sin(coord.x*72.+phase*12.)*.085);
      float ripple=.5+.5*sin(coord.x*96.+coord.y*37.-phase*34.);
      vec3 col=mix(vec3(.009,.044,.115),tint,.60*rim+.21+ripple*.16);
      gl_FragColor=vec4(mix(col,vec3(.92,1.,1.),foam*.91),(.79+foam*.17)*(1.-smoothstep(.71,1.,phase)));
    `);
    const wave=this.mesh(g,water);
    wave.frustumCulled=false;
    const vertices=g.attributes.position;
    const swell=(u,v,p)=>{
      const crest=v*Math.PI*1.21;
      const width=3.08+p*1.21;
      const shoulder=Math.pow(Math.max(.02,1-u*u),.64);
      const curl=Math.sin(crest)*(.72+1.16*p);
      return [u*width,.18+(1-Math.cos(crest))*(.47+.98*Math.sin(Math.PI*p*.91))*shoulder,
        -.78-p*6.9-curl+Math.sin(u*8-p*9)*v*.16];
    };
    this.actions.push(p=>{
      for (let j=0;j<rows;j++) for (let i=0;i<across;i++) {
        const index=j*across+i;
        const point=swell(i/(across-1)*2-1,1-j/(rows-1),p);
        vertices.setXYZ(index,...point);
      }
      vertices.needsUpdate=true;
      g.computeVertexNormals();
    });
    const mist=this.surface(0x40def8,.68);
    for (let i=0;i<7;i++) {
      const plume=this.mesh(new T.CylinderGeometry(.10,.43,1,10,1,true),mist);
      this.actions.push((p,t)=>{
        const impulse=Math.max(0,Math.sin(Math.PI*Math.max(0,p*1.33-i*.037)));
        plume.scale.set(.7+impulse,.10+impulse*(1.25+i%3*.29),.7+impulse);
        plume.position.set((i-3)*.89,plume.scale.y*.46,-.38-i%3*.39-p*2.9);
        mist.opacity=(1-p)*.60;
      });
    }
    this.sparkPoints(136,.115,0xe6fdff,(out,i,p,t)=>{
      const u=Math.sin(i*42.3)*.97;
      const [x,y,z]=swell(u,.83+(i%9)*.017,p*.93);
      const spread=Math.sin(i*2.4)*p;
      out.setXYZ(i,x+spread*1.25,Math.max(.025,y+Math.sin(i*4.1)*(.16+p*1.18)-p*p*2.9),z+Math.cos(i*13.4)*(.17+p*1.37));
    });
  }
  cyber(item) {
    const T=window.THREE;
    const grid=this.shader(item.color,this.phase,`
      vec2 unit=abs(fract(coord*vec2(21.,13.))-.5);
      float grid=smoothstep(.44,.49,max(unit.x,unit.y));
      float scan=exp(-30.*abs(coord.y-fract(.13+phase*1.9)));
      gl_FragColor=vec4(tint*(1.05+scan*.6),min(.92,grid*.64+scan*.43+rim*.17)*(1.-phase));
    `);
    const dome=this.mesh(new T.SphereGeometry(1,32,20,0,Math.PI*2,0,Math.PI/2),grid,0,0,-.7);
    const pane=this.mesh(new T.PlaneGeometry(6.25,2.7),grid,0,1.34,.08);
    const n=92, g=new T.BufferGeometry();
    const lines=new T.BufferAttribute(new Float32Array(n*6),3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',lines);
    const lightning=new T.LineSegments(g,new T.LineBasicMaterial({color:0xddfdff,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    lightning.frustumCulled=false;
    this.root.add(lightning);
    const jitter=(i,cycle)=>Math.sin(i*28.3+cycle*31.7);
    this.actions.push((p,t)=>{
      dome.scale.setScalar(.27+(1-(1-p)**3)*5.8);
      pane.visible=p<.77;
      lightning.material.opacity=(1-p)*(.62+.31*Math.cos(t*33)**2);
      const tick=Math.floor(t*26);
      for (let i=0;i<n;i++) {
        const ray=Math.floor(i/9), k=i%9, angle=ray*2.399963;
        const node=j=>{
          const r=j/9*(1.09+p*4.54);
          return [Math.cos(angle)*r+jitter(j+ray*11,tick)*.26*j/9,.42+j/9*(1.0+ray%4*.53)+jitter(j+ray*6,tick)*.40*j/9,
            Math.sin(angle)*r-.49];
        };
        lines.setXYZ(i*2,...node(k));
        lines.setXYZ(i*2+1,...node(k+1));
      }
      lines.needsUpdate=true;
    });
    const wire=new T.MeshBasicMaterial({color:item.accent ?? item.color,wireframe:true,transparent:true,depthWrite:false});
    this.chunks(29,new T.OctahedronGeometry(.27),wire,(object,i,p,t)=>{
      const a=i*2.399963+t*.7, r=p*(1.45+i%9*.47);
      object.position.set(Math.sin(a)*r,.42+Math.sin(p*Math.PI)*(1+i%5*.64),Math.cos(a)*r-.78);
      object.rotation.set(t*(i%5+1),t*2+i,t*-.8);
      object.scale.setScalar(.55+i%5*.27);
    });
  }
  inferno(item) {
    const T=window.THREE,{smoothstep}=T.MathUtils;
    const lips=[[2.08,0],[1.97,.14],[1.64,.31],[1.37,.56],[1.06,.93],[.70,1.38],[.51,1.66],[.37,1.63],[.28,1.42],[.0,1.35]];
    const rock=new T.LatheGeometry(lips.map(([r,h])=>new T.Vector2(r,h)),52);
    const vertices=rock.attributes.position;
    for (let i=0;i<vertices.count;i++) {
      const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i),a=Math.atan2(z,x);
      const rough=.91+.11*Math.sin(a*6.0+y*1.94)+.061*Math.sin(a*13.);
      vertices.setXYZ(i,x*rough,y+(y>0 ? (.073*Math.sin(a*9.)+.046*Math.cos(a*17.))*Math.sin(y*.89) : 0),z*rough);
    }
    rock.computeVertexNormals();
    const basalt=this.shader(0xff4c0e,this.phase,`
      float strata=.5+.5*cos(coord.y*57.+sin(coord.x*71.)*1.5);
      float bands=sin(coord.x*43.+coord.y*15.+sin(coord.y*22.)*1.4);
      float fissure=pow(1.-abs(bands),11.)*smoothstep(.32,.63,strata);
      float lit=.32+.68*max(0.,dot(normalize(n),normalize(vec3(-.37,.63,.65))));
      float hot=fissure*(.28+.72*pow(.5+.5*sin(coord.y*36.+phase*29.),2.))*(1.-smoothstep(.71,1.,phase));
      vec3 base=mix(vec3(.028,.020,.021),vec3(.139,.079,.047),strata*lit);
      gl_FragColor=vec4(base+vec3(1.,.24,.021)*hot*.9,1.-smoothstep(.87,1.,phase));
    `);
    basalt.depthWrite=true;
    const caldera=this.mesh(rock,basalt,0,.01,-.42);
    caldera.renderOrder=5;
    caldera.name='Volcanic caldera';
    const melt=this.shader(item.color,this.phase,`
      float surge=.5+.5*sin(coord.x*47.+sin(coord.y*16.)*1.9-phase*39.);
      float core=.48+.52*pow(surge,2.);
      float cut=smoothstep(.02,.11,coord.x)*(1.-smoothstep(.61,.99,coord.x));
      gl_FragColor=vec4(mix(vec3(.9,.073,.003),vec3(1.,.79,.20),core),core*cut*(1.-smoothstep(.66,1.,phase)));
    `);
    const core=new T.MeshBasicMaterial({color:0xff7124,transparent:true,depthWrite:false,toneMapped:false});
    const crater=this.mesh(new T.CircleGeometry(.34,32).rotateX(-Math.PI/2),core,0,1.47,-.42);
    this.actions.push(p=>{
      const lift=smoothstep(p,0,.18)*(1-smoothstep(p,.90,1));
      caldera.scale.set(.70+.30*lift,Math.max(.001,lift),.70+.30*lift);
      crater.position.y=1.49*lift;
      crater.scale.setScalar(.63+lift*.37);
      core.opacity=lift*(.73+.22*Math.sin(p*43)**2);
    });
    for (let i=0;i<6;i++) {
      const a=i*Math.PI/3;
      const jet=new T.CatmullRomCurve3([
        new T.Vector3(0,.0,0),new T.Vector3(Math.cos(a)*.15,.85,Math.sin(a)*.15),
        new T.Vector3(Math.cos(a)*.43,1.65+i%3*.28,Math.sin(a)*.43),
        new T.Vector3(Math.cos(a)*1.05,1.13+i%2*.18,Math.sin(a)*1.05)
      ]);
      const fountain=this.mesh(new T.TubeGeometry(jet,28,.065+i%3*.017,7),melt,0,1.51,-.42);
      fountain.name='Lava fountain';
      this.actions.push(p=>{
        const lift=smoothstep(p,.13+i*.016,.29+i*.016)*(1-smoothstep(p,.56+i*.017,.90+i*.012));
        fountain.scale.set(.48+lift*.57,Math.max(.001,lift),.48+lift*.57);
        fountain.rotation.y=p*.76+Math.sin(p*27+i)*.14;
      });
      if (i===5) continue;
      const channel=new T.CatmullRomCurve3([
        new T.Vector3(Math.cos(a)*.34,1.60,Math.sin(a)*.34),new T.Vector3(Math.cos(a+.11)*.66,1.40,Math.sin(a+.11)*.66),
        new T.Vector3(Math.cos(a-.16)*1.14,.89,Math.sin(a-.16)*1.14),new T.Vector3(Math.cos(a+.08)*1.53,.51,Math.sin(a+.08)*1.53),
        new T.Vector3(Math.cos(a)*2.13,.069,Math.sin(a)*2.13)
      ]);
      const run=new T.TubeGeometry(channel,26,.093,8);
      const streak=this.mesh(run,melt,0,.014,-.42);
      streak.name='Lava down the volcano';
      this.actions.push(p=>run.setDrawRange(0,Math.floor(smoothstep(p,.19+i*.019,.61+i*.037)*26)*8*6));
    }
    const molten=this.shader(item.color,this.phase,`
      vec2 uv=vec2(coord.x,coord.y);
      float edge=abs(uv.x-.5)*2.;
      float front=phase*1.86-.12*edge+.031*sin(uv.x*42.+uv.y*31.);
      float flow=smoothstep(uv.y-.05,uv.y+.06,front);
      float bank=1.-smoothstep(.77,.995,edge+.09*sin(uv.y*38.+sin(uv.y*57.)));
      float cooling=smoothstep(.62,1.,phase);
      float vein=abs(sin(uv.x*25.+uv.y*44.-phase*34.+sin(uv.y*36.-phase*23.)*2.7));
      float cracks=pow(1.-vein,8.);
      float wash=.5+.5*cos(uv.y*41.-phase*39.+uv.x*8.);
      float ember=pow(max(0.,1.-abs(uv.y-front+.037)*16.),5.);
      vec3 crust=mix(vec3(.065,.021,.023),vec3(.25,.022,.007),wash);
      vec3 heat=mix(vec3(.96,.12,.009),vec3(1.,.77,.24),cracks*.66+ember*.33);
      vec3 color=mix(crust,heat,clamp(.27+cracks*.65+ember*.66-cooling*.49,0.,1.));
      gl_FragColor=vec4(color,flow*bank*(1.-smoothstep(.81,1.,phase))*(.83+cracks*.17));
    `);
    for (const [index,[start,end,length,width]] of [[0,.30,10,1.01],[-.71,-3.92,8.65,.76],[.72,4.16,8.15,.78],[-1.52,-5.28,5.1,.55],[1.54,5.08,5.3,.60]].entries()) {
      const geometry=new T.PlaneGeometry(1,1,8,48);
      const {position,uv}=geometry.attributes;
      for (let i=0;i<position.count;i++) {
        const t=uv.getY(i),s=uv.getX(i)*2-1;
        const channel=T.MathUtils.lerp(start,end,t)+Math.sin(t*9+index)*.47*t;
        const span=width*(.76+.23*Math.sin(t*Math.PI)+.26*Math.sin(t*19+index))*(1-.84*t**7);
        position.setXYZ(i,channel+s*span,.022+Math.cos(s*1.38)*.024+Math.sin(t*31+index)*.006,-t*length+.12*index);
      }
      geometry.computeVertexNormals();
      const stream=this.mesh(geometry,molten);
      stream.name='Cooling lava channel';
    }
    for (let i=0;i<5;i++) {
      const ink=new T.MeshBasicMaterial({color:i%2 ? 0xffac38 : 0xff6b1b,transparent:true,depthWrite:false,toneMapped:false,
        blending:T.AdditiveBlending});
      const ring=this.mesh(new T.TorusGeometry(.93,.042,7,70),ink,0,.10,-.41);
      ring.name='Rising thermal ring';
      this.actions.push(p=>{
        const u=T.MathUtils.clamp((p-i*.09)*1.58,0,1);
        ring.position.set(Math.sin(u*3.1+i)*.18,.08+u*4.5,-.41-1.23*u);
        ring.rotation.set(-Math.PI/2+Math.sin(u*6+i)*.17,Math.cos(u*3+i)*.13,0);
        ring.scale.setScalar(.42+u*2.35);
        ink.opacity=T.MathUtils.smoothstep(u,0,.13)*(1-T.MathUtils.smoothstep(u,.40,1))*.88;
      });
    }
    this.sparkPoints(82,.057,0xffa44d,(out,i,p,t)=>{
      const life=(t*1.19+i*.618)%1,d=Math.min(p*1.6,.96)*((i%25)/24);
      const x=(i%5-2)*d*1.78+Math.sin(i*2.39+t*2.2)*.47;
      out.setXYZ(i,x,.06+Math.sin(life*Math.PI)*(.38+i%7*.15)*(1-p*.58),-d*(i%5===2 ? 9.1 : 6.1));
    });
  }
  frost(item) {
    const T=window.THREE;
    const crystal=this.shader(item.color,this.phase,`
      float facet=.24+.76*abs(dot(normalize(n),normalize(vec3(.45,.81,.36))));
      vec3 white=mix(tint,vec3(.93,1.,1.),rim*.79+facet*.17);
      gl_FragColor=vec4(white,(facet*.54+rim*.43)*min(1.,(1.-phase)*2.8));
    `);
    for (let i=0;i<16;i++) {
      const spike=this.mesh(new T.ConeGeometry(.34+i%3*.095,1.9+i%5*.28,5),crystal);
      const x=(i%8-3.5)*.87,z=i<8 ? -.44 : .63;
      this.actions.push((p,t)=>{
        const freeze=Math.min(1,p*6.4), breakOff=Math.max(0,p-.34);
        spike.position.set(x+Math.sign(x)*breakOff*4.2,freeze*.93+breakOff*2.4,z-breakOff*(2.4+i%5*.45));
        spike.scale.set(freeze*(1-breakOff),freeze*(1-breakOff*.7),freeze*(1-breakOff));
        spike.rotation.set(breakOff*(3+i%3),i*.74,(i%4-1.5)*.18+breakOff*i*.83);
      });
    }
    this.chunks(51,new T.OctahedronGeometry(.24),this.surface(0xc5f2ff),(object,i,p,t)=>{
      const a=i*2.399963, flight=Math.max(0,(p-.30))*7.4;
      object.position.set(Math.cos(a)*flight*(.51+i%4*.22),.15+Math.max(0,Math.sin(flight*.7))*((i%9)*.28+.4),
        -.2+Math.sin(a)*flight);
      object.rotation.set(t*i*.7,i+t*3,t*2);
      object.scale.setScalar(p<.30 ? .0001 : .55+i%7*.18);
    });
    this.sparkPoints(95,.095,0xe7fdff,(out,i,p)=>{
      const a=i*2.399963, r=p*(2+i%9*.53);
      out.setXYZ(i,Math.cos(a)*r,.15+Math.sin(Math.PI*p)*(.33+i%7*.29),Math.sin(a)*r);
    });
  }
  stadium(item) {
    const T=window.THREE;
    const stadium=this.surface(item.color,.79);
    for (let i=0;i<5;i++) {
      const ring=this.mesh(new T.TorusGeometry(1,.039,8,6),stadium,0,.1,-.35,-Math.PI/2);
      this.actions.push(p=>{
        const wave=Math.max(0,p-i*.071);
        ring.scale.setScalar(.12+wave*6.9);
        ring.position.y=.04+Math.sin(wave*Math.PI)*i*.21;
        stadium.opacity=(1-p)*.79;
      });
    }
    for (let i=0;i<6;i++) {
      const light=this.mesh(new T.ConeGeometry(.28,2.2,6,1,true),this.surface(item.accent ?? item.color,.3),i%2 ? 2.65 : -2.65,1.2,(i-2.5)*.46);
      this.actions.push(p=>{light.scale.y=Math.sin(Math.PI*p+.04)*2.1;light.material.opacity=(1-p)*.57;});
    }
  }
  canopy(item,arena) {
    const T=window.THREE,{smoothstep,lerp}=T.MathUtils;
    const bark=new T.MeshStandardMaterial({color:0x795032,roughness:.93,transparent:true,depthWrite:false});
    bark.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 barkUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nbarkUV=uv;');
      shader.fragmentShader='varying vec2 barkUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float grain=sin(barkUV.y*68.+sin(barkUV.x*34.)*.48+sin(barkUV.x*103.)*.18);
        float moss=pow(.5+.5*sin(barkUV.x*21.+barkUV.y*13.),6.);
        diffuseColor.rgb=mix(diffuseColor.rgb*(.75+grain*.17),vec3(.078,.135,.039),moss*.56);
      `);
    };
    bark.customProgramCacheKey=()=> 'evo-overgrowth-root';
    const plants=[];
    for (const [i,[start,end,length]] of [[-.45,-4.9,6.4],[.36,4.9,6.8],[0,-.78,9.5],[-1.8,-6.1,2.9],[1.8,6.1,3.7],[-.6,-3.08,8.0],[.64,3.35,8.3]].entries()) {
      const curl=i%2 ? -.49 : .49;
      const path=new T.CatmullRomCurve3([
        new T.Vector3(start,-.08,.55),new T.Vector3(lerp(start,end,.22),.36,-length*.21),
        new T.Vector3(lerp(start,end,.54)+curl,.22,-length*.49),
        new T.Vector3(lerp(start,end,.79)-curl,.32,-length*.77),new T.Vector3(end,-.16,-length)
      ]);
      const segments=32,sides=8,geometry=new T.TubeGeometry(path,segments,.30,sides);
      const pos=geometry.attributes.position,q=new T.Vector3();
      for (let j=0;j<=segments;j++) {
        const t=j/segments, center=path.getPointAt(t);
        const radius=.88-.74*t+.16*Math.sin(i+j*.79)**2;
        for (let k=0;k<=sides;k++) {
          const index=j*(sides+1)+k;
          q.fromBufferAttribute(pos,index).lerp(center,1-radius);
          pos.setXYZ(index,q.x,q.y,q.z);
        }
      }
      geometry.computeVertexNormals();
      const root=this.mesh(geometry,bark);
      root.name='Growing goal root';
      this.actions.push(p=>{
        const reach=smoothstep(p,i*.021,.41+i*.018);
        geometry.setDrawRange(0,Math.floor(reach*segments)*sides*6);
        bark.opacity=1-smoothstep(p,.74,1);
      });
      for (const along of [.20,.37,.56,.73,.91]) {
        const anchor=path.getPointAt(along);
        const sign=(i+Math.round(along*10))%2 ? 1 : -1;
        plants.push({x:anchor.x+sign*.31,z:anchor.z-.12,delay:along*.37+i*.023,scale:.56+((i*11+along*101)%7)*.12,sign});
      }
    }
    const leaf=new T.BufferGeometry();
    leaf.setAttribute('position',new T.Float32BufferAttribute([
      0,0,0, -.28,.18,.32, 0,.31,.47, .28,.18,.32, -.18,.10,.65, .18,.10,.65, 0,.03,1.04
    ],3));
    leaf.setIndex([0,1,2,0,2,3,1,4,2,2,5,3,2,4,6,2,6,5]);
    leaf.computeVertexNormals();
    const vineLeaves=[];
    const vineInk=new T.MeshStandardMaterial({color:0x416629,emissive:0x1f3a15,emissiveIntensity:.42,
      roughness:.86,transparent:true,depthWrite:false});
    const goalSign=this.root.position.z < -5 ? -1 : 1;
    const wallZ=arena ? arena.halfLength+.1-Math.abs(this.root.position.z)-.13 : .48;
    const goalWidth=arena?.goalHalfWidth ?? 2.35;
    const offset=this.root.position.x*goalSign;
    const vineSegments=30,vineSides=6;
    for (const side of [-1,1]) for (let i=0;i<4;i++) {
      const hook=side*(goalWidth+.22+i*.80)-offset;
      const path=new T.CatmullRomCurve3([
        new T.Vector3(hook-side*.60,.035,wallZ-.86),
        new T.Vector3(hook,.63,wallZ-.065),
        new T.Vector3(hook+side*.42,1.58,wallZ-.085),
        new T.Vector3(hook-side*.32,2.71,wallZ-.19),
        new T.Vector3(hook+side*.31,3.61+i*.19,wallZ-.085),
        new T.Vector3(hook-side*.78,4.66-i*.14,wallZ-.085)
      ]);
      const geometry=new T.TubeGeometry(path,vineSegments,.065-i*.008,vineSides);
      const vine=this.mesh(geometry,vineInk);
      vine.name='Wall-climbing goal vine';
      this.actions.push(p=>{
        const reach=smoothstep(p,.14+i*.04,.55+i*.047);
        geometry.setDrawRange(0,Math.floor(reach*vineSegments)*vineSides*6);
        vineInk.opacity=1-smoothstep(p,.79,1);
      });
      for (const along of [.26,.39,.52,.64,.76,.88,.97]) {
        vineLeaves.push({point:path.getPointAt(along),delay:.16+i*.041+along*.43});
      }
    }
    this.chunks(vineLeaves.length,leaf,this.surface(0x70be52),(object,i,p,t)=>{
      const {point,delay}=vineLeaves[i],side=i%2 ? -1 : 1;
      const growth=smoothstep(p,delay,delay+.15)*(1-smoothstep(p,.87,1));
      object.position.copy(point);
      object.rotation.set(-1.08+Math.sin(t*3.1+i)*.18,side*1.02,-side*.59);
      object.scale.setScalar(Math.max(.0001,growth*(.31+i%4*.076)));
    });
    this.chunks(plants.length*5,leaf,this.surface(0x55ae55),(object,i,p,t)=>{
      const branch=i%5,plant=plants[Math.floor(i/5)];
      const growth=smoothstep(p,.15+plant.delay,.44+plant.delay*.75)*(1-smoothstep(p,.86,1));
      object.position.set(plant.x,.016+growth*branch*.115,plant.z);
      object.rotation.set(-.79-branch*.18+Math.sin(t*3+i)*.12,branch*2.39996+plant.sign*.80,.052*plant.sign);
      object.scale.setScalar(Math.max(.0001,growth*plant.scale*(1-.071*branch)));
    });
    this.chunks(plants.length,new T.CylinderGeometry(.031,.088,1,6),this.surface(0x3b6238),
      (object,i,p,t)=>{
        const plant=plants[i],growth=smoothstep(p,.14+plant.delay,.43+plant.delay*.75)*(1-smoothstep(p,.86,1));
        const tall=Math.max(.0001,growth*plant.scale*.71);
        object.position.set(plant.x,tall*.46,plant.z);
        object.rotation.set(.12*Math.sin(t*3+i),0,plant.sign*.18);
        object.scale.set(growth,tall,growth);
      });
    this.sparkPoints(71,.067,0xf7dd8a,(out,i,p,t)=>{
      const plant=plants[i%plants.length],h=Math.max(0,p-.22-plant.delay);
      out.setXYZ(i,plant.x+Math.sin(i*4+t*2.1)*h,.035+h*(1.7+i%5*.37),plant.z+Math.cos(i*4+t)*h);
    });
  }
  evoGrid(item) {
    const T=window.THREE,{smoothstep}=T.MathUtils;
    const field=this.shader(item.color,this.phase,`
      vec2 tile=abs(fract(coord*vec2(12.,18.))-.5);
      vec2 grid=1.-smoothstep(vec2(.006),vec2(.034),abs(tile-.5));
      float crest=exp(-46.*abs(coord.y-phase*1.29+.025*sin(coord.x*15.)));
      float body=(1.-smoothstep(.08,.43,abs(coord.y-phase*1.29+.06)))*(1.-smoothstep(.42,.50,abs(coord.x-.5)));
      float shine=crest*.88+max(grid.x,grid.y)*.57;
      gl_FragColor=vec4(mix(tint,vec3(.84,.97,1.),crest),body*shine*(1.-smoothstep(.72,1.,phase)));
    `);
    const floor=this.mesh(new T.PlaneGeometry(9.3,10.6),field,0,.025,-4.7);
    floor.rotation.x=-Math.PI/2;
    const gate=new T.Group();
    this.root.add(gate);
    const edge=new T.MeshBasicMaterial({color:0x00a8ff,transparent:true,depthWrite:false,toneMapped:false,
      blending:T.AdditiveBlending});
    const fill=edge.clone();
    fill.color.setHex(0xe8f9ff);
    const createBar=(material,w,h,d,x,y,z)=>{
      const bar=new T.Mesh(new T.BoxGeometry(w,h,d),material);
      bar.position.set(x,y,z);
      gate.add(bar);
    };
    for (const side of [-1,1]) {
      createBar(fill,.067,2.16,.051,side*2.77,1.55,0);
      createBar(edge,.11,2.13,.075,side*2.98,1.60,0);
      for (let i=0;i<4;i++) createBar(edge,.22,.035,.051,side*(2.98-i*.09),.62+i*.37,0);
    }
    createBar(fill,5.53,.047,.049,0,2.63,0);
    createBar(edge,5.98,.092,.10,0,2.79,0);
    this.actions.push((p,t)=>{
      gate.position.z=-.38-smoothstep(p,.13,.74)*7.25;
      gate.scale.set(1+p*.34,.31+smoothstep(p,0,.25)*.79,1);
      edge.opacity=Math.sin(Math.PI*Math.min(1,p*1.34))*.89;
      fill.opacity=edge.opacity*(.78+.15*Math.sin(t*11));
    });
    const glyph=new T.Shape();
    glyph.moveTo(-.60,-.30); glyph.lineTo(-.14,-.30); glyph.lineTo(.55,.50);
    glyph.lineTo(.11,.50); glyph.lineTo(-.05,.32); glyph.lineTo(-.37,.32); glyph.closePath();
    this.chunks(48,new T.ShapeGeometry(glyph),this.surface(0x61ccff),(object,i,p,t)=>{
      const x=(i%12)*.61-3.34,lane=Math.floor(i/12),age=Math.max(0,p-lane*.069);
      object.position.set(x*(1+age*.31),.11+Math.sin(age*Math.PI)*(.2+lane*.39),-age*8.8-lane*.44);
      object.rotation.set(-Math.PI/2+.36*Math.sin(t*2.4+i),0,Math.PI*.25*(i%6));
      object.scale.setScalar(Math.max(.0001,smoothstep(age,.02,.24)*(.32+(i%3)*.12)));
    });
  }
  ion(item) {
    const T=window.THREE;
    const material=this.surface(item.color);
    for (let i=0;i<7;i++) {
      const blade=this.mesh(new T.ConeGeometry(.20,2.3,4),material);
      this.actions.push(p=>{
        const a=i*2.399963;
        blade.position.set(Math.sin(a)*p*4.8,.6+p*(i%3+.4),Math.cos(a)*p*4.8);
        blade.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),blade.position.clone().normalize());
        blade.scale.setScalar(Math.sin(Math.PI*p)*1.54);
        material.opacity=1-p;
      });
    }
  }
  orbital(item) {
    const T=window.THREE;
    const material=this.surface(item.color);
    for (let i=0;i<4;i++) {
      const halo=this.mesh(new T.TorusGeometry(1,.055,8,40),material);
      this.actions.push((p,t)=>{
        halo.rotation.set(t*1.7+i, i*.61+t*1.8,t*2.3);
        halo.position.y=1.25+Math.sin(Math.PI*p)*(i+1)*.48;
        halo.scale.setScalar(p*(3.4+i*.42));
        material.opacity=1-p;
      });
    }
  }
  step(dt) {
    if (!this.root.visible) return;
    this.age+=dt;
    if (this.age>=this.duration) { this.clear(); return; }
    const p=this.age/this.duration;
    this.phase.value=p;
    for (const animate of this.actions) animate(p,this.age);
  }
}

class TrailSignature {
  constructor(scene) {
    const T=window.THREE;
    this.clock=0;
    this.dummy=new T.Object3D();
    const lineGeometry=new T.BufferGeometry();
    lineGeometry.setAttribute('position',new T.BufferAttribute(new Float32Array(240*3),3).setUsage(T.DynamicDrawUsage));
    this.beams=new T.LineSegments(lineGeometry,new T.LineBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    this.beams.frustumCulled=false;
    this.lightning=this.lightningMesh();
    this.arcPath=Array.from({length:24},()=>new T.Vector3());
    this.arcBranch=Array.from({length:4},()=>new T.Vector3());
    this.arcAxis=new T.Vector3();
    this.arcNormal=new T.Vector3();
    this.arcCross=new T.Vector3();
    this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const blocks=new T.InstancedMesh(new T.BoxGeometry(.118,.118,.118),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,depthWrite:false}),52);
    const flakes=new T.InstancedMesh(new T.OctahedronGeometry(.14),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.83,depthWrite:false}),52);
    const pulses=new T.InstancedMesh(new T.TorusGeometry(.13,.025,6,12),new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false}),52);
    const leaf=new T.Shape();
    leaf.moveTo(0,0);leaf.quadraticCurveTo(.19,.07,.11,.23);leaf.quadraticCurveTo(-.08,.19,0,0);
    const leaves=new T.InstancedMesh(new T.ShapeGeometry(leaf),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:true,depthWrite:false}),52);
    this.meshes={laser:blocks,mist:flakes,pollen:leaves,pulse:pulses};
    for (const item of Object.values(this.meshes)) {
      item.instanceMatrix.setUsage(T.DynamicDrawUsage);
      item.frustumCulled=false;
      scene.add(item);
    }
    const vapor=new T.BufferGeometry();
    vapor.setAttribute('position',new T.BufferAttribute(new Float32Array(72*3),3).setUsage(T.DynamicDrawUsage));
    this.smoke=new T.Points(vapor,new T.ShaderMaterial({
      uniforms:{fade:{value:0},tint:{value:new T.Color(0xffffff)},spread:{value:1}},
      vertexShader:`uniform float spread;void main(){vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=clamp(spread*97./-p.z,2.,38.);gl_Position=projectionMatrix*p;}`,
      fragmentShader:`uniform vec3 tint;uniform float fade;void main(){float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(tint,exp(-r*r*7.)*(1.-smoothstep(.4,1.,r))*fade);
        #include <encodings_fragment>
      }`,transparent:true,depthWrite:false
    }));
    this.smoke.frustumCulled=false;
    scene.add(this.beams,this.smoke,this.lightning);
    this.clear();
  }
  clear() {
    this.beams.visible=this.smoke.visible=this.lightning.visible=false;
    for (const item of Object.values(this.meshes)) item.visible=false;
  }
  step(dt,style,tint,samples,count,fade) {
    this.clear();
    this.clock+=dt;
    if (count<2 || fade<=0) return;
    if (style==='lightning') {
      this.drawLightning(samples,count,tint,fade);
      return;
    }
    if (style==='laser' || style==='split' || style==='track') {
      const position=this.beams.geometry.attributes.position;
      let k=0;
      for (let i=0;i<count-1;i++) {
        const a=samples[i], b=samples[i+1], dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
        for (const drift of [-.073,.073]) {
          position.setXYZ(k++,a.x+dz/len*drift,a.y+.075,a.z-dx/len*drift);
          position.setXYZ(k++,b.x+dz/len*drift,b.y+.075,b.z-dx/len*drift);
        }
      }
      position.needsUpdate=true;
      this.beams.geometry.setDrawRange(0,k);
      this.beams.material.color.setHex(tint);
      this.beams.material.opacity=fade*.84;
      this.beams.visible = true;
    }
    const bits=this.meshes[style];
    if (bits) {
      const dummy=this.dummy;
      const n=Math.min(52,count*2);
      for (let i=0;i<n;i++) {
        const j=Math.floor(i/2), a=samples[j], life=j/count, twirl=i*2.39+this.clock*(style==='laser' ? 5 : 2);
        const reach=(.055+life*.51)*(style==='laser' ? .60 : 1);
        dummy.position.set(a.x+Math.cos(twirl)*reach,Math.max(.04,a.y+.08+Math.sin(twirl)*reach-life*life*.31),a.z+Math.sin(twirl)*reach);
        dummy.rotation.set(twirl,twirl*.44,-twirl*.71);
        dummy.scale.setScalar((1-life)*(.42+(i%3)*.29)*(style==='pulse' ? .25+Math.cos(twirl*.74)**2 : 1));
        dummy.updateMatrix();
        bits.setMatrixAt(i,dummy.matrix);
      }
      bits.count=n;
      bits.instanceMatrix.needsUpdate=true;
      bits.material.color.setHex(style==='mist' ? 0xe0f7ff : tint);
      bits.material.opacity=fade*.83;
      bits.visible=true;
    }
    if (['mist','ember','comet','water'].includes(style)) {
      const position=this.smoke.geometry.attributes.position;
      const n=Math.min(position.count,count*3);
      for (let i=0;i<n;i++) {
        const j=Math.floor(i/3), point=samples[j], life=j/count, swirl=i*2.39+this.clock*4;
        const reach=life*(style==='water' ? .32 : .72);
        position.setXYZ(i,point.x+Math.sin(swirl)*reach,
          Math.max(.03,point.y+Math.cos(swirl)*reach+life*(style==='water' ? -.31 : .24)),point.z+Math.cos(swirl)*reach);
      }
      position.needsUpdate=true;
      this.smoke.geometry.setDrawRange(0,n);
      this.smoke.material.uniforms.tint.value.setHex(style==='ember' ? 0xff6b36 : tint);
      this.smoke.material.uniforms.fade.value=fade*(style==='water' ? .36 : .45);
      this.smoke.material.uniforms.spread.value=style==='water' ? .56 : 2.4;
      this.smoke.visible=true;
    }
  }

  lightningMesh() {
    const T=window.THREE,geo=new T.BufferGeometry(),verts=120*12;
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(verts*3),3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('arcData',new T.BufferAttribute(new Float32Array(verts*2),2).setUsage(T.DynamicDrawUsage));
    const material=new T.ShaderMaterial({
      uniforms:{tint:{value:new T.Color()},gain:{value:1}},
      vertexShader:`attribute vec2 arcData;varying vec2 arc;void main(){
        arc=arcData;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform vec3 tint;uniform float gain;varying vec2 arc;
        void main(){float edge=abs(arc.x);float core=1.-smoothstep(.025,.31,edge);
          float glow=pow(1.-smoothstep(.02,1.,edge),1.7);
          gl_FragColor=vec4(mix(tint*.77,vec3(.79,.94,1.),core),gain*arc.y*(glow*.49+core*.83));
          #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false
    });
    const mesh=new T.Mesh(geo,material);
    mesh.name='Forked EVO Lightning';
    mesh.frustumCulled=false;
    return mesh;
  }

  arcSegment(a,b,startWidth,endWidth,startLight,endLight) {
    const {position,arcData}=this.lightning.geometry.attributes;
    const {arcAxis:axis,arcNormal:normal,arcCross:cross}=this;
    axis.copy(b).sub(a).normalize();
    normal.set(axis.z,0,-axis.x);
    if (normal.lengthSq()<.001) normal.set(1,0,0);
    normal.normalize();
    cross.crossVectors(axis,normal);
    const write=(point,offset,width,light,side)=>{
      const i=this.arcVertex++;
      position.setXYZ(i,point.x+offset.x*width*side,point.y+offset.y*width*side,point.z+offset.z*width*side);
      arcData.setXY(i,side,light);
    };
    for (const offset of [normal,cross]) {
      write(a,offset,startWidth,startLight,-1); write(a,offset,startWidth,startLight,1);
      write(b,offset,endWidth,endLight,-1); write(b,offset,endWidth,endLight,-1);
      write(a,offset,startWidth,startLight,1); write(b,offset,endWidth,endLight,1);
    }
  }

  drawLightning(samples,count,tint,fade) {
    const {lerp,smoothstep}=window.THREE.MathUtils;
    const phase=this.reduced ? 0 : this.clock*17;
    const epoch=Math.floor(phase),blend=smoothstep(phase-epoch,0,1);
    const {arcPath:path,arcBranch:branch}=this;
    this.arcVertex=0;
    for (let rail=0;rail<3;rail++) {
      for (let i=0;i<count;i++) {
        const a=samples[Math.max(0,i-1)],b=samples[Math.min(count-1,i+1)];
        const dx=a.x-b.x,dz=a.z-b.z,len=Math.hypot(dx,dz)||1,tail=1-i/count;
        const seed=i*57.41+rail*23.01;
        const jitter=lerp(Math.sin(seed+epoch*4.74),Math.sin(seed+(epoch+1)*4.74),blend);
        const sway=(Math.sin(i*.94+rail*2.095)*.17+jitter*.20)*tail*Math.min(1,.28+i*.27);
        const flick=(.09*Math.cos(i*2.85+phase*.23+rail)+jitter*.13)*tail;
        const point=samples[i];
        path[i].set(point.x+dz/len*sway,Math.max(.036,point.y+.075+flick),point.z-dx/len*sway);
      }
      for (let i=0;i<count-1;i++) {
        const life=1-i/count,tail=life-1/count,w=rail===0 ? .065 : .045;
        this.arcSegment(path[i],path[i+1],w*(.26+life),w*(.26+tail),life,tail);
      }
      if (rail>0) continue;
      for (let i=2;i<count-2;i+=4) {
        const a=path[i],b=path[i+1],dx=a.x-b.x,dz=a.z-b.z,len=Math.hypot(dx,dz)||1;
        const tail=1-i/count,side=i%8===2 ? -1 : 1;
        const reach=side*(.21+tail*.28)*(.67+.33*Math.cos(i+phase*.37)**2);
        branch[0].copy(a);
        for (let j=1;j<branch.length;j++) {
          const t=j/3,kink=j===2 ? .91 : t;
          branch[j].lerpVectors(a,path[Math.min(count-1,i+2)],t);
          branch[j].x+=dz/len*reach*kink;
          branch[j].z-=dx/len*reach*kink;
          branch[j].y+=t*(.16+tail*.24)+(j===1 ? .13 : 0);
          this.arcSegment(branch[j-1],branch[j],.040*(1-(j-1)*.24),.040*(1-j*.24),
            tail*(1-(j-1)/3),tail*(1-j/3));
        }
      }
    }
    const mesh=this.lightning;
    mesh.geometry.setDrawRange(0,this.arcVertex);
    mesh.geometry.attributes.position.needsUpdate=mesh.geometry.attributes.arcData.needsUpdate=true;
    mesh.material.uniforms.tint.value.setHex(tint);
    mesh.material.uniforms.gain.value=fade*(this.reduced ? .6 : .91);
    mesh.visible=this.arcVertex>0;
  }
}

class HeatCheckBow {
  constructor(scene) {
    const T=window.THREE;
    this.root=new T.Group();
    this.root.name='Heat Check · energy bow';
    scene.add(this.root);
    this.flame=new T.MeshBasicMaterial({color:0xff691c,toneMapped:false,transparent:true,depthWrite:false});
    this.light=new T.MeshBasicMaterial({color:0xffecad,toneMapped:false,transparent:true,depthWrite:false});
    this.grip=new T.Vector3();
    this.draw=new T.Vector3();
    this.target=new T.Vector3();
    this.direction=new T.Vector3();
    this.up=new T.Vector3(0,1,0);
    this.tip=new T.Vector3();
    const curve=new T.CatmullRomCurve3([-.56,-.49,-.32,0,.32,.49,.56].map(y=>
      new T.Vector3(0,y,.015-.61*y*y+.055*Number(Math.abs(y)>.54))));
    this.arc=new T.Mesh(new T.TubeGeometry(curve,32,.019,7,false),this.flame);
    this.root.add(this.arc);
    this.strings=[-1,1].map(()=>{
      const line=new T.Mesh(new T.CylinderGeometry(.005,.005,1,5),this.light);
      this.root.add(line);
      return line;
    });
    this.arrow=new T.Group();
    this.root.add(this.arrow);
    const shaft=new T.Mesh(new T.CylinderGeometry(.011,.008,1,6),this.light);
    shaft.rotation.x=Math.PI/2;
    shaft.position.z=-.5;
    const head=new T.Mesh(new T.ConeGeometry(.046,.105,5),this.flame);
    head.rotation.x=Math.PI/2;
    this.arrow.add(shaft,head);
  }

  step(t,visual,yaw,rival) {
    const {smoothstep,lerp}=window.THREE.MathUtils;
    const {release,impact}=HEAT_CHECK;
    this.root.visible=Boolean(visual) && t<impact+.24;
    if(!this.root.visible)return;
    const grip=visual.leftArm.userData.wrist.localToWorld(this.grip.set(0,-.045,.022));
    const draw=visual.rightArm.userData.wrist.localToWorld(this.draw.set(0,-.045,.022));
    const target=this.target;
    if(rival) target.copy(rival).setY(rival.y+1.28);
    else target.set(Math.sin(yaw),0,Math.cos(yaw)).multiplyScalar(1.3).add(grip);
    const snap=smoothstep(t,release,release+.075);
    this.flame.opacity=this.light.opacity=smoothstep(t,.12,.32)*(1-smoothstep(t,impact,impact+.24));
    this.arc.position.copy(grip);
    this.arc.rotation.y=yaw;
    this.arc.scale.y=.6+.4*smoothstep(t,.08,.4);
    this.arc.updateMatrixWorld();
    draw.lerp(this.arc.localToWorld(this.tip.set(0,0,-.12)),snap);
    this.strings.forEach((line,i)=>{
      const end=this.arc.localToWorld(this.tip.set(0,i ? .56 : -.56,-.121));
      line.position.lerpVectors(draw,end,.5);
      line.scale.y=end.distanceTo(draw);
      line.quaternion.setFromUnitVectors(this.up,end.sub(draw).normalize());
    });
    this.arrow.visible=t<impact;
    if(!this.arrow.visible)return;
    const flight=smoothstep(t,release,impact);
    this.arrow.position.lerpVectors(grip,target,flight);
    // Keep the tail nocked against the drawing hand until the string snaps.
    this.direction.subVectors(grip,draw).normalize().add(this.arrow.position).lerp(target,snap);
    this.arrow.lookAt(this.direction);
    this.arrow.translateZ(.06*(1-flight));
    this.arrow.scale.z=lerp(draw.distanceTo(grip)+.06,.47,snap);
  }
}

class CelebrationSignature {
  constructor(scene) {
    const T=window.THREE;
    this.rings=[0,1,2].map(()=>new T.Mesh(new T.TorusGeometry(1,.026,7,44),new T.MeshBasicMaterial({
      color:0xffffff,transparent:true,opacity:.7,depthWrite:false,blending:T.AdditiveBlending
    })));
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(94*3),3).setUsage(T.DynamicDrawUsage));
    this.spray=new T.Points(geometry,new T.PointsMaterial({color:0xffffff,size:.085,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    this.spray.frustumCulled=false;
    this.foam=new T.Mesh(new T.PlaneGeometry(1,1.58).rotateX(-Math.PI/2),new T.ShaderMaterial({
      uniforms:{age:{value:0},strength:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 coord;void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 coord;uniform float age,strength;void main(){
        vec2 p=coord;float ripple=abs(sin(p.y*88.-age*12.+p.x*9.));
        float chop=.046*sin(p.y*49.+age*9.)+.023*sin(p.y*96.-age*5.);
        float pair=min(abs(p.x-.32-chop),abs(p.x-.68+chop));
        float foam=pow(1.-smoothstep(.018,.115,pair),2.)*(.50+.50*ripple);
        float wash=(1.-smoothstep(.1,.48,abs(p.x-.5)))*.48;
        float ends=smoothstep(0.,.18,p.y)*(1.-smoothstep(.91,1.,p.y));
        vec3 flow=mix(vec3(.018,.046,.12),vec3(.01,.48,1.),.38+ripple*.42);
        gl_FragColor=vec4(mix(flow,vec3(.86,.98,1.),foam),strength*ends*(wash+foam*.71));
        #include <encodings_fragment>
      }`
    }));
    this.foam.name='Tidal knee slide wake';
    this.drops=Array.from({length:256},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,age:2,life:1,mist:false}));
    const waterGeometry=new T.BufferGeometry();
    waterGeometry.setAttribute('position',new T.BufferAttribute(new Float32Array(this.drops.length*3),3).setUsage(T.DynamicDrawUsage));
    waterGeometry.setAttribute('life',new T.BufferAttribute(new Float32Array(this.drops.length),1).setUsage(T.DynamicDrawUsage));
    waterGeometry.setAttribute('mist',new T.BufferAttribute(new Float32Array(this.drops.length),1).setUsage(T.DynamicDrawUsage));
    this.water=new T.Points(waterGeometry,new T.ShaderMaterial({
      uniforms:{},transparent:true,depthWrite:false,toneMapped:false,
      vertexShader:`attribute float life,mist; varying float a,haze;void main(){vec4 p=modelViewMatrix*vec4(position,1.);
        a=life; haze=mist; gl_PointSize=clamp(mix(31.+30.*a,92.+132.*(1.-a),mist)/max(1.,-p.z),2.,48.);
        gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying float a,haze;void main(){vec2 p=gl_PointCoord-.5;float r=length(p);
        float shape=1.-smoothstep(.13,.50,r);
        float glint=exp(-82.*dot(p+vec2(.09,.13),p+vec2(.09,.13)));
        vec3 drop=mix(vec3(.016,.44,1.),vec3(.88,.98,1.),.27+.73*glint);
        gl_FragColor=vec4(mix(drop,vec3(.70,.87,1.),haze),mix(shape*a*.91,shape*shape*a*.30,haze));
        #include <encodings_fragment>
      }`
    }));
    this.water.name='Tidal knee slide spray';
    this.water.frustumCulled=false;
    this.cold=new T.InstancedMesh(new T.OctahedronGeometry(.042),new T.MeshBasicMaterial({color:0xc3f2ff,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending}),20);
    this.cold.frustumCulled=false;
    this.cold.name='Cold frost crystals';
    const frostCloud=new T.BufferGeometry();
    frostCloud.setAttribute('position',new T.BufferAttribute(new Float32Array(42*3),3).setUsage(T.DynamicDrawUsage));
    frostCloud.setAttribute('mist',new T.BufferAttribute(new Float32Array(42*2),2).setUsage(T.DynamicDrawUsage));
    this.frostMist=new T.Points(frostCloud,new T.ShaderMaterial({
      uniforms:{},transparent:true,depthWrite:false,blending:T.NormalBlending,toneMapped:false,
      vertexShader:`attribute vec2 mist;varying float opacity;void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.); opacity=mist.x;
        gl_PointSize=clamp(mist.y/max(1.,-eye.z),2.,46.);gl_Position=projectionMatrix*eye;}`,
      fragmentShader:`varying float opacity;void main(){vec2 v=gl_PointCoord-.5;float r=dot(v,v)*4.;
        float veil=exp(-r*4.)*(1.-smoothstep(.39,1.,r));
        gl_FragColor=vec4(mix(vec3(.17,.66,1.),vec3(.90,.97,1.),veil),opacity*veil);
        #include <encodings_fragment>
      }`
    }));
    this.frostMist.frustumCulled=false;
    this.frostMist.name='Cold breath and foot mist';
    this.bow=new HeatCheckBow(scene);
    this.dummy=new T.Object3D();
    this.mouth=new T.Vector3();
    this.wakeStart=new T.Vector3();
    this.slideKnees=[new T.Vector3(),new T.Vector3()];
    this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    scene.add(...this.rings,this.spray,this.water,this.foam,this.cold,this.frostMist);
    this.clear();
  }
  start(pose,color,duration=pose===5 ? 2.5 : 2.3) {
    this.pose=pose;
    this.age=0;
    this.duration=duration;
    this.hasWake=false;
    this.emitClock=this.waterIndex=0;
    if (pose===5) for (const drop of this.drops) drop.age=2;
    for (const item of [...this.rings,this.spray]) item.material.color.setHex(color);
    this.spray.material.color.setHex(pose===5 ? 0x9feaff : color);
  }
  step(dt,position,yaw,rigOffset=0,visual,rival) {
    if (this.pose===null) return;
    this.age+=dt;
    const t=this.age;
    const {pose}=this;
    if (t>=this.duration) { this.clear(); return; }
    const cx=position.x+Math.sin(yaw)*rigOffset, cz=position.z+Math.cos(yaw)*rigOffset;
    if (pose===5) { this.splash(dt,yaw,cx,cz,visual); return; }
    if (pose===6) { this.chill(cx,cz,yaw,visual); return; }
    if (pose===8) { this.bow.step(t,visual,yaw,rival); return; }
    for (let i=0;i<this.rings.length;i++) {
      const ring=this.rings[i];
      ring.visible=pose!==5 && pose!==9 && t>i*.11;
      if (!ring.visible) continue;
      const age=Math.max(0,t-i*.11);
      const rise=pose===7;
      ring.position.set(cx,rise ? .12+Math.sin(Math.min(Math.PI,age*2.8))*i*.56 : .08,cz);
      ring.rotation.set(-Math.PI/2+(rise ? i*.36 : 0),0,t*.45);
      ring.scale.setScalar(.22+Math.min(age,1.12)*(pose===4 ? 2.92 : 1.7));
      ring.material.opacity=Math.max(0,.73-age*.59)*(1-t/2.3);
    }
    const points=this.spray.geometry.attributes.position;
    this.spray.visible=true;
    this.spray.position.set(cx,0,cz);
    this.spray.material.opacity=Math.max(0,.86-t*.37);
    this.spray.material.size=pose===9 ? .103 : .069;
    for (let i=0;i<points.count;i++) {
      const a=i*2.399963+t*(pose===9 ? .94 : 0), step=(i%12)/12;
      const r=(.24+t*(pose===4 ? 1.74 : 1.13))*(.43+step);
      const height=.07+Math.max(0,Math.sin(Math.min(Math.PI,t*1.5)))*step*(pose===9 ? 2.5 : 1.7);
      points.setXYZ(i,Math.cos(a)*r,height,Math.sin(a)*r);
    }
    points.needsUpdate=true;
  }

  splash(dt,yaw,x,z,visual) {
    const {lerp,smoothstep}=window.THREE.MathUtils;
    const sideX=Math.cos(yaw),sideZ=-Math.sin(yaw),frontX=Math.sin(yaw),frontZ=Math.cos(yaw);
    const water=this.water, {position:xyz,life:strength,mist}=water.geometry.attributes;
    const age=this.age;
    const glide=(1-smoothstep(age,.4,this.duration))*.54+.46;
    if (age<.14) return;
    const [left,right]=this.slideKnees;
    if (visual) {
      visual.leftLeg.userData.knee.getWorldPosition(left);
      visual.rightLeg.userData.knee.getWorldPosition(right);
    } else {
      left.set(x+sideX*.20,.08,z+sideZ*.20);
      right.set(x-sideX*.20,.08,z-sideZ*.20);
    }
    const centerX=(left.x+right.x)*.5, centerZ=(left.z+right.z)*.5;
    if (!this.hasWake) {
      this.wakeStart.set(centerX,0,centerZ);
      this.hasWake=true;
    }
    this.emitClock+=dt;
    const bursts=Math.min(3,Math.floor(this.emitClock/.024));
    this.emitClock%=.024;
    for (let burst=0;burst<bursts;burst++) {
      for (let i=0;i<(this.reduced ? 6 : 14);i++) {
        const n=this.waterIndex++,drop=this.drops[n%this.drops.length];
        const side=i%2 ? -1 : 1, knee=side>0 ? left : right;
        const random=.5+.5*Math.sin(n*13.41), width=side*(.025+random*.10);
        const spray=(1.15+random*2.95)*glide, trail=(.67+random*2.45)*glide;
        drop.mist=i%7===0 || i%7===1;
        drop.x=knee.x+sideX*width-frontX*.055;
        drop.z=knee.z+sideZ*width-frontZ*.055;
        drop.y=.04+random*.071;
        drop.vx=sideX*side*spray-frontX*trail;
        drop.vy=drop.mist ? .65+random*.42 : (.92+random*2.3)*glide;
        drop.vz=sideZ*side*spray-frontZ*trail;
        drop.age=burst*.024;
        drop.life=drop.mist ? .57+random*.42 : .34+random*.39;
      }
    }
    let visible=0;
    for (const drop of this.drops) {
      drop.age+=dt;
      if (drop.age>=drop.life) continue;
      const t=drop.age;
      xyz.setXYZ(visible,drop.x+drop.vx*t,Math.max(.028,drop.y+drop.vy*t-(drop.mist ? .66 : 4.4)*t*t),drop.z+drop.vz*t);
      mist.setX(visible,Number(drop.mist));
      strength.setX(visible++,Math.max(0,1-t/drop.life)**.8);
    }
    water.geometry.setDrawRange(0,visible);
    xyz.needsUpdate=strength.needsUpdate=mist.needsUpdate=true;
    water.visible=visible>0;
    const dx=centerX-this.wakeStart.x, dz=centerZ-this.wakeStart.z;
    const travel=Math.hypot(dx,dz);
    this.foam.visible=true;
    this.foam.position.set(lerp(this.wakeStart.x,centerX,.5),.049,lerp(this.wakeStart.z,centerZ,.5));
    this.foam.rotation.y=travel>.14 ? Math.atan2(dx,dz) : yaw;
    this.foam.scale.set(1.20,1,(travel+.55)/1.58);
    this.foam.material.uniforms.age.value=this.reduced ? 0 : age;
    this.foam.material.uniforms.strength.value=smoothstep(age,.14,.36)*.97;
  }

  chill(x,z,yaw,visual) {
    const age=this.age,t=this.reduced ? 0 : age;
    const {smoothstep}=window.THREE.MathUtils;
    const gain=smoothstep(age,.15,.42)*(1-smoothstep(age,1.63,2.30));
    const size=visual?.group.parent?.scale.x ?? 1;
    this.cold.visible=this.frostMist.visible=gain>.01;
    this.cold.material.opacity=gain*.58;
    const model=this.dummy;
    for (let i=0;i<this.cold.count;i++) {
      const phase=(t*.47+i*.618)%1, angle=i*2.39996+yaw+t*.57;
      const r=(.49+phase*.69)*size;
      model.position.set(x+Math.cos(angle)*r,(.08+(1-phase)*.46)*size,z+Math.sin(angle)*r);
      model.rotation.set(angle,phase*3.6,t*1.2);
      model.scale.set((.51+i%3*.19)*size,(1.02-phase*.59)*size,.62*size);
      model.updateMatrix(); this.cold.setMatrixAt(i,model.matrix);
    }
    this.cold.instanceMatrix.needsUpdate=true;
    const {position,mist}=this.frostMist.geometry.attributes;
    for (let i=0;i<26;i++) {
      const angle=i*2.39996+t*.72, radius=.32+(i%8)*.133;
      const drift=.13*Math.sin(t*2.2+i*.67);
      position.setXYZ(i,x+Math.cos(angle)*radius*size,.052+i%6*.035,
        z+Math.sin(angle)*(radius+drift)*size);
      mist.setXY(i,gain*(.135+i%3*.040),size*(68+i%7*10));
    }
    const frontX=Math.sin(yaw),frontZ=Math.cos(yaw);
    const mouth=visual ? visual.head.localToWorld(this.mouth.set(0,.042,.145)) :
      this.mouth.set(x+frontX*.13,1.39,z+frontZ*.13);
    for (let i=26;i<position.count;i++) {
      const p=Math.max(0,t-.53-(i-26)*.019),spread=.031+p*.18;
      const forward=(.026+p*.39)*size, side=(Math.sin(i*1.87)*spread+p*.27)*size;
      position.setXYZ(i,mouth.x+frontX*forward+frontZ*side,mouth.y+size*(p*.11+Math.sin(i*3.2)*spread),
        mouth.z+frontZ*forward-frontX*side);
      mist.setXY(i,gain*smoothstep(p,0,.11)*(1-smoothstep(p,.25,.79))*.34,size*(39+p*83));
    }
    position.needsUpdate=mist.needsUpdate=true;
  }
  clear() {
    this.pose=null;
    this.bow.root.visible=false;
    this.spray.geometry.setDrawRange(0,this.spray.geometry.attributes.position.count);
    for (const item of [...this.rings,this.spray,this.foam,this.water,this.cold,this.frostMist]) item.visible=false;
  }
}
