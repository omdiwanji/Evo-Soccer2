/* Local tufts show the blade geometry. A small field texture keeps contact marks in world space. */
class PitchGrass {
  constructor(arena) {
    const T=window.THREE,{halfWidth:w,halfLength:l}=arena;
    this.reduced=arena.environment.reduced;
    this.width=Math.ceil(w*2/.083);
    this.height=Math.ceil(l*2/.083);
    this.minX=-w; this.minZ=-l;
    this.scaleX=this.width/(w*2); this.scaleZ=this.height/(l*2);
    this.strength=new Float32Array(this.width*this.height);
    this.bends=new Int8Array(this.strength.length*2);
    this.bytes=new Uint8Array(this.strength.length*4);
    for (let offset=0;offset<this.bytes.length;offset+=4) {
      this.bytes[offset+1]=this.bytes[offset+2]=128;
    }
    this.active=new Set();
    this.contacts=new WeakMap();
    this.soles=new WeakMap();
    this.heel=new T.Vector3();
    this.toe=new T.Vector3();
    this.elapsed=0;
    this.contactStarted=false;
    const texture=new T.DataTexture(this.bytes,this.width,this.height);
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.needsUpdate=true;
    this.uniforms={
      grassContact:{value:texture},
      grassExtent:{value:new T.Vector2(w,l)}
    };
    this.mesh=this.blades(arena);
    arena.group.add(this.mesh);
  }

  blades(arena) {
    const T=window.THREE,{style,theme}=arena;
    const geometry=new T.InstancedBufferGeometry();
    const p=[],roots=[],indices=[];
    for (let i=0;i<6;i++) {
      const turn=i*2.399, x=Math.cos(turn)*(.033+i*.013), z=Math.sin(turn)*(.033+i*.013);
      const width=.017+((i*7)%5)*.0021;
      const start=p.length/3;
      for (const [u,height] of [[0,0],[1,0],[.20,.57],[.80,.57],[.59,1]]) {
        const along=(u-.5)*width;
        p.push(x+Math.cos(turn)*along,height,z+Math.sin(turn)*along);
        roots.push(x,z);
      }
      for (const index of [0,1,2,1,3,2,2,3,4]) indices.push(start+index);
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geometry.setAttribute('grassBase',new T.Float32BufferAttribute(roots,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const offsets=[];
    for (let z=-34;z<=34;z++) for (let x=-34;x<=34;x++) {
      // The shader fades blades past 9.87 m. This radius includes origin rounding and root jitter.
      if (x*x+z*z<=36*36) offsets.push(x,z);
    }
    geometry.setAttribute('grassCell',new T.InstancedBufferAttribute(new Float32Array(offsets),2));
    geometry.instanceCount=offsets.length/2;
    const uniforms={
      ...this.uniforms,
      grassOrigin:{value:new T.Vector2()},
      grassView:{value:new T.Vector2()},
      grassTime:{value:0},
      grassLength:{value:theme==='pro' || theme==='neon' ? .135 : .176},
      grassStripe:{value:new T.Color(style.turf2)},
      grassPaint:{value:new T.Color(style.line)}
    };
    this.bladeUniforms=uniforms;
    arena.lighting.bind(uniforms.grassPaint,{value:'line'});
    const material=new T.MeshStandardMaterial({color:style.turf,roughness:.94,side:T.DoubleSide});
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms,arena.lighting.uniforms);
      shader.vertexShader=`
        attribute vec2 grassCell,grassBase;
        uniform vec2 grassOrigin,grassView,grassExtent;
        uniform sampler2D grassContact;
        uniform float grassTime,grassLength;
        varying vec4 grassLook;
        varying vec3 grassWorld;
        float tuftHash(vec2 v) {return fract(sin(dot(v,vec2(46.173,81.317)))*19133.153);}
      `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        vec2 cell=grassCell+grassOrigin;
        float rand=tuftHash(cell);
        vec2 jitter=vec2(tuftHash(cell+7.),tuftHash(cell-19.))-.5;
        vec2 root=(cell+jitter*.82)*.29;
        float turn=rand*6.28319;vec2 r=vec2(cos(turn),sin(turn));
        mat2 rotation=mat2(r.x,-r.y,r.y,r.x);
        vec2 local=rotation*position.xz;
        vec2 worldBlade=root+rotation*grassBase;
        vec4 contact=texture2D(grassContact,(worldBlade/grassExtent+1.)*.5);
        float press=contact.r;
        vec2 direction=(contact.gb-vec2(128./255.))*2./max(.12,press);
        float margin=min(grassExtent.x-abs(worldBlade.x),grassExtent.y-abs(worldBlade.y));
        float lod=(1.-smoothstep(8.2,9.87,length(root-grassView)))*smoothstep(.025,.15,margin);
        vec2 tilt=r*(.027+.023*rand)+vec2(sin(grassTime*1.8+root.x*.8+root.y),0.)*.010;
        tilt=mix(tilt,direction*.137,press);
        objectNormal=normalize(vec3(r.x*.21,1.+press*.43,r.y*.21));
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float blade=position.y;
        float height=grassLength*(.54+rand*.53)*mix(1.,.10,press);
        transformed=vec3(root.x+local.x*lod+tilt.x*blade*blade*lod,
          .002+blade*height*lod,root.y+local.y*lod+tilt.y*blade*blade*lod);
        grassWorld=transformed;
        grassLook=vec4(blade,rand,press,lod);
      `);
      shader.fragmentShader=ARENA_GOAL_SURFACE+`
        uniform vec3 grassStripe,grassPaint;uniform vec2 grassExtent;
        varying vec4 grassLook;varying vec3 grassWorld;
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if (grassLook.w<.025) discard;
        vec2 p=abs(grassWorld.xz);
        float mid=1.-smoothstep(.04,.072,p.y);
        float side=1.-smoothstep(.035,.072,abs(p.x-grassExtent.x+.25));
        float end=1.-smoothstep(.035,.072,abs(p.y-grassExtent.y+.25));
        float box=(1.-smoothstep(.035,.078,abs(p.y-grassExtent.y+4.4)))*(1.-step(5.04,p.x));
        float boxSide=(1.-smoothstep(.035,.078,abs(p.x-5.)))*step(grassExtent.y-4.4,p.y);
        float hoop=1.-smoothstep(.043,.081,abs(length(p)-3.105));
        float paint=max(max(max(mid,side),max(end,hoop)),max(box,boxSide));
        float band=smoothstep(.229,.273,abs(fract(grassWorld.z*.216+.5)-.5));
        vec3 tint=mix(diffuseColor.rgb,grassStripe,band*.82);
        tint*=.65 + grassLook.y*.46 + grassLook.x*.56;
        tint*=1.-grassLook.z*.29;
        diffuseColor.rgb=mix(tint,grassPaint*.57,paint*.85);
      `).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal*=faceDirection;
        geometryNormal=normal;
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=arenaCue*arenaCueTint*arenaProjection(grassWorld,0.)*.045;
      `);
    };
    material.customProgramCacheKey=()=> 'evo-interactive-blade-grass';
    const mesh=new T.Mesh(geometry,material);
    mesh.name='Reactive pitch grass';
    mesh.frustumCulled=false;
    mesh.receiveShadow=true;
    return mesh;
  }

