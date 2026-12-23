// Exterior ice formations share the scenery clock, wear texture and goal tint.
class GlacierCave {
  constructor(arena) {
    const T=window.THREE;
    this.root=new T.Group();
    this.root.name='Glacier Cave';
    arena.group.add(this.root);
    const time=arena.environment.reduced ? {value:0} : arena.environment.time;
    const ice=(color,brightness)=>{
      const m=new T.MeshPhysicalMaterial({color,roughness:.49,clearcoat:.33,clearcoatRoughness:.4,side:T.DoubleSide});
      m.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{
          layers:{value:arena.surfaces.detail},caveTime:time,icePower:{value:brightness},
          iceCue:arena.lighting.uniforms.arenaCue,iceTint:arena.lighting.uniforms.arenaCueTint
        });
        shader.vertexShader='varying vec3 glacier;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vec4 q=vec4(position,1.);
          #ifdef USE_INSTANCING
            q=instanceMatrix*q;
          #endif
          glacier=(modelMatrix*q).xyz;
        `);
        shader.fragmentShader=`
          varying vec3 glacier;
          uniform sampler2D layers;
          uniform float caveTime,icePower,iceCue;
          uniform vec3 iceTint;
        `+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          vec2 p=vec2(glacier.x+.71*glacier.z,glacier.y-.18*glacier.z);
          vec4 deep=texture2D(layers,p*.043);
          vec4 dust=texture2D(layers,p*.23);
          float arch=sin(glacier.x*.41+glacier.z*.22)*1.3;
          float strata=sin((p.y+arch+deep.r*.86)*4.6+dust.r*.54);
          float seam=abs(deep.b+dust.g*.053-.476);
          float fissure=1.-smoothstep(.003,.018+fwidth(seam),seam);
          float caustic=.5+.5*cos(5.3*deep.r+p.x*.65+p.y*.23+caveTime*.51);
          float edge=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
          vec3 blue=mix(vec3(.014,.23,.49),vec3(.15,.82,1.),deep.r);
          float light=.07+.12*caustic+.13*edge+.042*strata+fissure*.26;
          diffuseColor.rgb*=.43+.67*dust.b+.15*strata;
          totalEmissiveRadiance+=mix(blue,iceTint,iceCue*.72)*icePower*light;
        `);
      };
      return m;
    };
    // Build a continuous vaulted ceiling and side walls with folded ice beds.
    const shell=new T.SphereGeometry(1,112,42,0,Math.PI*2,0,Math.PI*.56);
    const pos=shell.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const fold=Math.sin(12*x+9*z+3*y)*1.1+Math.sin(31*z-6*y)*.72+Math.cos(x*39+y*17)*.53;
      const s=1+.12*Math.max(0,y)+.025*fold;
      pos.setXYZ(i,x*26*s,y*(18+fold),z*38*s);
    }
    const facets=shell.toNonIndexed();
    shell.dispose();
    facets.computeVertexNormals();
    this.root.add(new T.Mesh(facets,ice(0x133762,.66)));
    const floor=new T.Mesh(new T.PlaneGeometry(64,86),ice(0x17375a,.55));
    floor.rotation.x=-Math.PI/2;
    floor.position.y=-.11;
    this.root.add(floor);

    const b=new ArenaPropBatch(this.root);
    const shard=ice(0x3483ab,1.12),pale=ice(0x79b8d6,.79),dark=ice(0x204f86,.64);
    const snow=mat(0x91b4ce,.96);
    const rock=new T.DodecahedronGeometry(1);
    // Irregular ridged profiles taper to a sharp crystal tip.
    const profile=[[1,0],[.88,.16],[.68,.39],[.49,.66],[.37,.72],[.21,.89],[0,1]];
    const spike=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),7);
    const teeth=spike.toNonIndexed();
    spike.dispose();
    teeth.computeVertexNormals();
    for(let i=0;i<86;i++) {
      const a=i*2*Math.PI/86,depth=seeded(i+44);
      const x=Math.sin(a)*(19+depth*4),z=Math.cos(a)*(30+depth*4);
      if(Math.abs(x)<17 && Math.abs(z)<27) continue;
      const height=1.8+seeded(i+76)*6.4;
      b.put(rock,dark,x,-.21,z,2.9,1.38,2.7,0,a);
      b.put(rock,snow,x,.39,z,2.73,.96,2.32,.09,a);
      for(let j=0;j<5;j++){
        const n=i*17+j;
        const h=j ? height*(.16+.6*seeded(n)) : height;
        const radius=.17+h*.13;
        b.put(teeth,[shard,pale,dark][n%3],x+Math.cos(n)*1.13,-.14,z+Math.sin(n),radius,h,radius*.86,
          (seeded(n+4)-.5)*.4,a,(seeded(n+10)-.5)*.38);
      }
      // Stalactite roots penetrate the shell so the clusters stay attached.
      for(let j=0;j<7;j++){
        const n=i*7+j,angle=a+j*.012;
        const size=seeded(823+n);
        const end=2.4+size*7.6;
        const r=.16+seeded(n+94)*.83;
        b.put(teeth,j%2 ? shard : dark,Math.sin(angle)*19.8,17,Math.cos(angle)*30.9,r,17-end,r,Math.PI,angle,.086*Math.sin(n));
      }
    }
    // Suspended ice fringe across the vault, above the gameplay camera.
    for(let i=0;i<130;i++) {
      const x=seeded(i+831)*29-14.5,z=seeded(i+757)*47-23.5;
      const r=.12+seeded(i)*.67;
      b.put(teeth,shard,x,21,z,r,7+seeded(i+99)*4,r,Math.PI,i);
    }
    b.finish();
    arena.environment.particles(0x96dfff,210,{size:.067,opacity:.58,ceiling:11,rate:-.48,spread:6});
  }

  step() {} // Ice lighting and frost drift use ArenaEnvironment.time.
}
