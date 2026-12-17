const EGOIST_BALL_BLUE = 0x168cff;

/* The skin group only carries art. Ball owns the collision radius and world rotation. */
class BallVisual {
  constructor(radius,parent) {
    const T=window.THREE;
    this.root=new T.Group();
    this.root.scale.setScalar(radius);
    parent.add(this.root);
    this.time={value:0};
    this.energy={value:0};
    this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.setSkin();
  }

  setSkin(item) {
    const builders={
      match:'matchBall',cyber:'cyberCore',tidal:'tidalOrb',magma:'magmaCore',snow:'snowball',
      egoist:'egoistBall',fern:'canopySeed'
    };
    const key=Object.hasOwn(builders,item?.skin) ? item.skin : 'match';
    if (this.key===key) return;
    const resources=new Set();
    this.root.traverse(object=>{
      if (object.geometry) resources.add(object.geometry);
      if (object.material) resources.add(object.material);
      if (object.isInstancedMesh) resources.add(object);
    });
    this.root.clear();
    for (const resource of resources) resource.dispose();
    this.key=key;
    this.root.name=`Ball skin ${key}`;
    this.animate=null;
    this.time.value=0;
    this.energy.value=0;
    this.extent=1;
    this[builders[key]]();
  }

  step(dt,speed=0,spin=0) {
    const {clamp,damp}=window.THREE.MathUtils;
    if (!this.reduced) this.time.value+=dt;
    const target=clamp((speed-5)/21+Math.abs(spin)/38,0,1);
    this.energy.value=damp(this.energy.value,target,10,dt);
    this.animate?.(this.time.value,this.energy.value);
  }

  material(color,roughness=.52,extras={}) {
    return new window.THREE.MeshStandardMaterial({color,roughness,...extras});
  }

  mesh(geometry,material,parent=this.root) {
    const mesh=new window.THREE.Mesh(geometry,material);
    mesh.castShadow=!material.transparent;
    parent.add(mesh);
    return mesh;
  }

  sphere(radius,material,parent=this.root) {
    return this.mesh(new window.THREE.SphereGeometry(radius,36,24),material,parent);
  }

  ring(radius,width,material,parent=this.root) {
    return this.mesh(new window.THREE.TorusGeometry(radius,width,7,42),material,parent);
  }