  view(camera,time) {
    if (!camera) return;
    const {x,z}=camera.position;
    this.bladeUniforms.grassOrigin.value.set(Math.round(x/.29),Math.round(z/.29));
    this.bladeUniforms.grassView.value.set(x,z);
    this.bladeUniforms.grassTime.value=this.reduced ? 0 : time;
  }

  stamp(x,z,across,along,dx,dz,power,spread=0) {
    const wide=Math.max(across,along);
    const left=Math.max(0,Math.floor((x-wide-this.minX)*this.scaleX));
    const right=Math.min(this.width-1,Math.floor((x+wide-this.minX)*this.scaleX));
    const near=Math.max(0,Math.floor((z-wide-this.minZ)*this.scaleZ));
    const far=Math.min(this.height-1,Math.floor((z+wide-this.minZ)*this.scaleZ));
    for (let row=near;row<=far;row++) for (let col=left;col<=right;col++) {
      const u=(col+.5)/this.scaleX+this.minX-x,v=(row+.5)/this.scaleZ+this.minZ-z;
      const length=(u*dx+v*dz)/along, width=(u*dz-v*dx)/across;
      const falloff=Math.max(0,1-length*length-width*width);
      const weight=power*falloff*falloff;
      const index=row*this.width+col;
      if (weight<=this.strength[index] || weight<.012) continue;
      this.strength[index]=weight;
      const distance=Math.max(Math.hypot(u,v),.01);
      this.bends[index*2]=Math.round((dx*(1-spread)+u/distance*spread)*110);
      this.bends[index*2+1]=Math.round((dz*(1-spread)+v/distance*spread)*110);
      this.active.add(index);
    }
  }

