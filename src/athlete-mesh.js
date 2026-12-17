const AthleteMesh = (()=>{
  const T = window.THREE;
  const geometryCache = new Map();
  const ramp = new T.DataTexture(new Uint8Array([28,32,47,68,97,132,163,193,224,249]),10,1,T.RedFormat);
  ramp.minFilter = ramp.magFilter = T.NearestFilter;
  ramp.needsUpdate = true;

  function material(color, width = .16, options = {}) {
    const result = new T.MeshToonMaterial({color,gradientMap:ramp,...options});
    const rim = {value:width};
    result.onBeforeCompile = shader => {
      shader.uniforms.evoRim = rim;
      const output = '#include <output_fragment>';
      shader.fragmentShader = 'uniform float evoRim;\n'+shader.fragmentShader.replace(output,`
        float rimFacing = 1.0 - max(0.0,dot(normal,normalize(vViewPosition)));
        float rimBand = smoothstep(.69,.83,rimFacing) * (.34+.66*smoothstep(-.22,.68,normal.x+normal.y*.75));
        outgoingLight += mix(vec3(.35,.57,.96),diffuseColor.rgb,.34)*rimBand*evoRim;
        ${output}
      `);
    };
    result.customProgramCacheKey = ()=> 'evo-athlete-cel-rim-v1';
    return result;
  }

  function catmull(a,b,c,d,t) {
    return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
  }

  // Profiles read [axis, half-width, half-depth, bend]. Axial interpolation and smoothed
  // seam normals preserve the contour through shoulders, elbow bends and shoe tapers.
  function profileAt(rows, axis) {
    const end=rows.findIndex((row,i)=>i>0 && row[0]>=axis);
    const index=end<0 ? rows.length-2 : end-1;
    const b=rows[index], c=rows[index+1], a=rows[Math.max(0,index-1)], d=rows[Math.min(rows.length-1,index+2)];
    const t=T.MathUtils.clamp((axis-b[0])/(c[0]-b[0]),0,1);
    return [1,2,3].map(i=>catmull(a[i]??0,b[i]??0,c[i]??0,d[i]??0,t));
  }

  function surface(key,rows,{sides=28,detail=3,axis='y',bend=null,followAbove=false}={}) {
    if (geometryCache.has(key)) return geometryCache.get(key);
    const position=[],uv=[],index=[],skinIndex=[],skinWeight=[];
    const first=rows[0][0], last=rows.at(-1)[0], rings=(rows.length-1)*detail;
    for (let i=0;i<=rings;i++) {
      const n=Math.min(rows.length-2,Math.floor(i/detail));
      const coord=T.MathUtils.lerp(rows[n][0],rows[n+1][0],(i-n*detail)/detail);
      const [w,h,offset]=profileAt(rows,coord);
      const transition=bend===null ? 0 : T.MathUtils.smoothstep(coord,bend-.066,bend+.055);
      const weight=followAbove ? transition : 1-transition;
      for (let j=0;j<=sides;j++) {
        const theta=j/sides*2*Math.PI;
        const x=Math.max(.0003,w)*Math.sin(theta), z=Math.max(.0003,h)*Math.cos(theta)+offset;
        if (axis==='y') position.push(x,coord,z); else position.push(x,z,coord);
        uv.push(j/sides,(coord-first)/(last-first));
        if (bend!==null) { skinIndex.push(0,1,0,0); skinWeight.push(1-weight,weight,0,0); }
        if (i<rings && j<sides) {
          const a=i*(sides+1)+j,b=a+sides+1;
          if (axis==='y') index.push(a,a+1,b,b,a+1,b+1); else index.push(a,b,a+1,b,b+1,a+1);
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(index); geometry.computeVertexNormals();
    const normal=geometry.attributes.normal, seam=new T.Vector3(), side=new T.Vector3();
    for (let i=0;i<=rings;i++) {
      const a=i*(sides+1),b=a+sides;
      seam.fromBufferAttribute(normal,a).add(side.fromBufferAttribute(normal,b)).normalize();
      normal.setXYZ(a,seam.x,seam.y,seam.z); normal.setXYZ(b,seam.x,seam.y,seam.z);
    }
    if (bend!==null) {
      geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(skinIndex,4));
      geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(skinWeight,4));
    }
    geometryCache.set(key,geometry);
    return geometry;
  }

  function jointMesh(parent,geometry,material,joint,links,bendOrigin = joint.position) {
    const mesh=new T.SkinnedMesh(geometry,material), base=new T.Bone(), bend=new T.Bone();
    bend.position.copy(bendOrigin); base.add(bend); mesh.add(base);
    mesh.bind(new T.Skeleton([base,bend]));
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    parent.add(mesh);
    links.push({bend,joint});
    return mesh;
  }

  const strandCache=new Map();
  function strand(key,points,width,flatten=.63) {
    if (strandCache.has(key)) return strandCache.get(key);
    const path=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)));
    const rows=12,sides=9,frames=path.computeFrenetFrames(rows,false);
    const vertices=[],indices=[],progress=[];
    const point=new T.Vector3();
    for (let i=0;i<=rows;i++) {
      const t=i/rows,center=path.getPointAt(t);
      const radius=width*(.59+.41*Math.sin(Math.PI*(.19+.7*t)))*Math.max(.018,1-t*t*t);
      for(let j=0;j<sides;j++) {
        const a=j/sides*2*Math.PI;
        point.copy(center).addScaledVector(frames.normals[i],radius*Math.cos(a)).addScaledVector(frames.binormals[i],radius*flatten*Math.sin(a));
        vertices.push(point.x,point.y,point.z);
        progress.push(t);
        if (i<rows) {
          const start=i*sides, next=(j+1)%sides;
          indices.push(start+j,start+next,start+j+sides,start+next,start+next+sides,start+j+sides);
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3)); geometry.setIndex(indices); geometry.computeVertexNormals();
    geometry.setAttribute('strandProgress',new T.Float32BufferAttribute(progress,1));
    strandCache.set(key,geometry);
    return geometry;
  }

  return {material,surface,strand,jointMesh,profileAt};
})();
