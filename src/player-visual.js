/* Procedural Evo athlete. Supply a Three.js instance via window.THREE before this script. */
const PlayerVisual = (() => {
const THREE = window.THREE;
const mat = AthleteMesh.material;
const torso = [[-.064,.149,.104,.006],[-.029,.183,.124,.007],[.071,.174,.114,.006],
  [.15,.185,.124,.004],[.24,.211,.144,.004],[.34,.251,.163,.007],[.425,.269,.151,.002],
  [.494,.243,.131,-.007],[.534,.162,.108,-.004],[.568,.087,.073,0],[.575,0,0,0]];
const arm = [[-.404,.026,.019,.010],[-.38,.029,.024,.010],[-.315,.043,.034,.008],[-.257,.055,.042,.005],
  [-.214,.050,.044,.006],[-.174,.056,.047,.002],[-.102,.078,.063,.001],[-.046,.087,.078,.001],[.015,.070,.060,-.006],[.064,0,0,0]];
const suitArm = arm.map(([y,w,d,z])=>[y,w+.005,d+.006,z]);
const leg = [[-.502,.054,.048,-.012],[-.477,.055,.054,-.010],[-.456,.059,.058,-.008],
  [-.412,.058,.064,.008],[-.379,.064,.070,.015],[-.323,.075,.081,.012],[-.259,.088,.093,.008],[-.212,.096,.095,.006]];
const suitLeg = leg.map(([y,w,d,z])=>[y,w+.005,d+.006,z]);
const boot = [[-.11,0,0,-.008],[-.087,.045,.040,-.001],[-.039,.056,.054,.001],[.012,.054,.057,-.002],
  [.051,.064,.052,-.006],[.113,.071,.037,-.015],[.154,.048,.025,-.022],[.166,0,0,-.024]];
const studs=[-.035,.035].flatMap(x=>[.013,.12,.178].map(z=>[x,-.068,z]));

function studBottom(e) {
  const radius=Math.hypot(e[1]*.010,e[5]*.011,e[9]*.012);
  let y=Infinity;
  for (const [x,center,z] of studs) y=Math.min(y,e[13]+e[1]*x+e[5]*center+e[9]*z-radius);
  return y;
}
function oval(parent, material, size, at) {
  const mesh = addMesh(parent, new THREE.SphereGeometry(1,20,14),material,at);
  mesh.scale.set(...size);
  return mesh;
}
let roundedFoot;
let bootMesh;
function buildBoot() {
  if (bootMesh) return bootMesh;
  const geometry=AthleteMesh.surface('cleat-upper',boot,{axis:'z',sides:24,detail:2});
  const vertices=geometry.attributes.position.array,support=[];
  for (let i=0;i<vertices.length;i+=6) support.push(vertices[i],vertices[i+1],vertices[i+2]);
  bootMesh={geometry,support};
  return bootMesh;
}

function suitMaterial() {
  const texels=new Uint8Array(256*4), emission=new Uint8Array(texels.length);
  for (let i=0;i<256;i++) {
    const seam=Math.abs(i-57)<2 || Math.abs(i-194)<2;
    texels.set(seam ? [32,96,166,255] : [233,237,247,255],i*4);
    emission.set(seam ? [62,161,243,255] : [0,0,0,255],i*4);
  }
  const m=mat(0x10192b,.15,{map:new THREE.DataTexture(texels,256,1),emissive:0x4bacff,emissiveMap:new THREE.DataTexture(emission,256,1),emissiveIntensity:.86});
  m.map.needsUpdate=m.emissiveMap.needsUpdate=true;
  return m;
}
function buildRoundedFoot() {
  if (roundedFoot) return roundedFoot;
  const shoe = new THREE.Shape();
  shoe.moveTo(-.033, -.112);
  shoe.bezierCurveTo(-.064, -.108, -.063, -.05, -.059, -.009);
  shoe.bezierCurveTo(-.057, .019, -.073, .066, -.073, .099);
  shoe.bezierCurveTo(-.073, .157, .053, .165, .068, .112);
  shoe.bezierCurveTo(.078, .077, .060, .039, .052, .006);
  shoe.bezierCurveTo(.046, -.026, .056, -.073, .047, -.095);
  shoe.bezierCurveTo(.035, -.122, -.011, -.122, -.033, -.112);
  const geometry = new THREE.ExtrudeGeometry(shoe, {
    depth:.018, bevelEnabled:true, bevelThickness:.010, bevelSize:.006, bevelSegments:4, curveSegments:11, steps:1
  });
  geometry.rotateX(Math.PI / 2);
  const vertices = geometry.attributes.position.array;
  const seen = new Set();
  const support = [];
  for (let i = 0; i < vertices.length; i += 3) {
    const key = `${vertices[i]},${vertices[i+1]},${vertices[i+2]}`;
    if (!seen.has(key)) { seen.add(key); support.push(vertices[i],vertices[i+1],vertices[i+2]); }
  }
  roundedFoot = { geometry, support:new Float32Array(support) };
  return roundedFoot;
}
function curvedBand(radius,height,arc) {
  const geometry=new THREE.PlaneGeometry(arc*radius,height,48,2);
  const p=geometry.attributes.position;
  for (let i=0;i<p.count;i++) {
    const angle=p.getX(i)/radius;
    p.setXYZ(i,Math.sin(angle)*radius,p.getY(i)+.011*Math.cos(angle),Math.cos(angle)*radius);
  }
  geometry.computeVertexNormals();
  return geometry;
}
function addMesh(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], cast = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function jerseyNumber(behind) {
  const pos=[],uv=[],indices=[], divisions=9;
  for (let j=0;j<=divisions;j++) {
    const y=.174+j/divisions*.262;
    const [width,depth,offset]=AthleteMesh.profileAt(torso,y);
    for (let i=0;i<=divisions;i++) {
      const direction=behind ? -1 : 1, x=(i/divisions-.5)*.25*direction;
      const z=offset+direction*(depth*Math.sqrt(1-(x/width)**2)+.0028);
      pos.push(x,y,z); uv.push(i/divisions,j/divisions);
      if (i<divisions && j<divisions) {
        const a=j*(divisions+1)+i,b=a+divisions+1;
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}
class PlayerVisual {
  constructor(color = 0x38a8ff, skin = 0xc58863, number = 7) {
    this.group = new THREE.Group();
    this.group.scale.set(.91, 1.11, .94);
    this.group.name = 'Athletic soccer player';
    this.kitColor = new THREE.Color(color);
    this.skinTone = new THREE.Color(skin);
    this.pattern = 'solid';
    this.soleMatrix = new THREE.Matrix4();
    this.links = [];
    this.create(number);
    this.motion = new AthleticAnimator(this);
    this.animate(0, 0, 0);
  }
  create(number) {
    this.kitMaterial = mat(this.kitColor,.21);
    this.kitDarkMaterial = mat(this.kitColor.clone().multiplyScalar(.62),.17);
    this.skinMaterial = mat(this.skinTone,.13);
    this.compression = suitMaterial();
    this.hairMaterial = mat(0x201b23,.29,{side:THREE.DoubleSide});
    this.hairTips={value:new THREE.Color()};
    this.hairDye={value:0};
    this.hairLocks=mat(0x201b23,.29,{side:THREE.DoubleSide});
    const lightLocks=this.hairLocks.onBeforeCompile;
    this.hairLocks.onBeforeCompile=shader=>{
      lightLocks(shader);
      shader.uniforms.hairTips=this.hairTips;
      shader.uniforms.hairDye=this.hairDye;
      shader.vertexShader='attribute float strandProgress,hairUnder;varying vec2 hairZones;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nhairZones=vec2(strandProgress,hairUnder);');
      shader.fragmentShader='uniform vec3 hairTips;uniform float hairDye;varying vec2 hairZones;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>','#include <color_fragment>\nfloat dye=mix(smoothstep(.46,.93,hairZones.x),hairZones.y,hairDye);\ndiffuseColor.rgb=mix(diffuseColor.rgb,hairTips,dye);');
    };
    this.hairLocks.customProgramCacheKey=()=> 'evo-layered-hair-tips';
    this.bootMaterial = mat(0xdce1e8,.20);
    this.trimMaterial = mat(0xffcf65,.125);
    this.socks = mat(0xedf5fc,.10);
    this.soleMaterial = mat(0xdce9ff,.13);
    this.jerseyCanvas = document.createElement('canvas');
    this.jerseyCanvas.width = this.jerseyCanvas.height = 256;
    this.jerseyTexture = new THREE.CanvasTexture(this.jerseyCanvas);
    this.jerseyTexture.colorSpace = THREE.SRGBColorSpace;
    const jerseyMaterial = mat(0xffffff,.20,{map:this.jerseyTexture});
    const hips = new THREE.Group();
    hips.position.y = .676;
    this.group.add(hips);
    this.hips = hips;
    const body = new THREE.Group();
    body.position.y = -.02;
    hips.add(body);
    this.body = body;

    const torsoAtWaist=torso.map(([y,w,d,z])=>[y+body.position.y,w,d,z]);
    this.jersey=AthleteMesh.jointMesh(hips,AthleteMesh.surface('jersey-waist',torsoAtWaist,{bend:.060,followAbove:true}),
      jerseyMaterial,body,this.links);
    addMesh(hips,AthleteMesh.surface('jersey-hem',[[-.042,.169,.116],[-.036,.182,.127,.006],[-.023,.184,.127,.006],[-.016,.177,.118]]),
      this.trimMaterial,[0,body.position.y,0]);
    addMesh(body,AthleteMesh.surface('athlete-neck',[[.508,.095,.071,-.008],[.558,.083,.069,-.008],
      [.605,.061,.054,-.011],[.657,.062,.053,-.006],[.711,.074,.063,.001],[.732,.045,.040]]),this.skinMaterial);
    this.baseCollar=addMesh(body,AthleteMesh.surface('compression-neck',[[.545,.093,.076,-.008],[.574,.078,.066,-.008],
      [.594,.069,.060,-.011],[.604,.065,.058,-.011]]),this.compression);
    this.baseCollar.visible=false;
    const collar=[[-.087,.554,.023],[-.058,.552,.065],[0,.535,.086],[.058,.552,.065],[.087,.554,.023]];
    addMesh(body,AthleteMesh.strand('collar-front',collar,.012,.89),this.trimMaterial);
    addMesh(body,AthleteMesh.strand('collar-back',collar.map(([x,y,z])=>[x,y+.01,-z]),.010,.94),this.trimMaterial);
    this.makeHead(body);

    this.leftArm = this.createArm(body, 1);
    this.rightArm = this.createArm(body, -1);
    this.shortsWaist=addMesh(hips,AthleteMesh.surface('shorts-pelvis',[[-.155,.127,.082,-.004],
      [-.128,.221,.111,-.005],[-.091,.251,.130,-.008],[-.046,.231,.129,-.006],[-.016,.180,.119,-.003]]),this.kitDarkMaterial);
    this.leftLeg = this.createLeg(hips, 1);
    this.rightLeg = this.createLeg(hips, -1);
    this.numberCanvas = document.createElement('canvas');
    this.numberCanvas.width = this.numberCanvas.height = 128;
    this.numberTexture = new THREE.CanvasTexture(this.numberCanvas);
    this.numberTexture.colorSpace = THREE.SRGBColorSpace;
    const numberInk=new THREE.MeshBasicMaterial({map:this.numberTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    addMesh(body,jerseyNumber(true),numberInk,[0,0,0],[0,0,0],false);
    addMesh(body,jerseyNumber(false),numberInk,[0,0,0],[0,0,0],false);
    this.setNumber(number);
    this.paintJersey();
    const softShadow = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main() { float a = 0.42 * (1.0-smoothstep(0.05, 0.5, distance(vUv, vec2(0.5)))); gl_FragColor = vec4(0.012, 0.022, 0.047, a); }'
    });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.28, .92), softShadow);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = .026;
  }
  makeHead(body) {
    const head = this.head = new THREE.Group();
    head.position.set(0,.683,.007);
    body.add(head);
    addMesh(head,AthleteMesh.surface('anime-face',ATHLETE_HEAD_PROFILE,{sides:40}),this.skinMaterial);
    const eyes = new THREE.MeshBasicMaterial({color:0xfff8f0});
    const dark = new THREE.MeshBasicMaterial({color:0x100f1b});
    this.iris = mat(0x437ed0,.06,{emissive:0x437ed0,emissiveIntensity:.24});
    const lips = new THREE.MeshBasicMaterial({color:0x714548});
    const nose=AthleteMesh.surface('nose-profile',[[.063,0,0,.119],[.074,.021,.014,.13],[.088,.025,.023,.135],
      [.112,.014,.015,.131],[.137,.008,.006,.127],[.151,0,0,.124]],{sides:24});
    addMesh(head,nose,this.skinMaterial);
    addMesh(head,AthleteMesh.strand('mouth',[[-.035,.042,.110],[-.010,.038,.125],[.013,.039,.124],[.034,.045,.109]],.0038,.62),lips,[0,0,0],[0,0,0],false);
    this.eyeStreaks=[];
    this.eyeShapes=[];
    for (const side of [-1,1]) {
      const ear=oval(head,this.skinMaterial,[.027,.043,.028],[side*.135,.111,-.011]);
      ear.rotation.z=side*-.19;
      const eye = new THREE.Group();
      eye.position.set(side*.063,.142,.118); eye.rotation.y = side*.36; eye.rotation.z = side*.13;
      head.add(eye);
      const almond=new THREE.Shape();
      almond.moveTo(-.043,-.006); almond.bezierCurveTo(-.020,.017,.020,.018,.045,.008);
      almond.bezierCurveTo(.015,-.016,-.024,-.019,-.043,-.006);
      const opening=new THREE.ShapeGeometry(almond,14);
      const lid=addMesh(eye,opening,dark,[0,0,.011],[0,0,0],false); lid.scale.y=1.29;
      const white=addMesh(eye,opening,eyes,[0,-.001,.012],[0,0,0],false); white.scale.set(.90,.81,1);
      const iris=oval(eye,this.iris,[.0151,.0106,.0037],[-side*.003,-.001,.015]); iris.castShadow=false;
      oval(eye,dark,[.0063,.0075,.0019],[-side*.003,-.001,.019]).castShadow=false;
      oval(eye,eyes,[.0044,.0036,.0019],[-side*.007,.003,.021]).castShadow=false;
      oval(eye,eyes,[.0019,.0017,.0015],[side*.002,-.005,.021]).castShadow=false;
      const brow = AthleteMesh.strand(`brow-${side}`,[[-side*.040,.022,.006],[-side*.010,.034,.012],[side*.039,.030,.007]],.0079,.69);
      const eyebrow=addMesh(eye,brow,this.hairMaterial,[0,0,0],[0,0,0],false);
      this.eyeShapes.push({eye,eyebrow,side});
      const streak=AthleteFlow.eye(); streak.position.set(side*.035,.002,.021); streak.rotation.y=side*.19;
      streak.scale.x=side;
      eye.add(streak); this.eyeStreaks.push(streak);
    }
    this.headband=addMesh(head,curvedBand(.146,.032,Math.PI*2),
      mat(0x172033,.14,{side:THREE.DoubleSide}),[0,.184,-.005],[0,0,0],false);
    this.visorBand=addMesh(head,curvedBand(.151,.032,2.86),
      mat(0x00a8ff,.18,{side:THREE.DoubleSide,emissive:0x1e90ff,emissiveIntensity:.36}),[0,.177,-.005],[0,0,0],false);
    this.setHeadgear('off');
    this.hairstyles = {};
    this.setHair(0x201b23,'sweep');
    this.flow = new AthleteFlow(this.group,this.eyeStreaks,this.iris);
  }
  sculptHair(style) {
    const cut=new AthleteHairCut(style,this.head,this.hairLocks,this.trimMaterial);
    this.hairstyles[style]=cut.root;
    if (!cut.build()) this.sculptClassicHair(style,cut);
    return cut.root;
  }
  sculptClassicHair(style,cut) {
    cut.cap(style==='undercut' ? .159 : .126,.222,style==='slick' ? .011 : .020);
    const lock=(points,width,accent=false,flex=false) => {
      const [x,,z]=points.at(-1);
      const part=flex ? z<-.155 ? 'tail' : z<0 ? x>0 ? 'left' : 'right' : 'fringe' : 'static';
      cut.lock(points,width*(accent ? 1.06 : 1),part,accent||z<-.12);
    };
    const tiers = style==='sweep'||style==='long';
    if (tiers) {
      for (const side of [-1,1]) for (let i=0;i<6;i++) {
        const spread=.018+i*.016;
        lock([[side*spread,.279-i*.006,-.028],[side*(spread+.012),.284-i*.006,.061],
          [side*(spread+.035),.219-i*.007,.126-i*.005],[side*(spread+.044),.143-i*.006,.129-i*.009]],.030-i*.0012,false,i>2);
      }
    }
    if (style==='long') {
      for (let i=0;i<12;i++) {
        const a=Math.PI*.11+i/(11)*Math.PI*1.78;
        const x=Math.cos(a), z=-Math.abs(Math.sin(a));
        lock([[x*.104,.265,z*.087],[x*.144,.172,z*.144],[x*.134,.019,z*.18],
          [x*.104,-.115-(i%4)*.024,z*.213-.039]],.033+(.006*(i%3)),false,true);
      }
    } else if (style==='spiked') {
      for (let i=0;i<14;i++) {
        const a=i*2*Math.PI/14,x=Math.sin(a),z=Math.cos(a);
        lock([[x*.087,.242,z*.072],[x*.128,.270,z*.113],[x*.154,.319+(i%3)*.020,z*.158],
          [x*.175-.019,.324+(i%4)*.022,z*.201]],.041+(i%3)*.004,i%5===1||i%5===2,i%3===0);
      }
      lock([[-.008,.272,.041],[-.034,.258,.117],[-.051,.206,.147],[-.085,.158,.14]],.046,true);
    } else if (style==='slick') {
      for (let i=0;i<10;i++) {
        const x=-.125+i*.028;
        lock([[x,.190,.109],[x*.92,.265,.079],[x*.94,.294,-.040],[x*.78,.198,-.161]],.027+(i%3)*.002);
      }
    } else if (style==='crop') {
      for (let i=0;i<11;i++) {
        const x=-.122+i*.024;
        lock([[x,.248,-.013],[x-.022,.284-(i%3)*.013,.061],[x-.013,.234,.117],
          [x+.018*Math.sin(i*2),.171+(i%4)*.014,.145-Math.abs(x)*.21]],.031+(i%3)*.004,false,i%3===0);
      }
    } else if (style==='braid') {
      for (let i=0;i<9;i++) {
        const a=-1.48+i*.37;
        lock([[Math.sin(a)*.133,.184,.077],[Math.sin(a)*.135,.246,.031],
          [Math.sin(a)*.079,.240,-.139],[Math.sin(a)*.038,.169,-.162]],.024);
      }
      cut.tie(0,.145,-.162,.033);
      for (let run=0;run<3;run++) {
        const path=Array.from({length:17},(_,i)=>{
          const t=i/16,a=t*7.2*Math.PI+run*2.0944;
          return [Math.sin(a)*.028*(1-.65*t),.145-t*.34,-.17-.048*t+Math.cos(a)*.028*(1-.65*t)];
        });
        lock(path,.027,false,true);
      }
    } else if (style==='undercut') {
      for (let i=0;i<12;i++) {
        const x=-.092+i*.016,y=.31+.034*Math.sin(i*.31);
        lock([[x,.242,-.082],[x-.014,y,-.036],[x-.061,y+.012,.08],
          [x-.081,.208+i*.005,.142-i*.004]],.030+(i%3)*.003,false,i>7);
      }
    } else if (style==='tail') {
      for (let i=0;i<10;i++) {
        const x=(i-4.5)*.024;
        lock([[x,.189,.091],[x*.92,.273,.054],[x*.60,.282,-.063],
          [x*.24,.248,-.139]],.029,false,false);
      }
      cut.tie(0,.247,-.145,.030);
      for (let i=0;i<10;i++) {
        const angle=i*.86,x=Math.cos(angle)*.045,y=Math.sin(angle)*.046;
        lock([[x*.25,.247+y*.4,-.155],[x,.291+y,-.205],
          [x*1.11,.211+y*.75,-.267],[x*.75,.055+(i%4)*.024,-.248]],.031,false,true);
      }
    }
    if (style!=='long') for (const side of [-1,1]) {
      lock([[side*.112,.272,-.051],[side*.135,.193,-.092],[side*.128,.115,-.094]],.029);
    }
  }

  createArm(parent, side) {
    const pivot = new THREE.Group();
    pivot.position.set(.255*side,.444,0);
    parent.add(pivot);
    const elbow = new THREE.Group();
    elbow.position.set(0,-.213,.007);
    pivot.add(elbow);
    AthleteMesh.jointMesh(pivot,AthleteMesh.surface('arm-skin',arm,{bend:-.213}),this.skinMaterial,elbow,this.links);
    const sleeve=AthleteMesh.jointMesh(pivot,AthleteMesh.surface('arm-compression',suitArm,{bend:-.213}),this.compression,elbow,this.links);
    sleeve.visible=false;
    addMesh(pivot,AthleteMesh.surface('shirt-sleeve',[[-.109,.076,.071],[-.094,.082,.075],[-.045,.092,.087],
      [.012,.079,.069,-.003],[.055,.040,.033,-.003],[.065,0,0]]),this.kitMaterial);
    const wrist = new THREE.Group();
    wrist.position.set(0,-.178,.007);
    elbow.add(wrist);
    addMesh(wrist,AthleteMesh.surface('palm',[[-.078,.025,.012,.012],[-.064,.034,.018,.010],[-.038,.035,.022,.006],
      [-.018,.028,.020,.003],[.012,.025,.018]]),this.skinMaterial);
    const fingers = [];
    for (let i=0;i<4;i++) {
      const x=side*(-.027+i*.017), l=[.104,.116,.113,.097][i];
      const finger=AthleteMesh.strand(`finger-${side}-${i}`,[[x,-.058,.010],[x*1.11,-.087,.015],[x*1.08,-l,.029]],.0105,.85);
      const knuckle = new THREE.Group();
      knuckle.position.set(x,-.058,.010);
      wrist.add(knuckle);
      addMesh(knuckle,finger,this.skinMaterial,[-x,.058,-.010],[0,0,0],false);
      fingers.push(knuckle);
    }
    addMesh(wrist,AthleteMesh.strand(`thumb-${side}`, [[-.022*side,-.020,.010],[-.045*side,-.035,.021],[-.041*side,-.065,.032]],.016,.86),this.skinMaterial,[0,0,0],[0,0,0],false);
    pivot.userData.elbow = elbow;
    pivot.userData.wrist = wrist;
    pivot.userData.fingers = fingers;
    pivot.userData.sleeve = sleeve;
    return pivot;
  }
  createLeg(parent, side) {
    const pivot = new THREE.Group();
    pivot.position.set(.142 * side, 0, 0);
    parent.add(pivot);
    const seam=new THREE.Group();
    seam.position.copy(pivot.position);
    parent.add(seam);
    // Top rows follow the pelvis. The cuff and lower fabric follow the thigh.
    const shorts=AthleteMesh.jointMesh(seam,AthleteMesh.surface('shorts-draped',[[-.286,.097,.103,.010],
      [-.257,.104,.112,.006],[-.175,.108,.118,.008],[-.097,.106,.114,.006],[-.059,.094,.102,.003]],
    {bend:-.120}),this.kitDarkMaterial,pivot,this.links,new THREE.Vector3());
    addMesh(pivot,AthleteMesh.surface('shorts-cuff',[[-.283,.098,.105,.010],[-.276,.101,.109,.009],[-.264,.104,.114,.007]]),this.trimMaterial);
    const knee = new THREE.Group();
    knee.position.set(0, -.411, 0);
    pivot.add(knee);
    AthleteMesh.jointMesh(pivot,AthleteMesh.surface('leg-skin',leg,{bend:-.411}),this.skinMaterial,knee,this.links);
    const tight = AthleteMesh.jointMesh(pivot,AthleteMesh.surface('leg-compression',suitLeg,{bend:-.411}),this.compression,knee,this.links);
    tight.visible=false;
    addMesh(knee,AthleteMesh.surface('calf-sock',[[-.253,.048,.048],[-.214,.053,.052,-.004],[-.166,.056,.063,-.012],
      [-.114,.065,.075,-.011],[-.083,.068,.076,-.012],[-.058,.067,.068,-.006],[-.050,.063,.063,-.004]]),this.socks);
    addMesh(knee,AthleteMesh.surface('sock-cuff',[[-.078,.069,.076,-.010],[-.064,.070,.073,-.009],[-.056,.066,.069,-.006]]),this.trimMaterial);
    const ankle = new THREE.Group();
    ankle.position.set(0, -.24, 0);
    knee.add(ankle);
    oval(ankle,this.socks,[.043,.041,.047],[0,-.007,0]);
    const heel = addMesh(ankle,buildBoot().geometry,this.bootMaterial,[0,-.007,.070]);
    const sole = addMesh(ankle, buildRoundedFoot().geometry, this.soleMaterial, [0, -.046, .076]);
    for (let i=0; i<3; i++) {
      const z=.096+i*.021;
      addMesh(ankle,AthleteMesh.strand(`cleat-lace-${i}`,[[-.024,.041-i*.004,z],[0,.047-i*.003,z+.007],[.026,.041-i*.004,z]],.004,.81),this.soleMaterial,[0,0,0],[0,0,0],false);
    }
    for (const center of studs) oval(ankle,this.soleMaterial,[.010,.011,.012],center);
    for (const side of [-1,1]) {
      const inset=AthleteMesh.strand(`cleat-side-${side}`,[[side*.057,-.020,.113],[side*.065,-.016,.144],
        [side*.061,-.026,.175],[side*.050,-.028,.203]],.0066,.77);
      addMesh(ankle,inset,this.trimMaterial,[0,0,0],[0,0,0],false);
    }
    const details={};
    for (const style of ['speed','aero','carbon']) {
      const group=new THREE.Group(); group.visible=style==='speed'; ankle.add(group); details[style]=group;
      for (const side of [-1,1]) {
        const runs=style==='speed' ? 1 : style==='aero' ? 2 : 3;
        for (let i=0;i<runs;i++) {
          const z=.045+i*.031;
          const path=style==='speed' ?
            [[side*.035,.025,.006],[side*.061,.018,.073],[side*.067,-.012,.138],[side*.042,-.020,.198]] :
            [[side*.041,.031,z],[side*.059,.022,z+.033],[side*.063,-.014,z+.059]];
          addMesh(group,AthleteMesh.strand(`cleat-style-${style}-${side}-${i}`,path,style==='carbon' ? .007 : .011),
            style==='carbon' ? this.compression : this.trimMaterial,[0,0,0],[0,0,0],false);
        }
      }
    }
    Object.assign(pivot.userData,{knee,ankle,heel,sole,tight,shorts,details});
    return pivot;
  }
  setNumber(number) {
    this.number = number;
    const ctx = this.numberCanvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = `#${this.trimMaterial.color.getHexString()}`;
    ctx.font = '900 100px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const { r, g, b } = this.trimMaterial.color;
    ctx.strokeStyle = .2126 * r + .7152 * g + .0722 * b < .16 ? '#e9f4ff' : '#111a28';
    ctx.lineWidth = 7;
    ctx.strokeText(String(number), 64, 69, 118);
    ctx.fillText(String(number), 64, 69, 118);
    this.numberTexture.needsUpdate = true;
  }
  setUniform(primary, secondary, pattern = this.pattern) {
    this.kitColor.set(primary);
    this.kitMaterial.color.copy(this.kitColor);
    this.kitDarkMaterial.color.copy(this.kitColor).multiplyScalar(.64);
    this.trimMaterial.color.set(secondary);
    this.pattern = pattern;
    this.paintJersey();
    this.setNumber(this.number);
  }
  paintJersey() {
    const ctx = this.jerseyCanvas.getContext('2d');
    const primary = `#${this.kitColor.getHexString()}`;
    const secondary = `#${this.trimMaterial.color.getHexString()}`;
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = secondary;
    switch (this.pattern) {
      case 'stripes':
        for (let x = 10; x < 256; x += 32) ctx.fillRect(x, 0, 8, 256);
        break;
      case 'panels':
        ctx.fillRect(50, 0, 28, 256);
        ctx.fillRect(178, 0, 28, 256);
        break;
      case 'weave':
        for (let x=0;x<256;x+=21) for (let y=0;y<256;y+=32) {
          ctx.fillRect(x+(y%64 ? 7 : 0),y,5,18);
        }
        break;
      case 'retro':
        for (const x of [47, 76, 175, 204]) ctx.fillRect(x, 0, 3, 256);
        ctx.fillRect(0, 225, 256, 5);
        ctx.fillRect(0, 234, 256, 2);
        break;
      case 'fade': {
        const fade = ctx.createLinearGradient(0, 29, 0, 246);
        fade.addColorStop(0, primary);
        fade.addColorStop(.51, primary);
        fade.addColorStop(1, secondary);
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, 256, 256);
        break;
      }
      case 'sash':
        for (const offset of [-256, 0, 128, 256]) {
          ctx.beginPath();
          ctx.moveTo(offset - 8, 0);
          ctx.lineTo(offset + 16, 0);
          ctx.lineTo(offset + 104, 256);
          ctx.lineTo(offset + 80, 256);
          ctx.closePath();
          ctx.fill();
        }
        break;
    }
    this.jerseyTexture.needsUpdate = true;
  }
  setSkin(color) { this.skinMaterial.color.set(color); }
  setHair(color, style = 'sweep', tips = 'off',placement='tips') {
    this.hairMaterial.color.set(color);
    this.hairLocks.color.copy(this.hairMaterial.color);
    this.hairTips.value.set(tips==='off' ? color : tips);
    this.hairDye.value=placement==='underlayer' ? 1 : 0;
    const selected = EVO_HAIRSTYLES.some(([key])=>key===style) ? style : 'sweep';
    const cut=this.hairstyles[selected] ?? this.sculptHair(selected);
    if (this.hairStyle!==cut) cut.userData.cut.reset();
    this.hairStyle=cut;
    cut.userData.cut.fit(this.headgear ?? 'off');
    for (const [name,group] of Object.entries(this.hairstyles)) group.visible = name === selected;
  }
  setEyes(color = '#437ed0',expression='focused',glow='auto') {
    this.iris.color.set(color);
    this.iris.emissive.set(glow==='auto' ? color : glow);
    this.eyeExpression=EVO_EYE_EXPRESSIONS[expression] ?? EVO_EYE_EXPRESSIONS.focused;
    this.applyExpression(this.coldExpression ?? 0);
  }
  applyExpression(cold) {
    const style=this.eyeExpression ?? EVO_EYE_EXPRESSIONS.focused;
    const {lerp}=THREE.MathUtils;
    for (const {eye,eyebrow,side} of this.eyeShapes) {
      eye.rotation.z=side*lerp(style.tilt,.045,cold);
      eye.scale.y=lerp(style.height,.94,cold);
      eyebrow.position.y=lerp(style.brow,.004,cold);
    }
    this.coldExpression=cold;
  }
  setHeadgear(style='off') {
    this.headgear=style;
    this.headband.visible=style==='band';
    this.visorBand.visible=style==='visor';
    this.hairStyle?.userData.cut.fit(style);
  }
  setAura(style) { this.flow.setStyle(style); }
  triggerAura(duration,intensity,event) { this.flow.pulse(duration,intensity,event); }
  setBoots(color,style='speed') {
    this.bootMaterial.color.set(color);
    for (const leg of [this.leftLeg,this.rightLeg]) {
      for (const [key,group] of Object.entries(leg.userData.details)) group.visible=key===style;
    }
  }
  setCompression(state = 'off',side = 'off',leggings='off') {
    const full=state==='on';
    this.baseCollar.visible=full;
    this.leftArm.userData.sleeve.visible = full || side==='left' || side==='both';
    this.rightArm.userData.sleeve.visible = full || side==='right' || side==='both';
    this.leftLeg.userData.tight.visible=this.rightLeg.userData.tight.visible=full || leggings==='on';
  }
  lowestFoot(leg) {
    const { knee, ankle, heel, sole } = leg.userData;
    for (const part of [this.hips, leg, knee, ankle, sole, heel]) part.updateMatrix();
    const chain = this.soleMatrix.copy(this.hips.matrix).multiply(leg.matrix).multiply(knee.matrix).multiply(ankle.matrix);
    const treads=studBottom(chain.elements);
    const shoe = chain.clone().multiply(heel.matrix).elements;
    const base = chain.multiply(sole.matrix).elements;
    const points = roundedFoot.support;
    let soleBottom = treads;
    for (let j = 0; j < points.length; j += 3) {
      const y = base[13] + base[1] * points[j] + base[5] * points[j+1] + base[9] * points[j+2];
      soleBottom = Math.min(soleBottom, y);
    }
    const upper=buildBoot().support;
    for (let i=0;i<upper.length;i+=3) soleBottom=Math.min(soleBottom,shoe[13]+shoe[1]*upper[i]+shoe[5]*upper[i+1]+shoe[9]*upper[i+2]);
    return soleBottom;
  }
  soleClearance(orientation) {
    const e = this.soleMatrix.makeRotationFromQuaternion(orientation).elements;
    const points = roundedFoot.support;
    const offset = -.046*e[5] + .076*e[9];
    let lowest = studBottom(e);
    for (let i = 0; i < points.length; i += 3) {
      lowest = Math.min(lowest, offset + e[1]*points[i] + e[5]*points[i+1] + e[9]*points[i+2]);
    }
    const upper=buildBoot().support;
    for (let i=0;i<upper.length;i+=3) lowest=Math.min(lowest,e[1]*upper[i]+e[5]*(upper[i+1]-.007)+e[9]*(upper[i+2]+.070));
    return -lowest + .003;
  }
  get stride() { return this.motion.phase; }
  get dribbleTouch() { return this.motion.touch; }
  get dribbleFoot() { return this.motion.touchSide; }
  resetAnimation() {
    this.motion.reset();
    this.hairStyle.userData.cut.reset();
    this.flow.reset();
    this.animate(0,0,0);
  }
  syncSkin() {
    for (const {bend,joint} of this.links) bend.quaternion.copy(joint.quaternion);
  }
  replayNodes(includeHair = true) {
    const arms = [this.leftArm,this.rightArm].flatMap(arm=>[arm,arm.userData.elbow,arm.userData.wrist,...arm.userData.fingers]);
    const legs = [this.leftLeg,this.rightLeg].flatMap(leg=>[leg,leg.userData.knee,leg.userData.ankle]);
    const core=[this.group,this.hips,this.body,this.head,...arms,...legs];
    if (includeHair) core.push(...this.hairStyle.userData.cut.movingNodes());
    return core;
  }
  animate(dt, speed, turning, slide = 0, gait = 1, stance = 0, context = {}) {
    this.motion.update(dt,speed,turning,slide,gait,stance,context);
    const cold=this.motion.celebrationKind===6 ? this.motion.celebrationWeight : 0;
    if (cold>.002 || this.coldExpression) this.applyExpression(cold>.002 ? cold : 0);
    this.syncSkin();
    this.hairStyle.userData.cut.step(dt,speed,turning,this.motion,this);
    this.flow.step(dt,speed,context,this.motion.phase);
  }
  kick(direction, facing = 0, kind = 'shot', foot = 'right', ballHeight = 0, power = .5) {
    const yaw = direction ? Math.atan2(direction.x,direction.z)-facing : 0;
    this.motion.play(kind,Math.atan2(Math.sin(yaw),Math.cos(yaw)),foot,ballHeight,power);
    if (kind==='cut') this.flow.signal('cut',power);
    else if (kind==='flick' || kind==='push') this.flow.signal('skill',power);
  }
  knockDown(side) { this.motion.knockDown(side); this.flow.reset(); }
  cancelKick(kind) { this.motion.cancel(kind); }
  celebrate(kind = 0, pointDown = false, slideReach, duration) { this.motion.celebrate(kind,pointDown,slideReach,duration); }
  stagger(side) { this.motion.stagger(side); }
}
return PlayerVisual;
})();