  shader(color,accent,fragment,options={}) {
    const T=window.THREE;
    return new T.ShaderMaterial({
      uniforms:{time:this.time,energy:this.energy,base:{value:new T.Color(color)},accent:{value:new T.Color(accent)}},
      vertexShader:`varying vec3 surface;varying vec3 n;varying vec3 eye;
        void main(){surface=position;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);
        eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`uniform float time;uniform float energy;uniform vec3 base;uniform vec3 accent;
        varying vec3 surface;varying vec3 n;varying vec3 eye;
        void main(){
          vec3 local=normalize(surface);vec3 N=normalize(n);vec3 viewer=normalize(eye);
          float rim=pow(1.-abs(dot(N,viewer)),2.3);
          float light=.43+.57*max(0.,dot(N,normalize(vec3(-.43,.66,.72))));
          ${fragment}
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,...options
    });
  }

  leather(color) {
    const cloth=this.material(color,.76,{metalness:0});
    cloth.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 leatherPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nleatherPoint=position;');
      shader.fragmentShader='varying vec3 leatherPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 texel=floor(leatherPoint*138.);
        float grain=fract(sin(dot(texel,vec3(17.12,43.76,83.91)))*43758.51);
        float scuff=pow(.5+.5*sin(leatherPoint.x*29.+leatherPoint.z*21.+sin(leatherPoint.y*15.)),14.);
        diffuseColor.rgb*=(.91+grain*.13-scuff*.084);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+scuff*.12+grain*.055,.59,1.);
      `);
    };
    cloth.customProgramCacheKey=()=> 'evo-tournament-leather';
    return cloth;
  }

  truncatedFaces() {
    const T=window.THREE, geometry=new T.IcosahedronGeometry(1,0), points=geometry.attributes.position;
    const axes=[], triangles=[];
    const point=new T.Vector3();
    for (let i=0;i<points.count;i++) {
      point.fromBufferAttribute(points,i);
      let axis=axes.find(candidate=>candidate.distanceToSquared(point)<1e-8);
      if (!axis) { axis=point.clone(); axes.push(axis); }
      if (i%3===0) triangles.push([]);
      triangles.at(-1).push(axis);
    }
    geometry.dispose();
    const cut=(a,b)=>a.clone().lerp(b,1/3).normalize();
    const pentagons=axes.map(axis=>{
      const u=new T.Vector3(0,1,0).cross(axis).normalize(), v=axis.clone().cross(u);
      const neighbors=[...new Set(triangles.filter(face=>face.includes(axis)).flat())].filter(p=>p!==axis);
      return neighbors.sort((a,b)=>Math.atan2(a.dot(v),a.dot(u))-Math.atan2(b.dot(v),b.dot(u))).map(b=>cut(axis,b));
    });
    const hexagons=triangles.map(([a,b,c])=>[cut(a,b),cut(b,a),cut(b,c),cut(c,b),cut(c,a),cut(a,c)]);
    return {pentagons,hexagons};
  }

  panels(faces,material,{radius=1,inset=.05,bend=2,smooth=true}={}) {
    const T=window.THREE, vertices=[];
    const emit=p=>vertices.push(...p.clone().normalize().multiplyScalar(radius).toArray());
    const triangle=(a,b,c,level)=>{
      if (!level) { emit(a);emit(b);emit(c);return; }
      const ab=a.clone().add(b).multiplyScalar(.5),bc=b.clone().add(c).multiplyScalar(.5),ca=c.clone().add(a).multiplyScalar(.5);
      triangle(a,ab,ca,level-1);triangle(ab,b,bc,level-1);
      triangle(ca,bc,c,level-1);triangle(ab,bc,ca,level-1);
    };
    for (const face of faces) {
      const center=face.reduce((sum,p)=>sum.add(p),new T.Vector3()).normalize();
      const rim=face.map(p=>p.clone().lerp(center,inset));
      for (let i=0;i<rim.length;i++) {
        const a=rim[i], b=rim[(i+1)%rim.length];
        const outward=a.clone().sub(center).cross(b.clone().sub(center)).dot(center)>0;
        triangle(center,outward ? a : b,outward ? b : a,bend);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    if (smooth) geometry.setAttribute('normal',new T.Float32BufferAttribute(vertices.map(value=>value/radius),3));
    else geometry.computeVertexNormals();
    return this.mesh(geometry,material);
  }

  threadLines(faces,material,stitch=false,radius=1.008) {
    const T=window.THREE, points=[];
    for (const face of faces) {
      const center=face.reduce((sum,p)=>sum.add(p),new T.Vector3()).normalize();
      for (let i=0;i<face.length;i++) {
        const a=face[i],b=face[(i+1)%face.length];
        for (let j=0;j<5;j++) {
          const p=a.clone().lerp(b,(j+(stitch ? .2 : 0))/5);
          const q=stitch ? p.clone().lerp(center,.075) : a.clone().lerp(b,(j+1)/5);
          points.push(...p.normalize().multiplyScalar(radius).toArray(),...q.normalize().multiplyScalar(radius).toArray());
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const line=new T.LineSegments(geometry,material);
    this.root.add(line);
  }

  axialPoint(latitude,longitude,radius=1) {
    return new window.THREE.Vector3(
      radius*Math.cos(latitude)*Math.cos(longitude),radius*Math.sin(latitude),
      radius*Math.cos(latitude)*Math.sin(longitude));
  }

  tube(points,radius,material,parent=this.root) {
    const T=window.THREE;
    return this.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(10,points.length*2),radius,6),material,parent);
  }

  motes(count,color,size,parent=this.root) {
    const T=window.THREE, positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',positions);
    const material=new T.ShaderMaterial({
      uniforms:{color:{value:new T.Color(color)},size:{value:size}},
      vertexShader:`uniform float size;void main(){vec4 p=modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp(size/max(.35,-p.z),1.,7.);gl_Position=projectionMatrix*p;}`,
      fragmentShader:`uniform vec3 color;void main(){float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(color,(1.-smoothstep(.06,1.,r))*.74);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,transparent:true,depthWrite:false,blending:T.AdditiveBlending
    });
    const points=new T.Points(geometry,material);
    points.frustumCulled=false;
    parent.add(points);
    return update=>{
      for (let i=0;i<count;i++) positions.setXYZ(i,...update(i).toArray());
      positions.needsUpdate=true;
    };
  }

  matchBall() {
    const T=window.THREE, {pentagons,hexagons}=this.truncatedFaces();
    this.sphere(.985,this.material(0x273144,.81));
    this.panels(hexagons,this.leather(0xf0f2ec),{inset:.036});
    this.panels(pentagons,this.leather(0x152235),{inset:.036});
    this.threadLines(pentagons,new T.LineBasicMaterial({color:0xb6a998,transparent:true,opacity:.54}),true);
  }

  cyberCore() {
    const T=window.THREE, {hexagons}=this.truncatedFaces();
    const plating=this.shader(0x121b29,0x00bfff,`
      float bus=pow(.5+.5*sin((local.x+local.y*1.9)*35.-time*4.),7.);
      gl_FragColor=vec4(base*light+accent*(rim*.30+bus*(.31+energy*.23)),1.);
    `);
    this.panels(hexagons.filter((_,i)=>i%3!==1),plating,{inset:.29,radius:.975,bend:1,smooth:false});
    const shell=this.shader(0x080e23,0x55dcff,`
      gl_FragColor=vec4(base+accent*rim*.32,.18+rim*.39);
    `,{transparent:true,depthWrite:false});
    this.mesh(new T.IcosahedronGeometry(1.01,3),shell);
    this.sphere(.54,this.shader(0x0e3157,0x42f7ff,`
      float core=.55+.45*sin(time*3.2+local.y*6.);
      gl_FragColor=vec4(base*light+accent*(.21+core*.39+energy*.28),1.);
    `));
    const loops=new T.Group();
    this.root.add(loops);
    const pulse=this.material(0x52cfff,.3,{emissive:0x00aaff,emissiveIntensity:1.5});
    this.ring(.73,.024,pulse,loops).rotation.x=Math.PI*.5;
    this.ring(.82,.017,pulse,loops).rotation.y=Math.PI*.5;
    this.ring(.67,.016,pulse,loops).rotation.set(.31,.44,0);
    const circuit=new T.LineBasicMaterial({color:0x47dcff,transparent:true,opacity:.56});
    this.threadLines(hexagons.filter((_,i)=>i%2===0),circuit,true,1.013);
    this.animate=(time,energy)=>{
      loops.rotation.set(time*.73,time*1.03,.24);
      circuit.opacity=.46+Math.sin(time*4.7)*.13+energy*.25;
      pulse.emissiveIntensity=1.25+energy*.60;
    };
    this.extent=1.02;
  }

  tidalOrb() {
    const T=window.THREE;
    const liquid=this.shader(0x0e6379,0x8cf6eb,`
      vec3 refracted=refract(-viewer,N,.74);
      vec3 flow=local+refracted*.37;
      float eddy=sin(flow.x*9.+sin(flow.z*11.-time*1.63)*1.61+time*1.06);
      float trough=sin(flow.y*12.+flow.z*5.-time*.94+eddy*.73);
      float caustic=pow(1.-min(1.,abs(eddy*.59+trough*.48)),9.);
      gl_FragColor=vec4(mix(base,accent,(.26+.22*eddy)*light+caustic*.56)+accent*rim*.25,1.);
    `);
    this.sphere(.89,liquid);
    const fin=this.material(0x8cc6d1,.31,{metalness:.62,emissive:0x1c6f79,emissiveIntensity:.24,side:T.DoubleSide});
    const blades=[],vertices=[];
    for (let i=0;i<5;i++) {
      const base=i*Math.PI*2/5;
      for (let j=0;j<21;j++) {
        const t=j/20, angle=base+t*.97, lat=-1.16+t*2.32, width=Math.sin(t*Math.PI)*.18;
        const heel=this.axialPoint(lat,angle-width*.7,.875);
        const tip=this.axialPoint(lat,angle+width, .91+width*.77);
        vertices.push(...heel.toArray(),...tip.toArray());
        if (j) { const p=j*2;blades.push(p-2+i*42,p+i*42,p-1+i*42,p-1+i*42,p+i*42,p+1+i*42); }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setIndex(blades);
    geometry.computeVertexNormals();
    this.mesh(geometry,fin);
    const beads=[], beadMaterial=this.material(0x8dfbf3,.21,{metalness:.12,emissive:0x2e9fa7,emissiveIntensity:.56});
    const beadGeo=new T.SphereGeometry(.036,9,7);
    for (let i=0;i<9;i++) beads.push(this.mesh(beadGeo,beadMaterial));
    this.animate=time=>beads.forEach((bead,i)=>{
      bead.position.copy(this.axialPoint(Math.sin(i*3.8+time*.76)*.63,i*2.39996+time*(.91+i*.03),1.015));
      bead.scale.setScalar(.72+.28*Math.sin(i+time*2.2)**2);
    });
    this.animate(0);
    this.extent=1.06;
  }

  magmaCore() {
    const T=window.THREE;
    const molten=this.shader(0x6b1305,0xff7d24,`
      float boil=.5+.5*sin(local.x*23.+local.y*17.+sin(local.z*18.+time*1.7)*1.6-time*2.1);
      gl_FragColor=vec4(base+accent*(.46+boil*.68+energy*.25),1.);
    `);
    this.sphere(.936,molten);
    const source=new T.IcosahedronGeometry(1,1), points=source.attributes.position;
    const basalt=this.material(0x272125,.85,{flatShading:true});
    const obsidian=this.material(0x17151b,.52,{metalness:.18,flatShading:true});
    const dark=[],bright=[];
    for (let i=0;i<points.count;i+=3) {
      const face=[0,1,2].map(offset=>new T.Vector3().fromBufferAttribute(points,i+offset));
      const cut=i%9===0 ? bright : dark;
      const center=face.reduce((sum,p)=>sum.add(p),new T.Vector3()).normalize();
      cut.push(face.map((p,j)=>p.lerp(center,.04+Math.abs(Math.sin(i*3.7+j))*.13)));
    }
    source.dispose();
    this.panels(dark,basalt,{inset:.045,radius:1.011,bend:0,smooth:false});
    this.panels(bright,obsidian,{inset:.025,radius:1.043,bend:0,smooth:false});
    const scatter=this.motes(14,0xff9138,15);
    this.animate=time=>scatter(i=>{
      const drift=(i*.61803+time*.46)%1;
      return this.axialPoint(.08+drift*1.21,i*2.39996+Math.sin(time+i)*.12,.94+drift*.17);
    });
    this.animate(0);
    this.extent=1.06;
  }

  snowball() {
    const T=window.THREE;
    const shell=new T.SphereGeometry(1,52,34);
    const points=shell.attributes.position;
    for (let i=0;i<points.count;i++) {
      const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
      const texture=Math.sin(x*23+z*18)*Math.cos(y*27-x*12);
      const packed=1+.017*Math.sin(x*9+y*11)*Math.cos(z*8-y*3)+texture*.013;
      points.setXYZ(i,x*packed,y*packed,z*packed);
    }
    shell.computeVertexNormals();
    const powder=this.shader(0xf3faff,0x87b6d9,`
      vec3 grit=local*87.;
      vec3 cell=floor(grit);
      float grain=fract(sin(dot(cell,vec3(19.31,55.89,73.71)))*43758.545);
      float relief=sin(local.x*31.+local.y*43.)*sin(local.z*27.-local.y*16.);
      float packed=.78+grain*.19+.09*relief;
      float speck=smoothstep(.88,.99,grain)*(1.-smoothstep(.12,.48,length(fract(grit)-.5)));
      vec3 sun=mix(accent,base,.60+light*.39)*packed*(.78+light*.24);
      gl_FragColor=vec4(sun+base*(speck*(.13+energy*.12)+rim*.066),1.);
    `);
    this.mesh(shell,powder);
    const chips=new T.InstancedMesh(new T.OctahedronGeometry(.052),this.material(0xe2f4ff,.76),36);
    const crystal=new T.Object3D();
    for (let i=0;i<chips.count;i++) {
      const lat=Math.asin(1-(i+.5)*2/chips.count);
      const azimuth=i*2.39996;
      crystal.position.copy(this.axialPoint(lat,azimuth,.99+(i%4)*.006));
      crystal.rotation.set(azimuth,lat,i*.75);
      crystal.scale.set(.78+(i%3)*.19,.52,.78);
      crystal.updateMatrix();
      chips.setMatrixAt(i,crystal.matrix);
    }
    this.root.add(chips);
    const frost=this.motes(23,0xdeefff,13);
    this.animate=(time,energy)=>frost(i=>{
      const life=(i*.471+time*(.38+energy*.35))%1;
      return this.axialPoint(Math.sin(i*2.31)*1.49,i*2.39996+time*.35,1.008+life*(.036+energy*.052));
    });
    this.animate(0);
    this.extent=1.07;
  }

  egoistBall() {
    const T=window.THREE, {pentagons,hexagons}=this.truncatedFaces();
    this.sphere(.979,this.material(0x080b13,.86));
    this.panels(pentagons,this.material(0x101521,.76),{inset:.19});
    this.panels(hexagons.filter((_,i)=>i%5<2),this.leather(0x122f66),{inset:.10});
    this.panels(hexagons.filter((_,i)=>i%5===2),this.leather(0x1554ac),{inset:.10});
    const rib=this.material(EGOIST_BALL_BLUE,.32,{metalness:.61,emissive:0x007bff,emissiveIntensity:.30});
    for (let side=0;side<4;side++) {
      const theta=side*Math.PI*.5;
      for (const direction of [-1,1]) {
        this.tube([this.axialPoint(direction*.29,theta-.21,1.004),this.axialPoint(direction*.18,theta-.08,1.025),
          this.axialPoint(0,theta+.086,1.018),this.axialPoint(-direction*.18,theta-.08,1.024)],.024,rib);
      }
    }
    const pulse=new T.LineBasicMaterial({color:0x238dff,transparent:true,opacity:.45});
    this.threadLines(pentagons,pulse,false,1.013);
    this.animate=(time,energy)=>{
      rib.emissiveIntensity=.24+energy*(.94+.27*Math.sin(time*8.5));
      pulse.opacity=.32+energy*.60;
    };
    this.extent=1.06;
  }

  canopySeed() {
    const T=window.THREE;
    this.sphere(.77,this.shader(0x1c522d,0xf1d780,`
      float sap=pow(.5+.5*sin(local.y*14.+sin(local.x*9.)+time*1.25),4.);
      gl_FragColor=vec4(base*light+accent*(sap*.35+rim*.27),1.);
    `));
    const leaf=this.material(0x42a56c,.66,{side:T.DoubleSide,emissive:0x1b533a,emissiveIntensity:.32});
    const vein=this.material(0xffd574,.55,{metalness:.17,emissive:0xae7e2d,emissiveIntensity:.36});
    for (let i=0;i<7;i++) {
      const theta=i*2*Math.PI/7, edges=[];
      for (const lat of [-.95,-.54,-.10,.36,.69,1.01]) edges.push(this.axialPoint(lat,theta+lat*.57,1.013));
      const l=edges.map((p,j)=>this.axialPoint(-.95+j*.39,theta+(-.95+j*.39)*.57+Math.sin(j*Math.PI/5)*.33,.979));
      this.panels([[...edges,...l.reverse()]],leaf,{inset:.012,bend:1});
      this.tube(edges,.021,vein);
    }
    const spores=this.motes(13,0xffe4a0,17);
    this.animate=time=>spores(i=>this.axialPoint(Math.sin(i*2+time*.65)*.76,i*2.4+time*.33,1.03));
    this.animate(0);
    this.extent=1.06;
  }

}