  trackBall(ball,dt,clearance) {
    const {x,z}=ball.position;
    const speed=Math.hypot(ball.velocity.x,ball.velocity.z);
    const dx=speed>.12 ? ball.velocity.x/speed : 0,dz=speed>.12 ? ball.velocity.z/speed : 1;
    const power=(.84+Math.min(speed*.013,.13))*(1-clearance/.048);
    const last=this.contacts.get(ball);
    const maxGap=Math.max(.45,speed*dt*1.45+.08);
    const distance=last ? Math.hypot(x-last.x,z-last.z) : 0;
    if (last && distance<maxGap) {
      const count=Math.ceil(distance/.064);
      for (let i=1;i<count;i++) {
        const t=i/count;
        this.stamp(last.x+(x-last.x)*t,last.z+(z-last.z)*t,.169,.19,dx,dz,power*.77,.52);
      }
    }
    this.stamp(x,z,.217,.231,dx,dz,power,speed>.12 ? .72 : 1);
    if (last) { last.x=x; last.z=z; }
    else {
      this.contacts.set(ball,{x,z});
      this.contactStarted=true;
    }
  }

  landBall(ball,impact) {
    this.contacts.delete(ball);
    const radius=.20+Math.min(.10,impact*.01);
    this.stamp(ball.position.x,ball.position.z,radius,radius,0,1,Math.min(1,.72+impact*.05),1);
    this.contactStarted=true;
  }

  soleContact(point,width,length,dx,dz,load) {
    if (point.y>.048) return false;
    const pressure=Math.sqrt(1-Math.max(0,point.y)/.053)*load;
    this.stamp(point.x,point.z,width,length,dx,dz,pressure,.27);
    return true;
  }

  foot(ankle,dx,dz,speed,keeper=false) {
    ankle.updateWorldMatrix(true,false);
    const soleY=keeper ? -.061 : -.079;
    const heel=this.heel.set(0,soleY,keeper ? -.048 : .013).applyMatrix4(ankle.matrixWorld);
    const toe=this.toe.set(0,soleY,keeper ? .119 : .168).applyMatrix4(ankle.matrixWorld);
    const stride=Math.hypot(toe.x-heel.x,toe.z-heel.z);
    if (stride>.03) {
      dx=(toe.x-heel.x)/stride;
      dz=(toe.z-heel.z)/stride;
    }
    const load=.88+Math.min(speed*.015,.12);
    const heelDown=this.soleContact(heel,.161,.145,dx,dz,load);
    const toeDown=this.soleContact(toe,.187,.168,dx,dz,load);
    let previous=this.soles.get(ankle);
    if (!previous) {
      previous={heelDown:false,toeDown:false};
      this.soles.set(ankle,previous);
    }
    if ((heelDown && !previous.heelDown) || (toeDown && !previous.toeDown)) this.contactStarted=true;
    previous.heelDown=heelDown;
    previous.toeDown=toeDown;
  }

  player(actor,keeper=false) {
    const speed=Math.hypot(actor.velocity.x,actor.velocity.z);
    const dx=speed>.45 ? actor.velocity.x/speed : Math.sin(actor.facing);
    const dz=speed>.45 ? actor.velocity.z/speed : Math.cos(actor.facing);
    const rig=actor.visual;
    if (keeper) {
      for (const {boot} of rig.legs) this.foot(boot,dx,dz,speed,true);
    } else {
      this.foot(rig.leftLeg.userData.ankle,dx,dz,speed);
      this.foot(rig.rightLeg.userData.ankle,dx,dz,speed);
    }
  }

  update(dt,ball,players,keepers) {
    this.elapsed+=dt;
    const fade=Math.exp(-2.95*dt);
    for (const index of this.active) this.strength[index]*=fade;
    for (const actor of players) this.player(actor);
    for (const actor of keepers) this.player(actor,true);
    const clearance=Math.max(0,ball.position.y-ball.radius);
    if (clearance<.006 || (clearance<=.031 && Math.abs(ball.velocity.y)<.55)) {
      this.trackBall(ball,dt,clearance);
    } else this.contacts.delete(ball);
    if ((!this.contactStarted && this.elapsed<1/33) || !this.active.size) return;
    this.contactStarted=false;
    this.elapsed=0;
    for (const index of this.active) {
      const amount=this.strength[index], pixel=index*4;
      this.bytes[pixel]=Math.round(255*amount);
      this.bytes[pixel+1]=128+Math.round(this.bends[index*2]*amount);
      this.bytes[pixel+2]=128+Math.round(this.bends[index*2+1]*amount);
      if (amount<.006) {
        this.strength[index]=0;
        this.bytes[pixel]=0;
        this.bytes[pixel+1]=this.bytes[pixel+2]=128;
        this.active.delete(index);
      }
    }
    this.uniforms.grassContact.value.needsUpdate=true;
  }

  reset() {
    this.elapsed=0;
    this.contactStarted=false;
    this.contacts=new WeakMap();
    this.soles=new WeakMap();
    for (const index of this.active) {
      this.strength[index]=0;
      this.bytes[index*4]=0;
      this.bytes[index*4+1]=this.bytes[index*4+2]=128;
    }
    this.active.clear();
    this.uniforms.grassContact.value.needsUpdate=true;
  }

  dispose() { this.uniforms.grassContact.value.dispose(); }
}
