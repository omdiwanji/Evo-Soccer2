// The entire caldera lives outside the collision cage. Its shaders use the
// match scenery clock so that lava and sparks follow replay time.
class InfernoCaldera {
  constructor(arena) {
    const T=window.THREE;
    this.root=new T.Group();
    this.root.name='Inferno Caldera';
    arena.group.add(this.root);
    this.uniforms={
      strata:{value:arena.surfaces.detail},
      volcanoTime:arena.environment.reduced ? {value:0} : arena.environment.time,
      surge:arena.lighting.uniforms.arenaCue,
      surgeColor:arena.lighting.uniforms.arenaCueTint
    };
    this.cliffs();
    this.lake();
    this.platform(arena);
    this.vents();
  }

  // A continuous irregular elliptical bowl, narrowing overhead to a skylight.
  cliffs() {
    const T=window.THREE, columns=192, levels=32;
    const positions=[],coords=[],indices=[];
    for(let j=0;j<=levels;j++) for(let i=0;i<=columns;i++) {
      const u=i/columns,v=j/levels,a=u*Math.PI*2;
      const block=seeded(i%columns*127+Math.floor(j/4)*233);
      const ridge=1.35*Math.sin(a*13+v*2)+Math.sin(a*29-v)+2.7*block;
      const r=ridge+Math.sin(v*27+.55*Math.sin(a*4))*.84+3*Math.sin(v*5)-6*v*v;
      const rim=27+3*Math.sin(a*5)+2*Math.cos(a*11)+block*3;
      positions.push(Math.sin(a)*(26+r),-3+v*rim,Math.cos(a)*(36+r));
      coords.push(u*12,v);
      const k=j*(columns+1)+i;
      if(i<columns && j<levels) indices.push(k,k+columns+1,k+1,k+1,k+columns+1,k+columns+2);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
    geo.setIndex(indices);
    const rock=geo.toNonIndexed();
    geo.dispose();
    rock.computeVertexNormals();
    const cliff=mat(0x39293a,.96,.035);
    cliff.side=T.DoubleSide;
    cliff.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms);
      shader.vertexShader='varying vec2 slope; varying float altitude;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        slope=uv; altitude=position.y;
      `);
      shader.fragmentShader=`
        varying vec2 slope; varying float altitude;
        uniform sampler2D strata;
        uniform float volcanoTime,surge;
        uniform vec3 surgeColor;
      `+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec2 p=slope*vec2(2.,3.8);
        vec4 stone=texture2D(strata,p);
        vec4 grit=texture2D(strata,p*4.);
        float band=sin(altitude*4.+stone.r*6.+grit.g);
        diffuseColor.rgb*=.38+stone.b*.86+grit.g*.52+.15*band;
        float seed=fract(sin(floor(slope.x)*3.74+2.1)*684.57);
        float run=fract(slope.x)-.49+.085*sin(slope.y*7.+seed*9.)+.09*(stone.r-.5);
        float width=.039+seed*.092+.075*(1.-slope.y)+.064*(grit.g-.5);
        float dist=abs(run)/width;
        float flow=(1.-smoothstep(.62,1.05,dist))*(1.-smoothstep(.52+seed*.48,.55+seed*.48,slope.y));
        vec2 fallUV=vec2(p.x*3.,slope.y*2.4+volcanoTime*(.32+seed*.21));
        float melt=texture2D(strata,fallUV).b*.75+texture2D(strata,fallUV*2.5).g*.25;
        float crack=1.-smoothstep(.002,.027,abs(stone.b+.095*grit.g-.58));
        float glow=exp(-dist*.79)+.61*exp(-max(0.,altitude)*.29);
        vec3 fire=mix(vec3(.56,.014,.002),vec3(2.5,.82,.063),smoothstep(.34,.77,melt+.09*(1.-dist)));
        vec3 heat=flow*fire+vec3(.59,.054,.004)*(glow+crack*glow*.86);
        totalEmissiveRadiance+=mix(heat,surgeColor*length(heat),surge*.69);
      `);
    };
    this.root.add(new T.Mesh(rock,cliff));
  }

  lake() {
    const T=window.THREE;
    const lava=new T.ShaderMaterial({
      uniforms:this.uniforms,
      vertexShader:`
        uniform float volcanoTime;
        varying vec2 at;
        void main(){
          vec3 pos=position;
          at=pos.xy;
          pos.z+=.13*sin(at.x*.72+volcanoTime)*cos(.93*at.y-volcanoTime*.64);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        }`,
      fragmentShader:`
        uniform sampler2D strata;
        uniform float volcanoTime,surge;
        uniform vec3 surgeColor;
        varying vec2 at;
        void main(){
          vec2 p=at*.086;
          float t=volcanoTime*.027;
          vec2 warp=texture2D(strata,p*.53+vec2(t,-t)).rg;
          vec4 crust=texture2D(strata,p+warp*.17+vec2(0.,t));
          float vein=abs(crust.b+.14*texture2D(strata,p*4.-t).g-.56);
          float liquid=1.-smoothstep(.02,.131,vein);
          vec3 color=mix(vec3(.052,.009,.015),vec3(1.47,.105,.003),liquid);
          color+=vec3(.92,.69,.074)*pow(liquid,6.)*warp.r;
          gl_FragColor=vec4(mix(color,surgeColor*length(color),surge*.65),1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`
    });
    const lake=new T.Mesh(new T.PlaneGeometry(80,94,80,94),lava);
    lake.rotation.x=-Math.PI/2;
    lake.position.y=-.86;
    this.root.add(lake);
  }

  platform(arena) {
    const T=window.THREE,b=new ArenaPropBatch(this.root);
    const {halfWidth:w,halfLength:l}=arena;
    const basalt=mat(0x30222b,.94),slag=mat(0x503033,.89),iron=mat(0x28212b,.67,.47);
    const hot=glow(0xff490c,.88);
    arena.lighting.bind(hot,{color:'line',emissive:'line'},{emissiveIntensity:'lamps'});
    b.box(iron,0,-.94,0,2*w+1.8,1.82,2*l+3.4);
    for(const side of [-1,1]) {
      b.box(hot,side*(w+.92),-.18,0,.08,.09,2*l+3.4);
      for(const x of [-4.48,4.48]) {
        b.box(iron,x,-.91,side*27,1.7,1.85,7);
        b.bar(iron,[x,-.3,side*24],[x,4,side*29],.18);
      }
    }
    const column=new T.CylinderGeometry(.76,1,1,6),rock=new T.DodecahedronGeometry(1);
    for(let i=0;i<162;i++) {
      const a=i*2.39996, depth=seeded(i+11),radius=1+seeded(i+96)*1.42;
      const x=Math.sin(a)*(20+depth*6),z=Math.cos(a)*(30+depth*6);
      if(Math.abs(x)<w+2.9 && Math.abs(z)<l+3.1) continue;
      // Open low channels where each cascade reaches the lake.
      const channel=Math.abs(Math.cos(a*6));
      if(channel<.38) continue;
      const h=1.3+Math.pow(channel,4)*(1+depth*depth*7+seeded(i+134)*2);
      b.put(column,i%3?basalt:slag,x,h*.5-1.7,z,radius,h,radius,.16*Math.sin(a),a,.14*Math.cos(a));
      b.put(rock,slag,x*.98,-.68,z*.98,radius,radius*.68,radius*1.2,a,2*a);
    }
    b.finish();
  }

  vents() {
    const T=window.THREE,particles=new T.BufferGeometry(),coords=[];
    for(let i=0;i<970;i++) {
      const a=Math.floor(seeded(i+315)*16)*Math.PI/8;
      coords.push(Math.sin(a)*21,seeded(i+41),Math.cos(a)*32);
    }
    particles.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    const sparks=new T.ShaderMaterial({
      uniforms:this.uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        uniform float volcanoTime;
        varying float fade;
        void main(){
          float seed=position.y;
          float phase=fract(seed*11.+volcanoTime*(.13+.18*seed));
          vec3 p=position;
          float jet=pow(max(0.,sin(volcanoTime*1.7+p.x)),4.);
          float spray=step(.66,seed);
          p.y=-.76+mix(phase*(5.+seed*13.),4.*phase*(1.-phase)*(.92+jet*4.7),spray);
          p.xz+=vec2(sin(seed*733.+phase*3.),cos(seed*584.))*(.73+phase*3.7);
          vec4 eye=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp((46.+jet*64.+spray*83.)/max(1.,-eye.z),1.,8.);
          fade=(1.-phase)*(.46+jet);
        }`,
      fragmentShader:`
        varying float fade;
        void main(){
          float spark=1.-smoothstep(.08,.49,length(gl_PointCoord-.5));
          gl_FragColor=vec4(1.,.48,.095,fade*spark);
        }`
    });
    const drift=new T.Points(particles,sparks);
    drift.frustumCulled=false;
    this.root.add(drift);
  }

  step() {} // Animated entirely by the shared scenery clock on the GPU.
}
