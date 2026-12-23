// The engine is local and loaded before this file so index.html also works under file://.
const THREE = window.THREE;
if (!THREE) throw new Error('EVO SOCCER could not load its local 3D engine.');

const clamp = THREE.MathUtils.clamp;
const MATCH_DURATION_SECONDS = 90;

function formatMatchTime(seconds) {
  const remaining = Math.ceil(seconds);
  return `${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
}

const seeded = (index) => {
  const value = Math.sin(index * 91.713 + 11.13) * 43758.5453;
  return value - Math.floor(value);
};

function mat(color, roughness = .65, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function glow(color, intensity = 1.5) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: .36, metalness: .15 });
}
function addMesh(group, geometry, material, pos = [0, 0, 0], rotation = [0, 0, 0], cast = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...pos); mesh.rotation.set(...rotation); mesh.castShadow = cast; mesh.receiveShadow = true;
  group.add(mesh); return mesh;
}

class Player {
  constructor(scene, ball, options = {}) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.visual = new PlayerVisual(options.color,options.skin,options.number);
    if (options.hair !== undefined) this.visual.setHair(options.hair,options.hairStyle);
    if (options.eyes) this.visual.setEyes(options.eyes);
    this.visual.setAura(options.aura ?? 'off');
    this.group.add(this.visual.group, this.visual.shadow);
    this.name = options.name ?? 'NovaStriker';
    this.position = this.group.position;
    this.velocity = new THREE.Vector3();
    this.facing = options.facing ?? 0;
    this.team = options.team ?? 'blue';
    this.isKeeper = false;
    this.aiCooldown = 0;
    this.movement = new PlayerMovement(this);
    this.ballControl = new ArcadeBallControl(this, ball);
    this.kicks = new PlayerKicks(this, ball);
    this.label = this.createLabel(this.name, options.color ?? 0x38a8ff);
    this.label.position.y = 2.25;
    this.group.add(this.label);
  }

  createLabel(text, color) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');
    ctx.font = '600 28px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(4,11,22,.73)';
    ctx.roundRect(12, 13, 232, 46, 23);
    ctx.fill();
    ctx.fillStyle = `#${new THREE.Color(color).getHexString()}`;
    ctx.fillRect(19, 23, 5, 25);
    ctx.fillStyle = 'white';
    ctx.fillText(text, 133, 37, 206);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
    sprite.scale.set(1.45, .41, 1);
    return sprite;
  }

  setName(name) {
    if (this.name===name) return;
    this.name=name;
    const old=this.label;
    this.label=this.createLabel(name,this.team==='red'?0xef4c5a:0x38a8ff);
    this.label.position.copy(old.position);
    this.label.visible=old.visible;
    this.group.remove(old);
    old.material.map.dispose();
    old.material.dispose();
    this.group.add(this.label);
  }

  get stamina() { return this.movement.stamina; }
  get isStunned() { return this.movement.isStunned; }
  get isBallInVolleyRange() { return this.ballControl.isBallInVolleyRange; }
  forward() { return new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)); }

  reset(x, z, facing = 0) {
    this.position.set(x, 0, z);
    this.velocity.set(0, 0, 0);
    this.facing = facing;
    this.group.rotation.set(0,facing,0);
    this.aiCooldown = 0;
    this.movement.reset();
    this.ballControl.reset();
    this.kicks.reset();
    this.visual.resetAnimation();
  }

  updateHuman(dt, input, ball, game) {
    // A tackle or an interception can change ownership partway through an input step.
    const hadBall = ball.owner === this;
    this.movement.update(dt, input, ball, game, hadBall);
    this.ballControl.update(dt, input, game, hadBall);
    this.kicks.update(dt, input, game, hadBall);
  }

}

class AimGuide {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.glowMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: .24, depthWrite: false, toneMapped: false });
    this.coreMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: .88, depthWrite: false, toneMapped: false });
    const strip = new THREE.PlaneGeometry(1, 1);
    strip.translate(0, -.5, 0);
    this.glow = new THREE.Mesh(strip, this.glowMat);
    this.core = new THREE.Mesh(strip, this.coreMat);
    [this.glow, this.core].forEach(mesh => {
      mesh.rotation.x = -Math.PI / 2;
      this.group.add(mesh);
    });
    this.core.position.y = .008;
    const head = new THREE.Shape();
    head.moveTo(-.22, .15);
    head.lineTo(0, -.19);
    head.lineTo(.22, .15);
    head.lineTo(0, .045);
    head.closePath();
    this.tip = new THREE.Mesh(new THREE.ShapeGeometry(head), this.coreMat);
    this.tip.rotation.x = -Math.PI / 2;
    this.group.add(this.tip);
  }
  update(game, active) {
    const { player, ball, arena } = game;
    const charge = active && ball.owner === player ? player.kicks.charge : null;
    this.group.visible = Boolean(charge);
    if (!charge) return;
    const spec = KICK_MODES[charge.key];
    const power = player.kicks.power;
    const direction = player.kicks.aim(charge.key, game);
    const origin = ball.position;
    const wallDistance = (position, component, halfSpan) => Math.abs(component) < .00001
      ? Infinity : (Math.sign(component) * halfSpan - position) / component;
    const boundary = Math.min(
      wallDistance(origin.x, direction.x, arena.halfWidth),
      wallDistance(origin.z, direction.z, arena.halfLength)
    );
    const reach = (spec.minSpeed + power * (spec.maxSpeed - spec.minSpeed)) * .63;
    const length = Math.min(reach, Math.max(.06, boundary - .14));
    this.group.position.set(origin.x, .044, origin.z);
    this.group.rotation.y = Math.atan2(direction.x, direction.z);
    this.glowMat.color.setHex(spec.tint);
    this.coreMat.color.setHex(spec.tint);
    this.glow.scale.set(.24 + power * .16, length, 1);
    this.core.scale.set(.045, length, 1);
    this.tip.visible = length > .38;
    this.tip.position.set(0, .016, length - .1);
  }
}

class Arena {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.halfWidth = 13;
    this.halfLength = 23;
    this.cornerRadius = 2.1;
    this.goalHalfWidth = 3;
    this.goalHeight = 2.5;
  }
  clear() {
    this.lighting?.restore();
    this.grass?.dispose();
    this.surfaces?.dispose();
    const resources = new Set();
    this.group.traverse((object) => {
      if (object.geometry) resources.add(object.geometry);
      if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        resources.add(material);
        if (material.map) resources.add(material.map);
        if (material.normalMap) resources.add(material.normalMap);
      }
      if (object.shadow) resources.add(object.shadow);
      if (object.isInstancedMesh) resources.add(object);
    });
    for (const resource of resources) resource.dispose();
    this.group.clear();
    this.theme=null;
  }
  roundCorner(point, radius) {
    const r = this.cornerRadius;
    const ox = Math.abs(point.x) - (this.halfWidth-r);
    const oz = Math.abs(point.z) - (this.halfLength-r);
    const inner = r-radius;
    if (ox <= 0 || oz <= 0 || ox*ox+oz*oz <= inner*inner) return null;
    const distance = Math.hypot(ox,oz);
    const sx = Math.sign(point.x), sz = Math.sign(point.z);
    point.x = sx*(this.halfWidth-r+ox*inner/distance);
    point.z = sz*(this.halfLength-r+oz*inner/distance);
    return new THREE.Vector3(sx*ox/distance,0,sz*oz/distance);
  }
  build(theme) {
    if (theme===this.theme) {
      this.scene.background=this.skyColor;
      this.scene.fog=this.arenaFog;
      return;
    }
    this.clear(); this.theme = theme; const c = this.style = ARENA_STYLE[theme]; const g = this.group;
    this.lighting = new ArenaLighting(this);
    this.surfaces = new ArenaSurfaces(theme);
    this.environment = new ArenaEnvironment(this);
    this.stadium = new ArenaStadiumDetails(this);
    this.grass = new PitchGrass(this);
    this.scene.background=this.skyColor=new THREE.Color(c.sky);
    this.scene.fog=this.arenaFog=new THREE.Fog(c.fog,c.fogNear,c.fogFar);
    const { halfWidth: w, halfLength: l } = this;
    const Venue={neon:NeonRooftop,ocean:OceanCargoShip,moss:JungleCanopy,favela:InfernoCaldera,ice:GlacierCave}[theme];
    this.openAir=Boolean(Venue);
    if (!this.openAir) addMesh(g, new THREE.PlaneGeometry(120, 120), mat(c.wall, .96), [0, -.045, 0], [-Math.PI / 2, 0, 0], false);
    const turf = new THREE.Mesh(new THREE.PlaneGeometry(w*2,l*2,104,184),this.environment.turf());
    turf.rotation.x = -Math.PI/2; turf.receiveShadow = true; g.add(turf);
    const lineMat = new THREE.MeshBasicMaterial({ color:c.line,transparent:true,opacity:.82,toneMapped:false });
    lineMat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.lighting.uniforms);
      shader.vertexShader='varying vec3 lineWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlineWorld=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader=ARENA_GOAL_SURFACE+'varying vec3 lineWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 pigment=lineWorld.xz*vec2(69.,43.);
        float fleck=fract(sin(dot(floor(pigment),vec2(37.71,79.23)))*27311.2);
        float focus=1.-smoothstep(.2,1.4,length(fwidth(pigment)));
        float wear=smoothstep(.64,.96,abs(sin(lineWorld.z*2.41+sin(lineWorld.x*4.17))));
        diffuseColor.a*=.989-focus*(.11+wear*.10)*fleck*fleck;
        diffuseColor.rgb+=arenaCue*arenaCueTint*arenaProjection(lineWorld,0.)*.19;
      `);
    };
    lineMat.customProgramCacheKey=()=> 'evo-stadium-markings';
    this.lighting.bind(lineMat,{color:'line'});
    const line = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat); m.rotation.x = -Math.PI / 2; m.position.set(x, .015, z); g.add(m); };
    line(w * 2 - .5, .11, 0, 0);
    for (const side of [-1, 1]) {
      line(.11, l * 2 - .5, side * (w - .25), 0);
      line(w * 2 - .5, .11, 0, side * (l - .25));
      line(10, .11, 0, side * (l - 4.4));
      for (const x of [-5, 5]) line(.11, 4.15, x, side * (l - 2.325));
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.05, 3.16, 40), lineMat); ring.rotation.x = -Math.PI / 2; ring.position.y = .02; g.add(ring);
    const flagPole = new THREE.CylinderGeometry(.018,.023,1.42,8);
    const flagMaterial = new THREE.MeshBasicMaterial({color:c.line,side:THREE.DoubleSide});
    const pennant = new THREE.Shape();
    pennant.moveTo(0,0); pennant.lineTo(.37,-.105); pennant.lineTo(0,-.245); pennant.closePath();
    const flagCloth = new THREE.ShapeGeometry(pennant);
    for (const xSide of [-1,1]) for (const zSide of [-1,1]) {
      const x = xSide*(w-CORNER_FLAG_INSET), z = zSide*(l-CORNER_FLAG_INSET);
      addMesh(g,new THREE.CylinderGeometry(.045,.077,.35,10),glow(c.glow,.24),[x,.175,z],[0,0,0],false);
      addMesh(g,flagPole,flagMaterial,[x,.71,z],[0,0,0],false);
      addMesh(g,flagCloth,flagMaterial,[x,1.405,z],[0,xSide>0 ? Math.PI : 0,0],false);
    }
    this.makeSky(c);
    this.goals=[-1,1].map(side=>new StadiumNet(this,side));
    this.makeBoards(c);
    this.lighting.build();
    this.environment.build();
    if (!this.openAir) new ArenaArchitecture(this).build();
    this.stadium.build();
    this.worldDetail = Venue ? new Venue(this) : new ArenaWorldDetail(this);
    this.makeScoreboards(c);
    this.venueProps=new ArenaVenueProps(this);
  }
  step(dt,camera,ballPosition) {
    this.environment.step(dt);
    this.grass.view(camera,this.environment.time.value);
    this.lighting.step(dt);
    this.detailClock=(this.detailClock ?? 0)+dt;
    if (this.detailClock>=1/30) {
      this.detailClock%=1/30;
      this.stadium.step(camera);
      this.worldDetail.step(camera,ballPosition);
      this.venueProps.step();
    }
    for (const goal of this.goals) goal.step(dt);
  }
  cueGoal(cue,renderer) {
    this.lighting.play(cue,renderer);
    this.environment.time.value=cue.sceneryTime;
    this.environment.step(0);
    const side=Math.sign(cue.origin.z)||1;
    this.goals.find(goal=>goal.side===side).strike(cue);
  }
  resetGoal() {
    this.lighting?.restore();
    this.goals?.forEach(goal=>goal.reset());
  }
  makeSky(c) {
    const deepHorizon=this.theme==='ocean' || this.theme==='moss';
    const sky = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        zenith: { value: new THREE.Color(c.sky) },
        horizon: { value: new THREE.Color(c.horizon) },
        time:this.environment.time,
        disk:{value:new THREE.Vector3(...this.lighting.preset.disk).normalize()},
        diskColor:{value:new THREE.Color(this.lighting.preset.diskColor)},
        cue:this.lighting.uniforms.arenaCue,
        style:{value:['neon','ocean','favela','ice','moss','pro'].indexOf(this.theme)}
      },
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position;
          ${deepHorizon ? 'gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99998;' :
            'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);'}
        }`,
      fragmentShader: `
        uniform vec3 zenith;
        uniform vec3 horizon;
        uniform float time;
        uniform vec3 disk;
        uniform vec3 diskColor;
        uniform float cue;
        uniform int style;
        varying vec3 direction;
        float cloudHash(vec2 p){return fract(sin(dot(p,vec2(64.19,21.76)))*43517.76);}
        float cloudNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(cloudHash(i),cloudHash(i+vec2(1.,0.)),f.x),mix(cloudHash(i+vec2(0.,1.)),cloudHash(i+1.),f.x),f.y);}
        void main() {
          vec3 ray = normalize(direction);
          float height = style==1 ? smoothstep(-.09,.32,ray.y) : smoothstep(-.08,.53,ray.y);
          vec3 color = mix(horizon, zenith, height);
          float cover=.5+.5*sin(ray.x*8.+ray.z*11.+time*.038+sin(ray.z*19.)*.65);
          if(style==4) color+=smoothstep(.58,.89,cover)*smoothstep(.11,.34,ray.y)*vec3(.082,.105,.11);
          if(style==1) {
            vec2 air=ray.xz/max(.18,ray.y+.25)*vec2(2.7,4.2)+vec2(time*.018,time*.009);
            float cloud=cloudNoise(air)*.59+cloudNoise(air*2.14+8.)*.28+cloudNoise(air*4.5)*.13;
            float veil=smoothstep(.51,.70,cloud)*smoothstep(.008,.25,ray.y)*(1.-smoothstep(.57,.93,ray.y));
            color=mix(color,vec3(.71,.82,.92),veil*.57*(1.-cue*.62));
          }
          if(style==0 || style==3) {
            float ribbon=exp(-14.*abs(ray.y-.32-.06*sin(ray.x*5.+ray.z*4.+time*.12)));
            color+=ribbon*cover*(style==0 ? vec3(.018,.05,.145) : vec3(.03,.15,.217));
          }
          if(style==2) {
            vec2 plume=ray.xz/max(.18,ray.y)*3.+vec2(time*.025,-time*.041);
            float ash=cloudNoise(plume)*.57+cloudNoise(plume*2.9)*.29+cloudNoise(plume*8.)*.14;
            color=mix(color,vec3(.051,.026,.044),smoothstep(.24,.75,ash)*.86);
            color+=vec3(.26,.056,.009)*cover*(1.-height*.72);
          }
          float distanceToDisc=1.-max(0.,dot(ray,disk));
          float halo=exp(-distanceToDisc*(style==0 ? 108. : 37.));
          float disc=1.-smoothstep(.00036,.00092,distanceToDisc);
          float stars=step(.9973,fract(sin(dot(floor(ray.xz*620.),vec2(12.13,77.48)))*39913.74));
          color+=diskColor*(halo*.19+disc*.64)*(1.-cue*.83)*(style==5 ? .08 : 1.);
          if(style==0) color+=stars*smoothstep(.18,.57,ray.y)*vec3(.22,.34,.51);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(113, 28, 16), sky);
    if (deepHorizon) dome.frustumCulled=false;
    dome.renderOrder = -10;
    this.group.add(dome);
    this.lighting.bind(sky.uniforms.zenith,{value:'sky'});
    this.lighting.bind(sky.uniforms.horizon,{value:'fog'});
    this.lighting.bind(sky.uniforms.diskColor,{value:'light'});
  }
  makeBoards(c) {
    const { halfWidth: w, halfLength: l, goalHalfWidth, goalHeight } = this;
    const canopy=this.theme==='moss';
    const boardMat = mat(c.wall, canopy ? .84 : .58, .12);
    boardMat.normalMap=arenaBoardNormalMap();
    boardMat.normalScale.set(.38,.38);
    boardMat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 boardWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 boardVertex=vec4(position,1.);
        #ifdef USE_INSTANCING
          boardVertex=instanceMatrix*boardVertex;
        #endif
        boardWorld=(modelMatrix*boardVertex).xyz;
      `);
      shader.fragmentShader='varying vec3 boardWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 grind=vec2(boardWorld.x+boardWorld.z,boardWorld.y);
        vec2 stamp=floor(vec2(grind.x*5.2,grind.y*53.));
        float g=fract(sin(dot(stamp,vec2(43.3,18.7)))*45318.3);
        float scratches=smoothstep(.65,.97,g)*exp(-3.1*grind.y)*(.45+.55*sin(grind.x*5.));
        float tile=abs(fract(grind.x*.69)-.5);
        float seam=1.-smoothstep(.012,.04+fwidth(tile),tile);
        float gasket=1.-smoothstep(.018,.033,abs(grind.y-.724));
        float studs=1.-smoothstep(.057,.093,length(vec2((tile-.13)*.72,grind.y-.78)));
        diffuseColor.rgb*=(.91+g*.12)*(1.-max(seam,gasket)*.26);
        diffuseColor.rgb+=studs*vec3(.011,.018,.024);
        diffuseColor.rgb+=scratches*${canopy ? 'vec3(.031,.028,.020)' : 'vec3(.084,.072,.058)'};
        ${canopy ? `
          float plank=fract(grind.y*4.35);
          float join=1.-smoothstep(.007,.065,min(plank,1.-plank));
          float grain=sin(grind.y*247.+sin(grind.x*.88)*3.+sin(grind.x*2.96)*1.37);
          float weather=.5+.5*sin(grind.x*.81+cos(grind.y*28.5));
          vec3 heartwood=mix(vec3(.042,.048,.040),vec3(.082,.073,.052),weather);
          diffuseColor.rgb=mix(diffuseColor.rgb,heartwood*(.89+.095*grain),.71)*(1.-.34*join);
        ` : ''}
      `);
    };
    this.surfaces.weatherBoards(boardMat,w,l,canopy);
    boardMat.customProgramCacheKey=()=> canopy ? 'evo-canopy-kickboards' : 'evo-scuffed-kickboards';
    const glassLook={neon:[.16,.26],ocean:[.12,.15],favela:[.13,.36],ice:[.19,.23],pro:[.11,.19],moss:[.13,.29]}[this.theme];
    const glassMat = new THREE.MeshPhysicalMaterial({ color: c.glow, transparent: true, opacity:glassLook[0], roughness:glassLook[1], clearcoat:.55,depthWrite:false });
    glassMat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 sheetPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nsheetPoint=position;');
      shader.fragmentShader='varying vec3 sheetPoint;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.4);
        vec2 pane=vec2(sheetPoint.x,sheetPoint.y);
        vec2 ribbon=vec2(pane.x*17.+pane.y*7.,pane.y*5.2);
        float faint=fract(sin(dot(floor(ribbon),vec2(12.9898,78.233)))*43752.763);
        float scratch=smoothstep(.79,.93,faint)*(1.-smoothstep(.025,.14,abs(fract(ribbon.x)-.5)));
        float reflection=smoothstep(.62,.89,abs(sin(pane.y*2.7+pane.x*.36))) * .024;
        totalEmissiveRadiance+=diffuseColor.rgb*(grazing*(reflection+.037)+scratch*grazing*.023);
      `);
    };
    glassMat.customProgramCacheKey=()=> 'evo-glass-grazing-reflection';
    const railMat = glow(c.glow,(this.theme==='neon' ? 1.05 : 1.45)*c.emissive);
    this.lighting.bind(railMat,{color:'line',emissive:'line'},{emissiveIntensity:'lamps'});
    this.lighting.bind(glassMat,{color:'rim',emissive:'rim'},{opacity:'lamps'});
    const glassTop = 5.1;
    const solid=new ArenaPropBatch(this.group), fittings=new ArenaPropBatch(this.group);
    const gridPositions=[],gridUV=[];
    const addGrid=(width,bottom,top,x,z,yaw) => {
      const nx=Math.sin(yaw),nz=Math.cos(yaw);
      const corner=(u,y) => {
        gridPositions.push(x+u*nz-.125*nx,y,z-u*nx-.125*nz);
        gridUV.push(u,y);
      };
      const h=width*.5;
      for (const [u,y] of [[-h,bottom],[h,bottom],[h,top],[-h,bottom],[h,top],[-h,top]]) corner(u,y);
    };
    const segment = (width, x, z, yaw) => {
      addGrid(width,.98,glassTop,x,z,yaw);
      solid.box(boardMat,x,.475,z,width,.95,.2,yaw);
      addMesh(this.group, new THREE.BoxGeometry(width, glassTop - .95, .11), glassMat,
        [x, (glassTop + .95) / 2, z], [0, yaw, 0], false);
      fittings.put(fittings.cube,boardMat,x-Math.sin(yaw)*.055,.135,z-Math.cos(yaw)*.055,
        width,.31,.14,.34,yaw,0,'YXZ');
      for (const y of [.96, glassTop]) {
        fittings.box(railMat,x,y,z,width,.045,.2,yaw);
      }
      this.stadium.cageBay(x,z,Math.sin(yaw),Math.cos(yaw),yaw,width);
    };
    const r = this.cornerRadius;
    const endWidth = w - r - goalHalfWidth;
    for (const side of [-1, 1]) {
      segment((l-r)*2,side*(w+.1),0,side*Math.PI/2);
      for (const x of [-1, 1]) {
        segment(endWidth, x*(goalHalfWidth+endWidth/2), side*(l+.1), side<0 ? Math.PI:0);
        const segments = 8;
        for (let i = 0; i < segments; i++) {
          const angle = (i+.5)*Math.PI/(2*segments);
          const nx = x*Math.cos(angle), nz = side*Math.sin(angle);
          const arcSize = 2*(r+.11)*Math.sin(Math.PI/(4*segments)) + .025;
          segment(arcSize,x*(w-r)+nx*(r+.1),side*(l-r)+nz*(r+.1),Math.atan2(nx,nz));
        }
      }
      addMesh(this.group, new THREE.BoxGeometry(goalHalfWidth * 2, glassTop - goalHeight, .12), glassMat,
        [0, (glassTop + goalHeight) / 2, side * (l + .1)], [0, 0, 0], false);
      addGrid(goalHalfWidth*2,goalHeight,glassTop,0,side*(l+.1),side===1 ? 0 : Math.PI);
      fittings.box(railMat,0,glassTop,side*(l+.1),goalHalfWidth*2,.045,.18);
      for (let bay = 0; bay <= 8; bay++) {
        const z = -(l-r) + bay * (l-r) / 4;
        fittings.box(railMat,side*(w+.1),glassTop/2,z,.095,glassTop,.095);
      }
    }
    solid.finish({castShadow:true,receiveShadow:true});
    fittings.finish({receiveShadow:true});
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(gridPositions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(gridUV,2));
    const material=new THREE.ShaderMaterial({
      uniforms:{tint:{value:new THREE.Color(c.glow)},gain:{value:this.theme==='neon' ? .20 : .12},time:this.environment.time,
        style:{value:['neon','ocean','favela','ice','moss','pro'].indexOf(this.theme)},...this.lighting.uniforms},
      vertexShader:`varying vec2 vGrid;varying vec3 glassWorld;void main(){vGrid=uv;
        glassWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:ARENA_GOAL_SURFACE+`uniform vec3 tint;uniform float gain;uniform float time;uniform int style;varying vec2 vGrid;
        varying vec3 glassWorld;
        void main(){vec2 cell=abs(fract(vGrid*2.35+.5)-.5);float line=smoothstep(.465,.499,max(cell.x,cell.y));
        if(style==0) line*=.64+.65*exp(-17.*abs(fract(vGrid.x*.15-time*.22)-.5));
        if(style==1) line=smoothstep(.475,.498,abs(fract(vGrid.x*.43)-.5))*.68+exp(-8.*abs(vGrid.y-1.1-.18*sin(vGrid.x*1.8+time*1.8)))*.58;
        if(style==2) line=max(smoothstep(.46,.5,abs(fract(vGrid.x*1.75)-.5)),step(vGrid.y,1.31)*.51);
        if(style==3) line*=.7+max(0.,1.6-vGrid.y)*.85;
        if(style==4) line=max(smoothstep(.465,.495,abs(fract((vGrid.x+vGrid.y*.54)*1.3)-.5))*.53,line*.48);
        if(style==5) line=smoothstep(.48,.5,abs(fract(vGrid.x*.47)-.5))+.52*exp(-16.*abs(vGrid.y-2.36));
        float coastal=style==1 ? pow(1.-abs(sin(vGrid.x*2.1+sin(vGrid.y*2.4-time)*.63+time*.74)),12.)*.07 : 0.;
        float projection=arenaCue*arenaProjection(glassWorld,1.);
        gl_FragColor=vec4(mix(tint,arenaCueTint,arenaCue),min(.82,line*gain+coastal+projection*.61));
        #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false
    });
    this.group.add(new THREE.Mesh(geometry,material));
    this.lighting.bind(material.uniforms.tint,{value:'line'});
    this.lighting.bind(material.uniforms.gain,{}, {value:'lamps'});
  }
  makeScoreboards(c) {
    this.scoreCanvas = document.createElement('canvas');
    this.scoreCanvas.width = 512;
    this.scoreCanvas.height = 192;
    this.scoreTexture = new THREE.CanvasTexture(this.scoreCanvas);
    this.scoreTexture.colorSpace = THREE.SRGBColorSpace;
    const display = new THREE.MeshBasicMaterial({ map: this.scoreTexture, toneMapped: false });
    const frame = glow(c.glow, .78);
    this.lighting.bind(frame,{color:'line',emissive:'line'},{emissiveIntensity:'lamps'});
    for (const end of [-1, 1]) {
      const jungle=this.theme==='moss';
      const z = end * (this.halfLength + (jungle ? 2.46 : 6));
      const y=jungle ? 6.7 : 7.85, caseMat=mat(c.wall,.48,.31);
      addMesh(this.group,new THREE.BoxGeometry(8.20,3.18,.67),caseMat,[0,y,z],[0,0,0],false);
      addMesh(this.group,new THREE.BoxGeometry(7.89,2.94,.16),frame,[0,y,z-end*.34],[0,0,0],false);
      addMesh(this.group,new THREE.PlaneGeometry(7.64,2.8),display,[0,y,z-end*.436],[0,end===1 ? Math.PI : 0,0],false);
      const supports=new ArenaPropBatch(this.group);
      for (const side of [-1,1]) {
        const x=side*4.48;
        const freestanding=this.openAir;
        supports.box(caseMat,x,freestanding ? y*.5 : y-.29,z,.59,freestanding ? y : 1.78,.44);
        for (const dy of [-.66,-.36,-.06,.24]) {
          supports.box(this.stadium.indicator,x,y+dy,z-end*.231,.38,.045,.038);
        }
        supports.bar(this.stadium.metal,[side*3.17,y+1.55,z],[side*5.27,y+3.24,z+end*1.45],.057);
        supports.bar(this.stadium.metal,[x,y+.48,z],[side*5.43,y+2.52,z+end*1.45],.053);
      }
      supports.finish();
    }
    this.ribbonCanvas=document.createElement('canvas');
    this.ribbonCanvas.width=512;
    this.ribbonCanvas.height=64;
    this.ribbonTexture=new THREE.CanvasTexture(this.ribbonCanvas);
    this.ribbonTexture.colorSpace=THREE.SRGBColorSpace;
    const ribbon=new THREE.MeshBasicMaterial({map:this.ribbonTexture,toneMapped:false});
    ribbon.onBeforeCompile=shader=>{
      shader.uniforms.ribbonClock=this.lighting.time;
      shader.fragmentShader='uniform float ribbonClock;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float led=.91+.09*sin(vMapUv.y*201.);
        float scan=exp(-44.*abs(fract(vMapUv.x-ribbonClock*.12)-.5));
        diffuseColor.rgb=diffuseColor.rgb*led+scan*vec3(.024,.052,.097);
      `);
    };
    ribbon.customProgramCacheKey=()=> 'evo-scoreboard-ribbon';
    const openAir=this.openAir;
    const y=openAir ? .45 : VENUE_STRUCTURE[this.theme].level-.34;
    const spans=openAir ? [-11,10.5] : [-16,0,16];
    for (const side of [-1,1]) for (const z of spans) {
      const x=side*(this.halfWidth+(openAir ? 1.95 : 1.03)), width=openAir ? 7.85 : 15.6;
      addMesh(this.group,new THREE.BoxGeometry(.16,.56,width+.17),frame,[x,y,z],[0,0,0],false);
      addMesh(this.group,new THREE.PlaneGeometry(width,.47),ribbon,[x-side*.09,y,z],[0,-side*Math.PI/2,0],false);
    }
    this.lastScore = null;
    this.updateScore(0, 0);
  }
  updateScore(blue,red,clock='FREE PLAY') {
    const score=`${blue}   –   ${red}`;
    const frame=`${score} ${clock}`;
    if (this.lastScore===frame) return;
    this.lastScore=frame;
    const ctx = this.scoreCanvas.getContext('2d');
    ctx.fillStyle = '#111b37';
    ctx.fillRect(0, 0, 512, 192);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a7d9ff';
    ctx.font = '700 27px Arial';
    ctx.fillText(ARENA_NAMES[this.theme].toUpperCase(), 256, 39);
    ctx.fillStyle = '#f2fcff';
    ctx.font = '900 86px Arial';
    ctx.fillText(score, 256, 103);
    ctx.fillStyle='#a7d9ff';
    ctx.font='700 25px monospace';
    ctx.fillText(clock,256,162);
    this.scoreTexture.needsUpdate = true;
    const ribbon=this.ribbonCanvas.getContext('2d');
    ribbon.fillStyle='#0c172b';
    ribbon.fillRect(0,0,512,64);
    ribbon.fillStyle='#2665a8';
    ribbon.fillRect(0,58,512,2);
    ribbon.textAlign='center';
    ribbon.textBaseline='middle';
    ribbon.font='700 26px monospace';
    ribbon.fillStyle='#d7edff';
    ribbon.fillText(`BLUE  ${blue}    ${clock}    ${red}  RED`,256,32);
    this.ribbonTexture.needsUpdate=true;
  }
}

class Game {
  constructor() {
    this.canvas = document.querySelector('#game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); this.renderer.setSize(innerWidth, innerHeight); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.autoUpdate=false; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.14;
    this.shadowClock=0;
    this.arenaPost=new ArenaPostProcessing(this.renderer);
    this.scene = new THREE.Scene(); this.cameraThree = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, .1, 160);
    this.input = new Input(); this.audio = new GameplayAudio(); this.arena = new Arena(this.scene); this.ball = new Ball(this.scene);
    this.keeperSystem = new SystemKeepers(this.scene);
    this.ballView = new BallPresentation(this.scene,this.ball);
    this.egoFlow = new EgoFlow();
    this.aimGuide = new AimGuide(this.scene);
    this.postGoal = new PostGoalSequence(this.scene);
    this.lobbyRoom = new LobbyLockerRoom(this.scene);
    this.lobbyStage = this.lobbyRoom.root;
    this.lockerAccent=new CelebrationSignature(this.lobbyStage);
    this.profile = new PlayerRankProfile();
    this.player = new Player(this.scene, this.ball, { color: 0x314a94, name: 'NovaStriker', number: 7 });
    this.lobbyRoom.setJersey(this.player.visual);
    this.trainingTeammate = new Player(this.scene,this.ball,{ color:0x314a94, skin:0xa86748, hair:0x253046, hairStyle:'crop', name:'Rook', number:2 });
    this.opponent = new Player(this.scene,this.ball,{ color:0xef4c5a, skin:0xeaba96, hair:0x4f2634, hairStyle:'spiked', team:'red', name:'Nexus', number:8 });
    this.practicePlayers = [this.player];
    this.duelPlayers = [this.player,this.opponent];
    this.trainingPlayers = [...this.practicePlayers,this.trainingTeammate,this.opponent];
    this.actors = this.trainingPlayers;
    this.teamTactics = { blue: new TeamTactics('blue'), red: new TeamTactics('red') };
    this.brains = new Map([[this.opponent,new UtilityBot(this.opponent,this.teamTactics.red)]]);
    this.camera = new ActionCamera(this.cameraThree);
    this.ballFrustum = new THREE.Frustum();
    this.viewProjection = new THREE.Matrix4();
    this.ballBounds = new THREE.Sphere(this.ball.position, this.ball.radius);
    this.cosmetics = new CosmeticEffects(this.scene);
    this.collection = new CosmeticCollection(this.profile,()=>{ this.refreshProfile(); this.locker?.syncCosmetics(); });
    this.lobbyCamera = new LobbyCamera(this.cameraThree, this.player.group, document.getElementById('locker-preview'),this.lobbyRoom);
    this.rewards = new RewardsShop(document.getElementById('rewards-panel'),document.getElementById('customization-panel'),
      this.collection,new CosmeticPreview(()=>this.locker?.appearance()),{
        show:item=>{
          if (item.type==='ball') this.lobbyRoom.previewBall(item);
          if (item.type==='celebration') {
            this.lobbyCamera.showCelebrationPreview(item.pose);
            this.player.visual.celebrate(item.pose);
            this.lockerAccent.start(item.pose,item.color);
          }
        },
        stop:item=>{
          if (item.type==='ball') this.lobbyRoom.hidePreviewBall();
          if (item.type==='celebration') {
            this.lobbyCamera.showCelebrationPreview();
            this.player.visual.resetAnimation();
            this.lockerAccent.clear();
          }
        }
      },{
        preview:new CosmeticPreview(),anchor:this.lobbyRoom.shopAnchor,light:this.lobbyRoom.shopLight,
        renderer:this.renderer,camera:this.cameraThree,
        setManifest:tier=>this.lobbyRoom.setShopManifest(tier),
        notice:message=>this.lobbyNotice(message),
        present:open=>{
          this.lobbyRoom.presentCrate(open);
          this.lobbyCamera.opening=open;
        }
      });
    this.controlHud = new ControlKeycaps(this.input, document.getElementById('control-keys'));
    this.training = new TrainingSession(this, document.getElementById('training-guide'));
    this.locker = new EvoLocker(document.getElementById('customization-panel'),this.player.visual,{
      collection:this.collection,
      focusFace:active=>{ this.lobbyCamera.closeup=active; },
      sectionChanged:section=>{
        this.lobbyCamera.setLockerSection(section);
        this.rewards.selectLocker(section);
      }
    });
    this.mode = 'practice';
    this.lastRandomArena = null;
    this.playing = false;
    this.matchTime = 0;
    this.blue = this.red = 0;
    this.goalPause = this.kickoffTime = 0;
    this.last = performance.now();
    this.ui = this.collectUI();
    this.walletCounter=new WalletCounter(this.ui.coins);
    this.summary = new MatchSummary(this.ui.end);
    paintStaticIcons();
    this.settings = new EvoSettings(document.getElementById('settings-panel'), this.input,
      options => this.applySettings(options), () => this.selectTab(this.beforeSettings ?? 'play'),this.rewards.preview);
    this.privateMatch=new PrivateMatch(this);
    this.identity=new DisplayName(this);
    this.bindUI(); this.resize(); addEventListener('resize', () => this.resize());
    this.showLobby(); requestAnimationFrame((time) => this.loop(time));
    const invite=new URLSearchParams(location.search).get('room')?.toUpperCase();
    if (invite && /^[A-Z2-9]{6}$/.test(invite)) { this.setMode('private'); this.privateMatch.open(invite); }
  }
  collectUI() {
    const ids = {
      lobby: 'lobby', hud: 'hud', reticle: 'reticle', end: 'end-screen', blue: 'blue-score',
      red: 'red-score', time: 'match-time', state: 'match-state', stamina: 'stamina-fill',
      staminaVal: 'stamina-value', staminaWrap:'stamina-wrap', driveLabel:'drive-label', ego:'ego-flow', toast: 'toast', kickoff: 'kickoff', objective: 'objective-text',
      arenaName: 'arena-name', finalBlue: 'final-blue', finalRed: 'final-red',
      power: 'kick-power', powerLabel: 'kick-label', powerFill: 'kick-fill',
      ballLocator: 'ball-locator', ballArrow: 'ball-arrow', finishHint: 'finish-hint',
      rankPoints: 'rank-points', xp: 'profile-xp', coins: 'coin-value',
      pause: 'pause-screen', goalExtra: 'goal-extra', skipReplay: 'skip-replay',
      goalTitle:'goal-title', goalScorer:'goal-scorer', goalSpeed:'goal-speed', goalFade:'goal-fade',
      keeperFeed:'keeper-feed',
      endTitle: 'end-title', endSummary: 'end-summary', lobbyNotice: 'lobby-notice'
    };
    const elements = Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, document.getElementById(id)]));
    return elements;
  }
  bindUI() {
    const wakePitchAudio=event=>{
      if (this.playing && event.isTrusted && !event.repeat && this.audio.context?.state!=='running') this.audio.unlock();
    };
    document.addEventListener('keydown',wakePitchAudio,true);
    document.addEventListener('pointerup',wakePitchAudio,true);
    document.addEventListener('visibilitychange',()=>{
      if (this.playing && document.visibilityState==='visible' && this.audio.context) this.audio.unlock();
    });
    document.querySelectorAll('.nav-tab').forEach((button) => button.addEventListener('click', () => {
      this.selectTab(button.dataset.tab);
    }));
    document.querySelector('.lobby-title').addEventListener('click', (event) => { event.preventDefault(); this.selectTab('play'); });
    this.bindModePicker();
    document.querySelector('#play-button').addEventListener('click', () => this.mode==='private' ? this.privateMatch.open() : this.start());
    document.querySelector('#exit-button').addEventListener('click', () => this.togglePause());
    document.getElementById('resume-match').addEventListener('click', () => this.togglePause());
    document.getElementById('leave-match').addEventListener('click', () => this.showLobby());
    document.getElementById('training-button').addEventListener('click', () => { this.trainingReturnMode = this.mode; this.mode = 'training'; this.start(); });
    this.ui.skipReplay.addEventListener('click', () => this.skipReplay());
    document.querySelector('#return-button').addEventListener('click', () => this.showLobby(true));
    document.querySelector('#play-again').addEventListener('click', () => {
      if (this.mode!=='private') this.start();
      else this.showLobby(true);
    });
  }
  bindModePicker() {
    const picker = document.getElementById('mode-picker');
    const toggle = document.getElementById('mode-toggle');
    const panel = document.getElementById('mode-options');
    const options = [...panel.querySelectorAll('[data-mode]')];
    this.closeModes = (restoreFocus = false) => {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded','false');
      if (restoreFocus) toggle.focus();
    };
    toggle.addEventListener('click',()=>{
      if (!panel.hidden) { this.closeModes(); return; }
      panel.hidden = false;
      toggle.setAttribute('aria-expanded','true');
      options.find(button=>button.dataset.mode===this.mode)?.focus();
    });
    for (const button of options) button.addEventListener('click',()=>{
      this.setMode(button.dataset.mode);
      this.closeModes(true);
    });
    picker.addEventListener('keydown',event=>{
      if (panel.hidden) return;
      if (event.key==='Escape') { event.preventDefault(); this.closeModes(true); }
      else if (event.key==='ArrowDown' || event.key==='ArrowUp') {
        event.preventDefault();
        const index=options.indexOf(document.activeElement);
        const step=event.key==='ArrowDown' ? 1 : -1;
        const next=index<0 ? (step===1 ? 0 : options.length-1) : (index+options.length+step)%options.length;
        options[next].focus();
      }
    });
    picker.addEventListener('focusout',event=>{
      if (!panel.hidden && event.relatedTarget && !picker.contains(event.relatedTarget)) this.closeModes();
    });
    document.addEventListener('click',event=>{
      if (!panel.hidden && !picker.contains(event.target)) this.closeModes();
    });
  }
  selectTab(tab) {
    if (tab === this.tab) return;
    this.closeModes();
    if (tab === 'settings') { this.beforeSettings = this.tab; this.settings.open(); }
    this.tab = tab;
    for (const button of document.querySelectorAll('.nav-tab')) {
      const active = button.dataset.tab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    for (const panel of document.querySelectorAll('.tab-panel')) panel.classList.toggle('active', panel.id === `${tab}-panel`);
    const locker = tab === 'customization';
    if (!locker) this.locker.stopAuraPreview();
    this.ui.lobby.classList.toggle('locker-open', locker);
    this.ui.lobby.classList.toggle('full-menu-open',tab === 'rewards' || tab === 'settings');
    this.lobbyCamera.setTab(tab);
    this.privateMatch?.renderRoom();
    this.rewards.activate(tab);
    if (locker) this.rewards.selectLocker(this.locker.section);
    if (tab === 'settings') document.querySelector('.settings-workspace').focus();
  }
  applySettings(options) {
    this.options = options;
    this.autoScale=options.resolution==='auto' ? new AdaptiveResolution(Math.min(devicePixelRatio,1.5)) : null;
    this.renderer.setPixelRatio(this.autoScale?.scale ?? Number(options.resolution));
    this.arenaPost.setScale(this.renderer.getPixelRatio());
    this.renderer.shadowMap.enabled = options.shadows === 'on';
    this.renderer.shadowMap.needsUpdate=true;
    this.audio.setVolume(options.master/100);
    this.camera.configure(ACTION_CAMERA_DEFAULTS);
    for (const key of Object.keys(EVO_BINDINGS)) this.input.bindings[key] = options[key];
    this.input.clear();
  }
  get timedMatch() { return isAIMatch(this.mode) || this.mode==='private'; }
  modeLabel() { return this.mode==='private' ? 'Private match' : isAIMatch(this.mode) ? '1v1 vs AI' : 'Practice'; }
  setMode(mode) {
    this.mode=mode;
    for (const option of document.querySelectorAll('#mode-options [data-mode]')) option.setAttribute('aria-pressed',String(option.dataset.mode===mode));
    document.getElementById('mode-current').textContent=this.modeLabel();
    document.querySelector('#play-button > span').textContent=mode==='private' ? 'ROOMS' : 'PLAY';
    document.querySelector('#play-button small').textContent=this.timedMatch ? `1v1 · ${formatMatchTime(MATCH_DURATION_SECONDS)}` : 'Free play';
  }
  activePlayers() {
    if(this.mode==='private')return this.privateMatch.active??this.duelPlayers;
    return this.timedMatch ? this.duelPlayers : this.mode==='training' ? this.trainingPlayers : this.practicePlayers;
  }
  togglePause() {
    if (!this.playing) return;
    this.paused = !this.paused;
    if (!this.paused && this.audio.context?.state!=='running') this.audio.unlock();
    this.audio.setLive((this.mode==='private' || !this.paused) && this.kickoffTime === 0 && this.goalPause === 0);
    this.ui.pause.hidden = !this.paused;
    this.ui.pause.inert = !this.paused;
    this.input.clear();
    if (this.paused) document.getElementById('resume-match').focus?.();
  }
  skipReplay() {
    if (this.mode==='private' && this.privateMatch.guest) { this.privateMatch.requestSkip(); return; }
    if (this.playing && !this.paused && this.postGoal.stage === 'replay') {
      this.input.clear();
      if (this.arena.lighting.release()) {
        this.postGoal.stage='restoring';
        this.ui.skipReplay.hidden=true;
      } else this.resetKickoff();
    }
  }
  refreshProfile() {
    renderRankBadges(this.profile);
    this.lobbyRoom.setBall(this.collection.equipped('ball'));
    this.ui.rankPoints.textContent = `${this.profile.points} RP`;
    this.ui.xp.textContent = `${this.profile.xp.toLocaleString()} XP`;
    this.walletCounter.set(this.profile.coins);
  }

  separatePlayers() {
    const players = this.activePlayers();
    for (let a = 0; a < players.length; a++) {
      for (let b = a + 1; b < players.length; b++) {
        const first = players[a], second = players[b];
        if (first.movement.isStunned || second.movement.isStunned) continue;
        const axis = second.position.clone().sub(first.position).setY(0);
        const distance = axis.length();
        const contact = first.movement.settings.bodyRadius + second.movement.settings.bodyRadius;
        if (distance >= contact) continue;
        if (distance < .0001) axis.set(1, 0, 0);
        else axis.multiplyScalar(1 / distance);
        const amount = (contact - distance) * .51;
        first.position.addScaledVector(axis, -amount);
        second.position.addScaledVector(axis, amount);
        first.movement.clampToArena(this.arena);
        second.movement.clampToArena(this.arena);
      }
    }
  }
  showScreen(active) {
    for (const screen of [this.ui.lobby, this.ui.hud, this.ui.end]) {
      screen.classList.toggle('hidden', screen !== active);
      screen.inert = screen !== active;
    }
    this.ui.reticle.classList.toggle('hidden', active !== this.ui.hud);
    this.aimGuide.group.visible = false;
    this.ui.power.hidden = this.ui.ballLocator.hidden = this.ui.finishHint.hidden = true;
    this.ui.keeperFeed.hidden=true;
    this.clearCinematic();
    this.ui.pause.hidden = true;
    this.ui.pause.inert = true;
    this.paused = false;
    document.body.classList.toggle('in-match', active === this.ui.hud);
  }
  lobbyNotice(text) { this.ui.lobbyNotice.textContent = text; this.ui.lobbyNotice.classList.add('show'); clearTimeout(this.lobbyNoticeTimer); this.lobbyNoticeTimer = setTimeout(() => this.ui.lobbyNotice.classList.remove('show'), 2400); }
  selectArena() {
    const choice = this.options.arena;
    if (Object.hasOwn(ARENA_NAMES,choice)) return choice;
    const pool = Object.keys(ARENA_NAMES).filter((arena) => arena !== this.lastRandomArena);
    this.lastRandomArena = pool[Math.floor(Math.random() * pool.length)];
    return this.lastRandomArena;
  }
  start(arena) {
    if (this.playing) return;
    if (this.mode==='private' && !this.privateMatch.started) return;
    this.closeModes();
    this.audio.unlock();
    this.audio.setLive(false);
    this.scene.remove(this.lobbyStage);
    this.scene.add(this.arena.group);
    this.arena.build(arena ?? this.selectArena());
    const far={ocean:310,moss:250}[this.arena.theme];
    this.cameraThree.near=far ? .24 : .1;
    this.cameraThree.far=far ?? 160;
    this.cameraThree.updateProjectionMatrix();
    this.renderer.toneMappingExposure = this.arena.style.exposure;
    this.playing = true;
    this.matchTime=this.timedMatch ? MATCH_DURATION_SECONDS : 0;
    this.blue = this.red = this.goalPause = 0;
    this.lobbyStage.visible = false;
    this.arena.group.visible = true;
    this.ball.mesh.visible = true;
    const active = this.activePlayers();
    this.keeperSystem.configure(this.mode==='practice' || this.mode==='training');
    this.liveActors = active;
    this.stats = new MatchStats(active);
    this.player=this.mode==='private' ? this.privateMatch.me : this.duelPlayers[0];
    if(this.mode!=='private')this.identity.assign(this.player,'Nexus');
    this.dribbleRoutes = new Map(active.map(actor=>[actor,actor===this.player ? this.egoFlow : new EgoFlow()]));
    this.ball.stats = this.stats;
    for (const actor of this.actors) actor.group.visible = active.includes(actor);
    this.matchRanked = isAIMatch(this.mode) && this.options.difficulty === 'rank';
    this.matchDifficulty = this.profile.difficulty(this.options.difficulty);
    this.cosmetics.apply(this.collection,this.ball);
    this.goalPose = this.collection.equipped('celebration')?.pose ?? 0;
    for (const actor of active) actor.group.scale.setScalar(1);
    this.renderer.shadowMap.needsUpdate=true;
    this.locker.apply(this.player.team);
    if (this.mode==='training') {
      this.trainingTeammate.visual.setUniform(...(this.locker.squadColors('blue') ?? ['#314a94','#ffcf65']));
    }
    for (const actor of active) actor.label.visible=true;
    this.input.clear();
    this.ui.arenaName.textContent = ARENA_NAMES[this.arena.theme].toUpperCase();
    this.showScreen(this.ui.hud);
    this.resetKickoff();
    if (this.mode === 'training') this.training.start();
    document.getElementById('pause-heading').textContent=this.mode==='private' ? 'MATCH MENU' : 'PAUSED';
    document.querySelector('#exit-button span').textContent=this.mode==='private' ? 'MENU' : 'PAUSE';
    document.getElementById('play-again').textContent=this.mode==='private' ? 'ROOM LOBBY' : 'PLAY AGAIN';
    if (this.mode!=='training') this.toast(this.mode==='private' ? (active.length===4?'PRIVATE 2V2':'PRIVATE 1V1') : isAIMatch(this.mode) ? (this.matchRanked ? `1V1 · ${this.profile.name.toUpperCase()}` : '1V1 EXHIBITION') : 'PRACTICE');
  }
  showLobby(keepRoom=false) {
    this.playing = false;
    if (!keepRoom) this.privateMatch.close();
    this.player=this.duelPlayers[0];
    this.identity.assign(this.player,'Nexus');
    this.goalPause = 0;
    this.postGoal.reset();
    this.arena.resetGoal();
    this.keeperSystem.hide();
    this.ball.stats = null;
    if (this.mode === 'training') this.setMode(this.trainingReturnMode ?? 'practice');
    this.audio.setLive(false);
    this.cosmetics.clear();
    this.training.stop();
    this.input.clear();
    this.showScreen(this.ui.lobby);
    this.lobbyStage.visible = true;
    this.arena.group.visible = false;
    this.scene.remove(this.arena.group);
    this.scene.add(this.lobbyStage);
    this.scene.background = new THREE.Color(0x0b0d12);
    this.renderer.toneMappingExposure = 1.02;
    this.scene.fog = new THREE.Fog(0x0b0d12, 10, 25);
    this.cameraThree.near=.1;
    this.cameraThree.far=160;
    this.player.reset(0, 0, 0);
    if (this.privateMatch.session) this.opponent.reset(0,0,0);
    this.player.group.scale.setScalar(1.35);
    this.locker.apply();
    this.refreshProfile();
    this.selectTab('play');
    this.player.label.visible = false;
    this.ball.reset();
    this.ballView.reset(false);
    this.cosmetics.clear();
    this.ball.mesh.visible = false;
    for (const actor of this.actors.slice(1)) actor.group.visible = false;
    this.privateMatch.renderRoom();
    this.lobbyCamera.update(0, true);
  }
  resetKickoff() {
    this.goalPause = 0;
    this.ball.reset();
    this.ballView.reset(true);
    this.stats.restartPlay();
    this.audio.setLive(false);
    for (const tracker of this.dribbleRoutes.values()) tracker.reset();
    this.egoFlash = 0;
    this.ui.ego.hidden = true;
    this.ui.staminaWrap.classList.remove('has-ego-flow');
    this.cosmetics.clear();
    this.postGoal.reset();
    this.arena.resetGoal();
    this.arena.grass.reset();
    this.clearCinematic();
    this.keeperFeedTime=0;
    this.ui.keeperFeed.hidden=true;
    if (this.mode==='private') this.privateMatch.resetKickoff();
    this.duelPlayers[0].reset(0,-3.8);
    this.keeperSystem.reset(this.arena,this.profile.difficulty('hard'));
    this.trainingTeammate.reset(-7,-7.5);
    this.opponent.reset(0,3.8,Math.PI);
    for (const tactic of Object.values(this.teamTactics)) tactic.reset();
    for (const brain of this.brains.values()) brain.reset(this.matchDifficulty);
    this.kickoffTime = this.timedMatch ? 3 : 0;
    updateClockText(this.ui.kickoff,this.kickoffTime ? '3' : '');
    this.ui.kickoff.classList.toggle('show',this.kickoffTime>0);
    this.ui.state.textContent = this.kickoffTime ? 'KICKOFF' : this.mode==='training' ? 'TRAINING' : 'FREE PLAY';
    this.camera.reset(this.player, this.arena);
    this.postGoal.replay.record(this);
    this.updateUI();
  }
  clearCinematic() {
    this.ui.goalExtra.hidden = this.ui.skipReplay.hidden = true;
    this.ui.goalFade.style.opacity = 0;
    this.ui.hud.classList.remove('is-cinematic');
    this.ui.reticle.classList.remove('is-cinematic');
  }
  keeperSave(keeper,kind) {
    if (!this.stats.save(keeper)) return;
    const team=keeper.team;
    this.ui.keeperFeed.textContent = `${team.toUpperCase()} GK · ${kind.toUpperCase()} · ${this.stats.keeperSaves[team]}`;
    this.ui.keeperFeed.hidden=false;
    this.keeperFeedTime=1.75;
  }
  scoreGoal(team) {
    if (!this.playing || this.goalPause > 0 || this.kickoffTime > 0) return;
    if (team === 'blue') this.blue++;
    else this.red++;
    const lastTouch = this.stats.lastTouch;
    const scorer = this.stats.goal(team);
    this.goalPause = 1;
    this.postGoal.start(this,team,scorer,lastTouch);
    this.audio.setLive(false);
    this.ui.kickoff.classList.remove('show');
    this.ui.state.textContent = 'GOAL';
    this.ui.reticle.classList.add('is-cinematic');
    this.ui.ballLocator.hidden = this.ui.power.hidden = true;
    this.aimGuide.group.visible = false;
    this.updateUI();
  }
  toast(text) { this.ui.toast.textContent = text; this.ui.toast.classList.add('show'); clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => this.ui.toast.classList.remove('show'), 1050); }
  updateUI() {
    const write=(element,value)=>{ if (element.textContent!==String(value)) element.textContent=value; };
    write(this.ui.blue,this.blue);
    write(this.ui.red,this.red);
    const timed = this.timedMatch;
    this.ui.time.hidden = !timed;
    const clock=timed ? formatMatchTime(this.matchTime) : 'FREE PLAY';
    this.arena.updateScore(this.blue,this.red,clock);
    if (timed) updateClockText(this.ui.time,clock);
    this.ui.stamina.style.width = `${this.player.stamina}%`;
    write(this.ui.staminaVal,Math.round(this.player.stamina));
    const {shielding,shieldTime,shieldRecharge,shieldNeedsRelease} = this.player.movement;
    const ownsBall = this.ball.owner === this.player;
    const secondsLeft = (seconds) => (Math.ceil(seconds*10-1e-6)/10).toFixed(1);
    let driveLabel = 'DRIVE';
    if (shieldRecharge > 0) driveLabel = `SHIELD RECHARGING · ${secondsLeft(shieldRecharge)}s`;
    else if (shielding) driveLabel = `SHIELD · ${secondsLeft(shieldTime)}s`;
    else if (ownsBall && shieldNeedsRelease) driveLabel = `RELEASE ${Input.label(this.input.bindings.guard)} TO SHIELD`;
    else if (ownsBall && shieldTime < SHIELD.duration) driveLabel = `SHIELD LEFT · ${secondsLeft(shieldTime)}s`;
    if (this.ui.driveLabel.textContent !== driveLabel) this.ui.driveLabel.textContent = driveLabel;
    this.ui.staminaWrap.classList.toggle('has-shield',shielding);
    this.ui.ego.hidden = this.egoFlash <= 0;
    this.ui.staminaWrap.classList.toggle('has-ego-flow',this.egoFlash > 0);
    const kicks = this.player.kicks;
    const charge = !this.goalPause && this.ball.owner === this.player ? kicks.charge : null;
    this.ui.power.hidden = !charge;
    if (charge) {
      const power = Math.round(kicks.power * 100);
      this.ui.power.dataset.kick = charge.key;
      const kind = charge.key === 'i' ? kicks.shotType(this.camera) : '';
      const label = kind === 'chip' ? 'CHIP' : kind === 'finesse' ? 'FINESSE SHOT' : kicks.label;
      write(this.ui.powerLabel,`${label} · ${power}%`);
      this.ui.powerFill.style.width = `${power}%`;
    }
    const owner = this.ball.owner;
    const hasBall = owner === this.player;
    const volley = this.player.isBallInVolleyRange;
    const firstTime = this.player.ballControl.isFirstTimeRange;
    const rebound = !owner && !this.goalPause && this.ball.distanceTo(this.player)<=2.05 ? kicks.reboundStrike(this) : null;
    this.ui.finishHint.hidden = hasBall || !(volley || firstTime || rebound) || this.goalPause > 0 || this.kickoffTime > 0;
    if (!this.ui.finishHint.hidden) {
      const aerial = rebound?.kind ?? (volley ? kicks.aerialKind() : '');
      const finish = ({bicycle:'BICYCLE KICK',scissor:'SCISSOR VOLLEY','dive-header':'DIVING HEADER',first:'HALF-VOLLEY'})[aerial] ?? aerial.toUpperCase();
      const cost=rebound ? ` · ${kicks.driveCost('i',rebound.kind)} DRIVE` : '';
      const hint = `${Input.label(this.input.bindings[rebound ? 'shoot' : 'finish'])} · ${finish || 'FIRST-TIME SHOT'}${cost}`;
      if (this.ui.finishHint.textContent !== hint) this.ui.finishHint.textContent = hint;
    }
    const move = this.player.movement;
    const burst = move.cooldown > 0 ? 'Cooling down' : move.stamina < (hasBall ? move.settings.burstCost : DRIVE_COST.press) ? 'Low drive' : '';
    const finishLabel = rebound?.kind==='first' ? 'Half-volley' : volley ? 'Volley' : '';
    if (this.displayVolley !== volley || this.displayOwner !== owner || this.displayBurst !== burst || this.displayFinish !== finishLabel) {
      this.controlHud.setContext(hasBall, finishLabel, burst);
      this.ui.reticle.classList.toggle('volley-ready', volley);
      this.displayVolley = volley;
      this.displayBurst = burst;
      this.displayFinish = finishLabel;
    }
    if (owner === this.displayOwner) return;
    this.displayOwner = owner;
    this.ui.objective.textContent = hasBall ? 'YOUR BALL' : owner ? `${owner.name.toUpperCase()} HAS THE BALL` : 'LOOSE BALL';
  }
  updateBallLocator() {
    this.viewProjection.multiplyMatrices(this.cameraThree.projectionMatrix, this.cameraThree.matrixWorldInverse);
    this.ballFrustum.setFromProjectionMatrix(this.viewProjection);
    this.ballBounds.radius = this.ball.radius*this.ballView.scale*1.22;
    const hidden = this.ballFrustum.intersectsSphere(this.ballBounds);
    this.ui.ballLocator.hidden = hidden;
    if (hidden) return;
    const point = this.ball.position.clone();
    const view = point.clone().applyMatrix4(this.cameraThree.matrixWorldInverse);
    const projected = point.project(this.cameraThree);
    let x = view.z < -.1 ? projected.x : view.x;
    let y = view.z < -.1 ? -projected.y : Math.max(Math.abs(view.y), .15);
    if (Math.abs(x) + Math.abs(y) < .01 || !Number.isFinite(x + y)) { x = 0; y = 1; }
    const scale = .45 / Math.max(Math.abs(x), Math.abs(y));
    this.ui.ballLocator.style.left = `${(x * scale + .5) * 100}%`;
    this.ui.ballLocator.style.top = `${(y * scale + .5) * 100}%`;
    this.ui.ballArrow.style.transform = `rotate(${Math.atan2(y * innerHeight, x * innerWidth)}rad)`;
  }
  endMatch() {
    if (!this.playing) return;
    this.playing = false;
    this.audio.setLive(false);
    this.input.clear();
    this.showScreen(this.ui.end);
    this.ballView.reset(false);
    this.ui.finalBlue.textContent = this.blue;
    this.ui.finalRed.textContent = this.red;
    this.winningTeam = this.blue===this.red ? null : this.blue>this.red ? 'blue' : 'red';
    const win=this.winningTeam===this.player.team;
    this.victoryTime = 2.5;
    for (const p of this.activePlayers().filter(p=>p.team===this.winningTeam)) p.visual.celebrate(p === this.player ? this.goalPose : 1);
    this.ui.endTitle.textContent = this.mode === 'practice' ? 'SESSION COMPLETE' : win ? 'VICTORY' : this.blue === this.red ? 'DRAW' : 'DEFEAT';
    const mvp = this.stats.best(this.winningTeam);
    const rewards = this.profile.finish(this.blue,this.red,this.mode,this.matchRanked,this.stats.rows.get(this.player),mvp === this.player);
    this.refreshProfile();
    this.summary.render(this,rewards,mvp);
  }
  update(dt, menuDt=dt) {
    if (!this.playing) {
      if (this.lobbyStage.visible) {
        this.walletCounter.step(menuDt);
        this.rewards.step(menuDt);
        this.locker.step(dt);
        this.lobbyRoom.step(menuDt);
        if (this.lobbyFade!==this.lobbyRoom.shopAmount) {
          this.lobbyFade=this.lobbyRoom.shopAmount;
          this.ui.lobby.style.setProperty('--lobby-content-opacity',1-THREE.MathUtils.smoothstep(this.lobbyFade,0,.76));
        }
        this.player.visual.animate(dt, 0, 0);
        if (this.lobbyCamera.pair) this.privateMatch.stage.step(menuDt);
        this.lobbyCamera.openingTime=this.rewards.cratePreview.openTime;
        if (this.tab!=='settings') this.lobbyCamera.update(menuDt);
        this.lockerAccent.step(menuDt,this.player.group.position,this.player.group.rotation.y,
          this.player.visual.group.position.z*this.player.group.scale.z,this.player.visual);
        this.rewards.alignCarousel();
      }
      else if (this.victoryTime > 0) {
        this.victoryTime -= dt;
        for (const p of this.activePlayers()) p.visual.animate(dt,0,0);
      }
      if (!this.lobbyStage.visible) this.summary.step(dt);
      return;
    }
    this.input.pollGamepad();
    if (this.input.pressed('Escape')) { this.togglePause(); return; }
    if (this.paused && this.mode!=='private') return;
    this.arena.step(dt,this.cameraThree,this.ball.position);
    if (this.mode==='private' && this.privateMatch.guest) { this.privateMatch.view(dt); return; }
    if (this.keeperFeedTime>0) {
      this.keeperFeedTime-=dt;
      if (this.keeperFeedTime<=0) this.ui.keeperFeed.hidden=true;
    }
    this.egoFlash = Math.max(0,this.egoFlash-dt);
    if (this.goalPause > 0) {
      const remoteSkip=this.mode==='private' && this.privateMatch.consumeReplayInput();
      if ((this.input.tap('touch') || remoteSkip) && this.postGoal.stage==='replay' && !this.paused) this.skipReplay();
      else if (this.postGoal.update(dt,this)) this.resetKickoff();
      this.ballView.step(dt,this,false);
      return;
    } else if (this.kickoffTime > 0) {
      this.keeperSystem.animate(dt);
      this.kickoffTime = Math.max(0,this.kickoffTime-menuDt);
      updateClockText(this.ui.kickoff,Math.ceil(this.kickoffTime));
      if (this.kickoffTime === 0) {
        this.ui.kickoff.classList.remove('show');
        this.ui.state.textContent = 'LIVE';
      }
    } else {
      this.audio.setLive(true);
      this.stats.clock += dt;
      if (this.timedMatch) {
        this.matchTime = Math.max(0,this.matchTime-menuDt);
        if (this.matchTime === 0) { this.updateUI(); this.endMatch(); return; }
      }
      const active = this.activePlayers();
      const frozen = new Set(active.filter(actor=>actor.movement.tickStatus(dt)));
      if (!frozen.has(this.player)) this.player.updateHuman(dt,this.paused ? this.privateMatch.neutral : this.input,this.ball,this);
      const blue = active.filter(p=>p.team==='blue');
      const red = active.filter(p=>p.team==='red');
      if (this.mode==='private') {
        this.privateMatch.driveRemote(dt,frozen);
      } else if (isAIMatch(this.mode)) {
        for (const tactic of Object.values(this.teamTactics)) tactic.update(dt,this);
        for (const actor of active.slice(1)) {
          if (frozen.has(actor) || actor.movement.isStunned) continue;
          const rivals=actor.team==='blue' ? red : blue;
          const keeper=this.keeperSystem.active.find(gk=>gk.team!==actor.team);
          this.brains.get(actor)?.update(dt,this,keeper ? [...rivals,keeper] : rivals);
        }
      }
      this.keeperSystem.step(dt,this);
      this.separatePlayers();
      this.ball.update(dt, this);
      if (this.goalPause) return;
      this.postGoal.replay.record(this);
      this.cosmetics.step(dt,this.ball,true);
      for (const actor of active) {
        const tracker = this.dribbleRoutes.get(actor);
        const refund = tracker.update(dt,actor,this.ball,actor.team==='blue' ? red : blue,actor===this.player);
        if (tracker.bypassed) { this.stats.skill(actor,true); actor.visual.flow.signal('beat',refund ? 1 : .75); }
        if (refund > 0) {
          this.egoFlash = 1.05;
          this.ui.ego.textContent = `EGO FLOW +${Math.round(refund)}`;
        }
      }
      if (this.mode==='training') { this.training.update(dt); if (!this.playing) return; }
    }
    this.updateUI();
    this.camera.update(dt, this.player, this.arena, this.input.getAim());
    this.ballView.step(dt,this,this.goalPause === 0 && this.kickoffTime === 0);
    this.aimGuide.update(this, this.goalPause === 0 && this.kickoffTime === 0);
    this.updateBallLocator();
  }
  loop(time) {
    const frameTime=Math.max(0,(time-this.last)/1000) || .016;
    const dt=Math.min(.05,frameTime);
    this.last=time;
    // Menu animations use display time. Limit long gaps when the browser suspends rendering.
    this.update(dt,Math.min(.4,frameTime));
    this.privateMatch.tick(Math.min(.15,frameTime));
    if (this.playing && !this.paused && this.autoScale?.step(frameTime)) {
      this.renderer.setPixelRatio(this.autoScale.scale);
      this.arenaPost.setScale(this.autoScale.scale);
    }
    const arenaMoving=(!this.paused || this.mode==='private') && (this.playing || this.victoryTime>0);
    this.shadowClock+=dt;
    if (!this.lobbyStage.visible && arenaMoving && this.shadowClock>=1/30) {
      this.shadowClock%=1/30;
      this.renderer.shadowMap.needsUpdate=true;
    }
    if (this.playing && !this.paused) {
      this.arena.grass.update(dt,this.ball,this.activePlayers(),this.keeperSystem.active);
    }
    if (!this.lobbyStage.visible) {
      if (arenaMoving || this.renderDirty) this.arenaPost.render(this.scene,this.cameraThree,this.arena.lighting);
    }
    else if (this.tab!=='settings') this.lobbyRoom.render(this.renderer,this.scene,this.cameraThree);
    this.renderDirty=false;
    this.input.endFrame();
    requestAnimationFrame(t=>this.loop(t));
  }
  resize() { this.cameraThree.aspect = innerWidth / innerHeight; this.cameraThree.updateProjectionMatrix(); this.renderer.setSize(innerWidth, innerHeight); this.renderDirty=true; }
}

new Game();
