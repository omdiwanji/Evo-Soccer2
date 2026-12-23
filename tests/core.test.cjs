const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../src/vendor/three.min.js');

const root = path.resolve(__dirname, '..', 'src');
const paint = { clearRect(){}, strokeText(){}, fillText(){}, fillRect(){} };
const world = vm.createContext({ window:{THREE}, innerWidth:1180, document:{createElement:()=>({getContext:()=>paint})} });
for (const script of ['arena-themes','arena-lighting','pitch-grass','sports-camera','lobby-camera','ego-flow','gameplay-audio','player-movement','athletic-animation','athlete-style','athlete-mesh','athlete-hair','athlete-aura-effects','athlete-flow','player-visual','ball-skins','ball-control','ball-vfx','input','rank-profile','match-summary','tactical-ai','goalkeeper-visual','goalkeeper-ai','rewards','cosmetic-signatures','cosmetic-effects','post-goal']) {
  vm.runInContext(fs.readFileSync(path.join(root,script+'.js'),'utf8'),world,{filename:script+'.js'});
}
const { ActionCamera, PlayerMovement, PlayerVisual, PlayerRankProfile, TeamTactics, difficultyAtRating } =
  vm.runInContext('({ActionCamera, PlayerMovement, PlayerVisual, PlayerRankProfile, TeamTactics, difficultyAtRating})',world);
const vector = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const arena = { halfWidth:13, halfLength:23 };
const { CosmeticCollection, CosmeticEffects, EVO_CONTAINERS, hourlyCratePool, activeCrate, GoalkeeperBrain, MatchStats, forecastBall, BallPresentation } =
  vm.runInContext('({CosmeticCollection,CosmeticEffects,EVO_CONTAINERS,hourlyCratePool,activeCrate,GoalkeeperBrain,MatchStats,forecastBall,BallPresentation})',world);
const { Ball, ArcadeBallControl, PlayerKicks, EgoFlow, GameplayAudio, DRIVE_COST } =
  vm.runInContext('({Ball,ArcadeBallControl,PlayerKicks,EgoFlow,GameplayAudio,DRIVE_COST})',world);
const { GoalkeeperEntity, SystemKeepers }=vm.runInContext('({GoalkeeperEntity,SystemKeepers})',world);
const { GoalReplay, GoalSignature, crateReel, crateOpeningFrame, egoistCameraShot }=
  vm.runInContext('({GoalReplay, GoalSignature, crateReel, crateOpeningFrame, egoistCameraShot})',world);
const { ARENA_STYLE, ArenaLighting, EVO_COSMETICS, EVO_AURA_ITEMS, cosmeticById, crateName, CelebrationSignature }=
  vm.runInContext('({ARENA_STYLE,ArenaLighting,EVO_COSMETICS,EVO_AURA_ITEMS,cosmeticById,crateName,CelebrationSignature})',world);
const { CELEBRATION_TIME, TIDAL_RUN_UP, CANOPY_SALUTE, tidalSlideTravel, tidalCelebrationTravel }=
  vm.runInContext('({CELEBRATION_TIME,TIDAL_RUN_UP,CANOPY_SALUTE,tidalSlideTravel,tidalCelebrationTravel})',world);

test('grass reacts to planted feet and rolls, skips aerial gaps, and recovers after contact',()=>{
  const PitchGrass=vm.runInContext('PitchGrass',world);
  const venue={...arena,theme:'ocean',style:ARENA_STYLE.ocean,group:new THREE.Group(),
    environment:{reduced:false},lighting:{bind(){}}};
  const grass=new PitchGrass(venue);
  const indexAt=(x,z)=>Math.floor((z-grass.minZ)*grass.scaleZ)*grass.width+Math.floor((x-grass.minX)*grass.scaleX);
  const read=(x,z)=>grass.strength[indexAt(x,z)];
  const planted=new THREE.Object3D(), raised=new THREE.Object3D();
  planted.position.set(-1,.082,0);
  raised.position.set(1,.6,0);
  const runner={velocity:vector(0,0,3),facing:0,visual:{
    leftLeg:{userData:{ankle:planted}},rightLeg:{userData:{ankle:raised}}
  }};
  const ball={radius:.12,position:vector(0,.12,-2),velocity:vector(0,0,12)};
  grass.update(.04,ball,[runner],[]);
  assert.ok(read(-1,.05)>.3);
  assert.equal(read(1,.05),0);
  planted.position.y=.6;
  raised.position.set(1,.16,0);
  raised.rotation.x=.65;
  grass.update(.008,ball,[runner],[]);
  assert.ok(grass.bytes[indexAt(1,.112)*4]>130);
  assert.ok(read(1,-.054)<.30);
  ball.position.z=-1.46;
  grass.update(.04,ball,[],[]);
  assert.ok(read(0,-1.74)>.30);
  ball.position.set(0,.31,-1.1);
  grass.update(.04,ball,[],[]);
  assert.equal(read(0,-1.1),0);
  ball.position.set(0,.12,-.76);
  grass.update(.04,ball,[],[]);
  assert.equal(read(0,-1.10),0);
  ball.position.y=1;
  for (let i=0;i<62;i++) grass.update(.04,ball,[],[]);
  assert.equal(grass.active.size,0);
  ball.position.y=.12;
  grass.update(.04,ball,[],[]);
  grass.reset();
  assert.equal(grass.bytes.filter((_,index)=>index%4===0).some(Boolean),false);
  grass.dispose();
});

test('a stationary ball parts the grass and physics bounces leave a mark between renders',()=>{
  const PitchGrass=vm.runInContext('PitchGrass',world);
  const venue={...arena,theme:'neon',style:ARENA_STYLE.neon,group:new THREE.Group(),roundCorner(){},
    environment:{reduced:false},lighting:{bind(){}}};
  const grass=venue.grass=new PitchGrass(venue);
  const ball=new Ball(venue.group);
  const read=(x,z,channel=0)=>grass.bytes[
    (Math.floor((z-grass.minZ)*grass.scaleZ)*grass.width+Math.floor((x-grass.minX)*grass.scaleX))*4+channel
  ];
  ball.position.set(0,ball.radius,0);
  grass.update(.008,ball,[],[]);
  assert.ok(read(0,0)>170);
  assert.ok(read(-.085,0,1)<108);
  assert.ok(read(.085,0,1)>150);
  const game={arena:venue,activePlayers:()=>[],audio:{hit(){}}};
  ball.position.set(2,ball.radius+.08,0);
  ball.velocity.set(0,-7,0);
  for (let i=0;i<3;i++) ball.integrate(1/120,game);
  assert.ok(ball.position.y>ball.radius+.02);
  grass.update(.009,ball,[],[]);
  assert.ok(read(2,0)>170);
  assert.equal(read(1,0),0);
  grass.dispose();
});

test('every arena restores its exact grading, sky, fog, lights and material values after goal cues and skips',()=>{
  const themes=['grid','wave','solar','shatter','evo-grid','pollen','burst'];
  for (const [theme,style] of Object.entries(ARENA_STYLE)) {
    const scene=new THREE.Scene();
    scene.background=new THREE.Color(style.sky);
    scene.fog=new THREE.Fog(style.fog,style.fogNear,style.fogFar);
    const venue={theme,style,scene,group:new THREE.Group(),halfWidth:13,halfLength:23};
    const light=new ArenaLighting(venue), renderer={toneMappingExposure:style.exposure};
    const trim=new THREE.MeshStandardMaterial({color:style.line,emissive:style.glow,emissiveIntensity:1.31});
    light.build();
    light.bind(trim,{color:'line',emissive:'line'},{emissiveIntensity:'lamps'});
    const snapshot=()=>[
      ...scene.background.toArray(),...scene.fog.color.toArray(),scene.fog.near,scene.fog.far,
      ...trim.color.toArray(),...trim.emissive.toArray(),trim.emissiveIntensity,
      renderer.toneMappingExposure,...light.grade.toArray(),light.bloom,light.bloomThreshold,
      ...venue.group.children.filter(node=>node.isLight).flatMap(node=>[...node.color.toArray(),node.intensity])
    ];
    const base=snapshot();
    for (const look of themes) {
      const cue=light.cue({style:look},'red',vector(1,.5,23.15));
      light.play(cue,renderer);
      light.step(.75);
      const live=snapshot();
      assert.notDeepEqual(live,base);
      light.step(cue.duration-.88);
      assert.ok(light.mix<.10 && light.mix>0);
      light.step(.15);
      assert.equal(light.override,null);
      assert.deepEqual(snapshot(),base);
      light.play(cue,renderer);
      light.step(.75);
      assert.deepEqual(snapshot(),live);
      assert.equal(light.release(),true);
      light.step(.23);
      assert.ok(light.mix>0);
      light.step(.26);
      assert.equal(light.particles.visible,false);
      assert.deepEqual(snapshot(),base);
    }
  }
});

test('the four stadium beams cover separate quadrants without a midfield irradiance spike',()=>{
  const luminance=color=>color.r*.2126+color.g*.7152+color.b*.0722;
  for (const [theme,style] of Object.entries(ARENA_STYLE)) {
    const scene=new THREE.Scene();
    scene.background=new THREE.Color(style.sky);
    scene.fog=new THREE.Fog(style.fog,style.fogNear,style.fogFar);
    const venue={theme,style,scene,group:new THREE.Group(),halfWidth:13,halfLength:23};
    const lighting=new ArenaLighting(venue);
    lighting.build();
    const uniformLight=venue.group.children.filter(light=>light.isDirectionalLight || light.isHemisphereLight)
      .reduce((total,light)=>total+luminance(light.color)*light.intensity*(light.isDirectionalLight
        ? light.position.clone().normalize().y : 1),0);
    const at=(x,z)=>lighting.spots.reduce((total,{lamp,target})=>{
      const ray=lamp.position.clone().sub(vector(x,0,z));
      const distance=ray.length();
      const aim=lamp.position.clone().sub(target.position).normalize();
      const cone=THREE.MathUtils.smoothstep(ray.normalize().dot(aim),Math.cos(lamp.angle),Math.cos(lamp.angle*(1-lamp.penumbra)));
      const fade=Math.max(0,1-(distance/lamp.distance)**4)**2;
      return total+luminance(lamp.color)*ray.y*cone*fade*lamp.intensity/(distance**lamp.decay);
    },uniformLight);
    for (const time of [0,3,9,18]) {
      lighting.time.value=time;
      lighting.sweepSpots();
      const sides=[[-9,-18],[-9,18],[9,-18],[9,18]].map(([x,z])=>at(x,z));
      const center=at(0,0);
      assert.ok(center<=Math.max(...sides)*1.02,theme);
      assert.ok(Math.max(center,...sides)/Math.min(center,...sides)<1.19,theme);
    }
    for (const {lamp,target} of lighting.spots) {
      assert.ok(Math.sign(target.position.x)===Math.sign(lamp.position.x) && Math.abs(target.position.x)>5,theme);
      assert.ok(Math.sign(target.position.z)===Math.sign(lamp.position.z) && Math.abs(target.position.z)>9,theme);
    }
  }
});

test('every ball skin builds distinct geometry while equipping preserves the live ball state',()=>{
  const ball=new Ball(new THREE.Scene());
  ball.position.set(3,1,11);
  ball.velocity.set(9,2,16);
  ball.mesh.rotation.set(.16,.34,.71);
  ball.spinY=22;
  const snapshot=()=>[ball.radius,...ball.position.toArray(),...ball.velocity.toArray(),...ball.mesh.quaternion.toArray(),ball.spinY];
  const initial=snapshot(), signatures=new Set();
  const skins=EVO_COSMETICS.filter(item=>item.type==='ball');
  for (const item of skins) {
    ball.visual.setSkin(item);
    assert.equal(ball.visual.key,item.skin,item.id);
    const nodes=[];
    ball.visual.root.traverse(node=>{
      if (node.geometry) nodes.push(`${node.type}:${node.geometry.type}:${node.geometry.attributes.position.count}`);
    });
    signatures.add(nodes.sort().join('|'));
    assert.ok(nodes.length>=3,item.id);
    ball.visual.step(.1,24,22);
    assert.ok(ball.visual.energy.value>.4);
    assert.deepEqual(snapshot(),initial);
  }
  assert.equal(signatures.size,skins.length);
  const profile=new PlayerRankProfile(), collection=new CosmeticCollection(profile);
  profile.inventory.push('neon-ball');
  assert.ok(collection.equip(skins.find(item=>item.id==='neon-ball')));
  assert.equal(collection.equipped('ball').skin,'cyber');
  assert.ok(collection.equip(collection.equipped('ball')));
  assert.equal(collection.equipped('ball'),undefined);
  assert.equal(ball.radius,.12);
});

test('the UTC spotlight cycles through the six arena containers with one aura and exact odds',()=>{
  for (let hour=0;hour<18;hour++) {
      const tier=activeCrate(hour);
      const pool = hourlyCratePool(tier,hour);
      assert.equal(pool.reduce((total,entry)=>total+entry.odds,0),100);
      assert.equal(new Set(pool.map(entry=>entry.item.id)).size,tier.entries.length);
      assert.ok(pool.every(({item,odds})=>odds>0 && (item.theme===tier.id || item.type==='aura')));
      assert.equal(pool.filter(entry=>entry.item.type==='aura').length,1);
      assert.ok(pool.every(entry=>entry.item.type!=='kit'));
      assert.ok(pool.at(-1).item.rare);
      assert.deepEqual(pool,hourlyCratePool(tier,hour));
      assert.notEqual(tier,activeCrate(hour+1));
      assert.equal(tier,activeCrate(hour+EVO_CONTAINERS.length));
  }
  assert.equal(activeCrate(0).id,'neon');
  assert.equal(activeCrate(1).id,'ocean');
  assert.deepEqual(Array.from(EVO_CONTAINERS,tier=>tier.id),Object.keys(ARENA_STYLE));
  assert.equal(new Set(EVO_CONTAINERS.flatMap(tier=>tier.entries.filter(item=>item.type==='aura'))).size,6);
  assert.deepEqual(Array.from(EVO_CONTAINERS,crateName),['Neon Crate','Ocean Crate','EVO Crate','Inferno Crate','Frost Crate','Jungle Crate']);
  assert.equal(EVO_COSMETICS.length,30);
  assert.equal(new Set(EVO_COSMETICS.map(item=>item.id)).size,30);
  assert.equal(cosmeticById('neon-lightning-trail').theme,'pro');
  assert.equal(cosmeticById('neon-lightning-trail').name,'EVO Lightning');
  assert.equal(cosmeticById('speed-aura').name,'Leaf Speed');
  assert.equal(cosmeticById('pro-ball').name,'EVO Ball');
});

test('the 40-card reel lands on the saved reward and shows only items from its opening hour',()=>{
  for (let hour=0;hour<EVO_CONTAINERS.length;hour++) {
    const tier=activeCrate(hour);
    const winner=tier.entries.at(-1);
    const cards=crateReel(tier,hour,winner,()=>.01);
    assert.equal(cards.length,40);
    assert.equal(cards[34],winner);
    assert.ok(cards.every(item=>tier.entries.includes(item)));
  }
});

test('the crate animation, four-second reel, and landing hold finish in order',()=>{
  const openingEnd=1.85, spinEnd=openingEnd+4;
  assert.equal(crateOpeningFrame(openingEnd-.01).phase,'opening');
  const start=crateOpeningFrame(openingEnd);
  assert.equal(start.phase,'spin');
  assert.equal(start.reelPosition,0);
  assert.ok(crateOpeningFrame(openingEnd+1).reelPosition>.6);
  assert.equal(crateOpeningFrame(spinEnd-.01).landed,false);
  const stop=crateOpeningFrame(spinEnd);
  assert.equal(stop.phase,'spin');
  assert.equal(stop.reelPosition,1);
  assert.equal(stop.landed,true);
  assert.equal(crateOpeningFrame(spinEnd+.79).phase,'spin');
  assert.equal(crateOpeningFrame(spinEnd+.8).phase,'reveal');
});

test('the lobby camera holds its initial framing and glides to the shop and back from opening',()=>{
  const LobbyCamera=vm.runInContext('LobbyCamera',world);
  const camera=new THREE.PerspectiveCamera(56,1180/760,.1,160);
  const surface={addEventListener(){},setAttribute(){},classList:{toggle(){},remove(){}}};
  const room={heroX:-1.7,shopX:2.3};
  const controller=new LobbyCamera(camera,new THREE.Group(),surface,room);
  controller.update(0,true);
  const play=camera.position.clone();
  controller.update(.016);
  assert.ok(camera.position.equals(play));
  controller.setTab('rewards');
  assert.ok(camera.position.equals(play));
  controller.update(.2);
  const middle=camera.position.clone();
  controller.update(.32);
  const shop=camera.position.clone();
  assert.ok(middle.distanceTo(play)>.3 && middle.distanceTo(shop)>.3);
  controller.opening=true;
  controller.update(.52);
  assert.ok(Math.abs(vector(room.shopX,1.28,1.1).project(camera).x)<1e-6);
  const armedDistance=camera.position.z;
  controller.openingTime=1.65;
  controller.update(.016);
  assert.ok(camera.position.z>armedDistance+.8);
  controller.opening=false;
  controller.update(.52);
  assert.ok(camera.position.distanceTo(shop)<1e-6);
});

test('auto resolution reduces sustained pressure and recovers within its limits',()=>{
  const AdaptiveResolution=vm.runInContext('AdaptiveResolution',world);
  const quality=new AdaptiveResolution(1.5);
  assert.equal(quality.step(2),false);
  for(let i=0;i<180;i++) quality.step(.038);
  assert.equal(quality.scale,.67);
  for(let i=0;i<2400;i++) quality.step(1/60);
  assert.equal(quality.scale,1.5);
});

test('each arena goal builds a different scene effect and releases its geometry after playback',()=>{
  const effect=new GoalSignature(new THREE.Scene());
  const types=new Set();
  for (const tier of EVO_CONTAINERS.filter(tier=>tier.id===tier.arena)) {
    const item=tier.entries.find(entry=>entry.type==='goal');
    assert.equal(effect.start(vector(0,.4,23),item),true);
    effect.step(.40);
    assert.ok(effect.root.visible);
    types.add(effect.root.children.map(node=>node.type+':'+node.geometry?.type).join(','));
    effect.step(effect.duration);
    assert.equal(effect.root.children.length,0);
    assert.equal(effect.root.visible,false);
  }
  assert.equal(types.size,Object.keys(ARENA_STYLE).length);
});

test('Solar Eruption sends up heat rings and jungle vines climb the scored end wall',()=>{
  const effect=new GoalSignature(new THREE.Scene());
  effect.start(vector(.42,.5,23.20),cosmeticById('favela-goal'),{...arena,goalHalfWidth:3});
  effect.step(1);
  const ring=effect.root.getObjectByName('Rising thermal ring');
  assert.ok(ring.position.y>1 && ring.material.opacity>0);
  assert.ok(effect.root.getObjectByName('Volcanic caldera').scale.y>.9);
  assert.ok(effect.root.getObjectByName('Lava down the volcano').geometry.drawRange.count>0);
  for (const side of [-1,1]) {
    effect.start(vector(.42,.5,side*23.20),cosmeticById('moss-goal'),{...arena,goalHalfWidth:3});
    const vine=effect.root.getObjectByName('Wall-climbing goal vine');
    assert.equal(vine.geometry.drawRange.count,0);
    effect.step(2.2);
    assert.ok(vine.geometry.drawRange.count>0);
    const tip=vine.localToWorld(vine.geometry.parameters.path.getPointAt(1));
    assert.ok(tip.y>4.5 && Math.abs(tip.z-side*23.1)<.3);
  }
});

test('Cold visibly rubs the crossed arms without clipping',()=>{
  const visual=new PlayerVisual();
  visual.celebrate(6);
  const jointInBody=node=>visual.body.worldToLocal(node.getWorldPosition(vector()));
  const wristHeights=[[],[]];
  for (let i=0;i<112;i++) {
    visual.animate(1/60,0,0);
    if (i<36) continue;
    const upper=jointInBody(visual.leftArm.userData.wrist), lower=jointInBody(visual.rightArm.userData.wrist);
    wristHeights[0].push(upper.y);
    wristHeights[1].push(lower.y);
    assert.ok(upper.x<-.02 && lower.x>.02);
    assert.ok(upper.y-lower.y>.12);
    assert.ok(upper.z>.18 && lower.z>.19);
    assert.ok(Math.abs(visual.group.position.y)<.02);
    const highArm=new THREE.Line3(jointInBody(visual.leftArm.userData.elbow),upper);
    const lowArm=new THREE.Line3(jointInBody(visual.rightArm.userData.elbow),lower);
    for (let j=0;j<=8;j++) {
      const point=highArm.at(j/8,vector());
      assert.ok(lowArm.closestPointToPoint(point,true,vector()).distanceTo(point)>.10);
    }
  }
  for (const heights of wristHeights) {
    assert.ok(Math.max(...heights)-Math.min(...heights)>.075);
  }
});

test('Heat Check draws the bow, releases, and clears the arrow on impact',()=>{
  const scene=new THREE.Scene(), visual=new PlayerVisual(), effect=new CelebrationSignature(scene);
  const rival=new PlayerVisual();
  scene.add(visual.group,rival.group);
  const target=vector(0,0,1.8);
  const {release,impact}=vm.runInContext('HEAT_CHECK',world);
  visual.celebrate(8);
  effect.start(8,0xff7211);
  let lastZ=0;
  for(let i=1;i<=124;i++){
    visual.animate(1/60,0,0);
    effect.step(1/60,vector(),0,0,visual,target);
    const {bow,age}=effect;
    if(age>.6 && age<release) assert.ok(bow.root.visible && bow.arrow.scale.z>.54);
    if(age>release && age<impact) {
      assert.ok(bow.arrow.visible && bow.arrow.position.z>lastZ);
      lastZ=bow.arrow.position.z;
    }
    if(age>=impact && age-1/60<impact) rival.knockDown(1);
    rival.animate(1/60,0,0,0,1,0,{holdFall:true});
    if(age>impact) assert.equal(bow.arrow.visible,false);
  }
  assert.ok(lastZ>1.7 && !effect.bow.root.visible);
  assert.ok(rival.head.getWorldPosition(vector()).y<.6);
});

test('Heat Check extends the pointing arm toward the rival and draws the other hand to the shoulder',()=>{
  const visual=new PlayerVisual();
  visual.celebrate(8,false);
  for(let i=0;i<90;i++) visual.animate(1/60,0,0);
  const hand=visual.leftArm.userData.wrist.getWorldPosition(vector());
  const shoulder=visual.leftArm.getWorldPosition(vector());
  const drawn=visual.rightArm.userData.wrist.getWorldPosition(vector());
  assert.ok(hand.z-shoulder.z>.31 && hand.y>shoulder.y+.08);
  assert.ok(drawn.distanceTo(visual.rightArm.getWorldPosition(vector()))<.24);
  assert.ok(visual.leftArm.userData.fingers[0].rotation.x>0);
});

test('Tidal Knee Slide holds the salute, planted knees and spray in the final second',()=>{
  const scene = new THREE.Scene(), visual = new PlayerVisual();
  const model = new THREE.Group();
  model.add(visual.group);
  scene.add(model);
  const accent = new CelebrationSignature(scene);
  const jointInBody = node=>visual.body.worldToLocal(node.getWorldPosition(vector()));
  const travel = 9.3;
  visual.celebrate(5,false,0,CELEBRATION_TIME);
  accent.start(5,0x42cef0,CELEBRATION_TIME);
  let previous, distanceAfterPlant;
  for (let i=1;i/60<CELEBRATION_TIME;i++) {
    const t=i/60;
    model.position.z=travel*tidalSlideTravel(t,CELEBRATION_TIME);
    visual.animate(1/60,3,0);
    accent.step(1/60,model.position,0,0,visual);
    if (t<.8) continue;
    const upper=jointInBody(visual.rightArm.userData.wrist), lower=jointInBody(visual.leftArm.userData.wrist);
    assert.ok(upper.y>.68 && upper.x<-.13 && lower.y<.37 && lower.x<.03);
    for (const leg of [visual.leftLeg,visual.rightLeg]) {
      const knee = leg.userData.knee.getWorldPosition(vector());
      assert.ok(knee.y>.04 && knee.y<.13);
    }
    assert.ok(accent.foam.visible && accent.water.geometry.drawRange.count>55);
    const z=model.position.z;
    distanceAfterPlant ??= z;
    if (previous!==undefined) assert.ok(z>previous && z-previous>.012);
    previous=z;
  }
  assert.ok(previous-distanceAfterPlant>6.5 && accent.foam.scale.z>4);
  accent.clear();
  assert.ok(!accent.water.visible && !accent.foam.visible);
});

test('Tidal accelerates into the knee slide and carries its speed across the transition',()=>{
  const dt=.016, at=tidalCelebrationTravel(TIDAL_RUN_UP);
  const before=at-tidalCelebrationTravel(TIDAL_RUN_UP-dt);
  const after=tidalCelebrationTravel(TIDAL_RUN_UP+dt)-at;
  assert.ok(at>.14 && before>tidalCelebrationTravel(dt)*15);
  assert.ok(Math.abs(before-after)<before*.02);
  assert.ok(tidalCelebrationTravel(CELEBRATION_TIME)-tidalCelebrationTravel(CELEBRATION_TIME-dt)>.001);
});

test('Sui turns and lands on both feet at different frame rates',()=>{
  const visual=new PlayerVisual();
  for (const fps of [30,60,144]) {
    visual.resetAnimation();
    visual.celebrate(CANOPY_SALUTE.pose);
    let apex=0, landings=0, previousHeight=0;
    for (let i=0;i<fps*2;i++) {
      visual.animate(1/fps,0,0);
      const height=visual.group.position.y;
      apex=Math.max(apex,height);
      if (height===0 && previousHeight>0) {
        landings++;
        assert.ok(Math.abs(visual.group.quaternion.y)>.99);
        for (const leg of [visual.leftLeg,visual.rightLeg]) assert.ok(Math.abs(visual.lowestFoot(leg))<.025);
      }
      previousHeight=height;
    }
    assert.equal(landings,1);
    assert.ok(apex>.50);
  }
});

test('container debit, award, duplicate credit, and equipped items persist through a reveal reload',()=>{
  const data = new Map();
  const storage = {getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
  const original = new PlayerRankProfile(storage);
  original.coins = 200; original.crates = 1;
  const collection = new CosmeticCollection(original);
  const [neon,ocean] = EVO_CONTAINERS;
  const hour = 0;
  const item = hourlyCratePool(neon,hour).at(-1).item;
  assert.equal(collection.open({...ocean},hour,true,()=>.999),null);
  assert.equal(collection.open(neon,hour,true,()=>.999).id,item.id);
  assert.equal(collection.open(neon,hour,false,()=>0),null);
  const restored = new PlayerRankProfile(storage);
  const reloaded = new CosmeticCollection(restored);
  assert.equal(restored.pendingCrate.id,item.id);
  assert.equal(restored.pendingCrate.delivered,false);
  assert.equal(restored.coins,200);
  assert.equal(restored.crates,0);
  assert.equal(reloaded.equip(item),false);
  assert.equal(reloaded.deliver().delivered,true);
  assert.equal(reloaded.equip(item),true);
  reloaded.claim();
  assert.equal(reloaded.open(neon,hour,false,()=>.999).duplicate,true);
  assert.equal(restored.coins,200-neon.cost);
  reloaded.deliver();
  reloaded.deliver();
  assert.equal(restored.coins,200-neon.cost+15);
  const saved = new PlayerRankProfile(storage);
  const savedCollection = new CosmeticCollection(saved);
  assert.equal(savedCollection.equipped(item.type),item);
  assert.deepEqual(Array.from(saved.inventory),[item.id]);

});

test('retired cosmetics are removed from loadouts and unfinished openings are refunded once',()=>{
  const data=new Map();
  const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
  const saved=new PlayerRankProfile(storage);
  saved.inventory.push('chalk-ball','neon-lightning-trail','speed-aura','ace-aura');
  saved.equipment={ball:'chalk-ball',trail:'neon-lightning-trail',aura:'speed-aura'};
  saved.pendingCrate={id:'chalk-ball',tier:'championship',duplicate:false,delivered:false};
  saved.save();
  const profile=new PlayerRankProfile(storage);
  const collection=new CosmeticCollection(profile);
  assert.deepEqual(Array.from(profile.inventory),['neon-lightning-trail','speed-aura']);
  assert.equal(collection.equipped('ball'),undefined);
  assert.equal(collection.equipped('trail').name,'EVO Lightning');
  assert.equal(collection.equipped('aura').name,'Leaf Speed');
  assert.equal(profile.pendingCrate,null);
  assert.equal(profile.coins,95);
  const restored=new PlayerRankProfile(storage);
  new CosmeticCollection(restored);
  assert.equal(restored.coins,95);
  restored.pendingCrate={id:'pro-trail',tier:'pro',delivered:false,useToken:true};
  new CosmeticCollection(restored);
  assert.equal(restored.crates,1);
  assert.equal(restored.coins,95);
  assert.equal(restored.pendingCrate,null);
});

test('auras unlock only from crates, keep their odds and equip across reloads',()=>{
  const data=new Map();
  const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
  const aura=EVO_AURA_ITEMS.puzzle;
  const original=new PlayerRankProfile(storage);
  original.crates=2;
  original.coins=200;
  original.equipment.aura=aura.id;
  original.equipment.kit='neon-kit';
  original.inventory.push('neon-kit');
  original.save();
  const profile=new PlayerRankProfile(storage);
  const collection=new CosmeticCollection(profile);
  assert.equal(collection.equipped('aura'),undefined);
  assert.equal(collection.equip(aura),false);
  assert.equal(collection.buy,undefined);
  assert.ok(!profile.inventory.includes('neon-kit'));
  assert.equal(profile.equipment.kit,undefined);
  assert.equal(profile.coins,200);

  const evoHour=EVO_CONTAINERS.findIndex(tier=>tier.id==='pro');
  const evo=activeCrate(evoHour);
  const before=hourlyCratePool(evo,evoHour);
  assert.equal(collection.open(evo,evoHour,true,()=>.32).id,aura.id);
  collection.deliver();
  assert.equal(collection.equip(aura),true);
  const restored=new CosmeticCollection(new PlayerRankProfile(storage));
  assert.equal(restored.equipped('aura'),aura);
  assert.deepEqual(hourlyCratePool(evo,evoHour),before);
  restored.claim();

  const duplicate=restored.open(evo,evoHour,true,()=>.35);
  assert.equal(duplicate.id,aura.id);
  assert.equal(duplicate.duplicate,true);
  assert.equal(restored.profile.inventory.filter(id=>id===aura.id).length,1);
  assert.equal(restored.equip(aura),true);
  assert.equal(restored.equipped('aura'),undefined);
  assert.equal(restored.owns(aura),true);
});

test('equipped trail draws a ribbon and the goal effect expires cleanly',()=>{
  const scene = new THREE.Scene();
  const effects = new CosmeticEffects(scene);
  const ball = {position:vector(),velocity:vector(6,0,0)};
  effects.configureTrail({style:'ribbon',color:0x00a8ff});
  for(let i=0;i<20;i++) { ball.position.x+=.1; effects.step(1/60,ball,true); }
  assert.ok(effects.trail.visible && effects.trail.geometry.drawRange.count > 0);
  effects.goal(ball.position,{style:'shock',color:0xffffff});
  assert.ok(effects.goalSignature.root.visible && !effects.burst.visible);
  for(let i=0;i<100;i++) effects.step(1/60,ball,false);
  assert.ok(!effects.goalSignature.root.visible && !effects.burst.visible && !effects.shock.visible && !effects.trail.visible);
});

function actor(x=0,z=0,team='blue',isKeeper=false) {
  const player = { team,isKeeper,facing:0,position:vector(x,0,z),velocity:vector(),group:new THREE.Group(),
    visual:{animate(){}}, forward(){return vector(Math.sin(this.facing),0,Math.cos(this.facing));} };
  player.movement = new PlayerMovement(player);
  return player;
}

test('practice keeper cuts the angle and drops to defend an incoming shot',()=>{
  const scene=new THREE.Scene();
  const p=new GoalkeeperEntity(scene,'blue'); p.position.set(0,0,-21.25);
  const brain=new GoalkeeperBrain(p,()=>.5);
  const carrier = actor(9,3,'red');
  const ball=new Ball(scene); ball.position.copy(carrier.position); ball.claim(carrier);
  const game={mode:'practice',arena:{...arena,goalHalfWidth:2.8,goalHeight:2.5,roundCorner(){return null}},ball};
  const support = brain.prediction(game);
  assert.ok(support.target.x > 1 && support.target.z > -21 && support.target.z < -17);
  ball.owner = null; ball.position.set(0,.4,-15); ball.velocity.z = -15;
  const defense = brain.prediction(game);
  assert.ok(defense.onFrame && defense.target.z < -21);
  assert.ok(defense.goalThreat && defense.time>0);
});

for (const side of [-1,1]) for (const forward of [0,1]) test(`holding ${forward?'W + ':''}${side<0?'A':'D'} keeps steering through a full turn`,()=>{
  const player=actor();
  const camera=new ActionCamera(new THREE.PerspectiveCamera(60,16/9,.1,120));
  const ball={owner:null,position:vector(3,.265,1)};
  const game={player,camera,arena,toast(){}};
  const input={getMovement:()=>new THREE.Vector2(side,forward).normalize(),down:()=>false,tap:()=>false};
  camera.reset(player,arena);
  let turn=0;
  for(let i=0;i<210;i++){
    const before=camera.forward.clone();
    player.movement.update(1/60,input,ball,game);
    camera.update(1/60,player,arena);
    const step=-side*Math.asin(before.cross(camera.forward).y);
    assert.ok(step>0 && step<=2.9/60+1e-6);
    turn+=step;
    if(i===5) assert.ok(player.position.x*side<0);
    if(i>30) assert.ok(player.velocity.dot(camera.right)*side>1);
  }
  assert.ok(turn>2*Math.PI);
  const previous = camera.forward.clone();
  player.velocity.set(0,0,0);
  player.facing+=Math.PI;
  camera.update(.25,player,arena);
  assert.ok(previous.dot(camera.forward)>.9999);
});

test('carrying caps sprint speed at 84% and a sprint push grants full speed before self-collection',()=>{
  const p=actor(), ball=new Ball(new THREE.Scene());
  const game={player:p,arena,audio:{hit(){}},toast(){}};
  const stride=()=>p.movement.updateIntent(1/120,vector(0,0,1),{sprint:true},ball,game);
  p.ballControl=new ArcadeBallControl(p,ball);
  ball.claim(p);
  for (let i=0;i<80;i++) stride();
  assert.ok(Math.abs(p.velocity.length()-9.1*.84)<.02);
  ball.position.copy(p.position).add(vector(0,.12,.47));
  p.ballControl.contact({kind:'push',direction:vector(0,0,1),loft:0},game);
  assert.equal(ball.owner,null);
  assert.equal(ball.mayCollect(p),false);
  assert.ok(ball.pickupDelay>=.5 && ball.pickupDelay<=.8);
  assert.ok(ball.velocity.z>9.1);
  stride();
  assert.ok(p.velocity.length()>9.1*.84 && p.velocity.length()<9.1);
  for (let i=0;i<64;i++) stride();
  assert.ok(Math.abs(p.velocity.length()-9.1)<.02);
});

test('the rebound angle chooses bicycle, scissor or half-volley and keeps aim toward the away goal',()=>{
  const p=actor(1,16), ball=new Ball(new THREE.Scene());
  const field={...arena,goalHalfWidth:3,goalHeight:2.5,roundCorner(){return null;}};
  const game={arena:field,camera:{aimDirection:vector(0,0,-1)},player:p};
  const kicks=new PlayerKicks(p,ball);
  ball.position.set(1,1.57,16.8);
  ball.velocity.set(0,-2,-5);
  ball.reboundTime=1;
  p.facing=Math.PI;
  const overhead=kicks.reboundStrike(game);
  assert.equal(overhead.kind,'bicycle');
  assert.ok(overhead.direction.z>.95);
  p.facing=0;
  p.velocity.x=5;
  ball.position.y=1.05;
  assert.equal(kicks.reboundStrike(game).kind,'scissor');
  ball.position.y=.44;
  assert.equal(kicks.reboundStrike(game).kind,'first');
  ball.reboundTime=0;
  assert.equal(kicks.reboundStrike(game),null);
});

test('a live wall rebound charges 18 Drive for a half-volley and 32 for an aerial strike',()=>{
  const p=actor(), scene=new THREE.Scene(), ball=new Ball(scene), game={player:p,toast(){}};
  p.visual={animate(){},kick(){}};
  p.ballControl=new ArcadeBallControl(p,ball);
  const kicks=new PlayerKicks(p,ball);
  assert.equal(kicks.driveCost('i','first'),8);
  assert.equal(kicks.driveCost('i','scissor'),14);
  ball.reboundTime=1.2;
  assert.equal(kicks.driveCost('i','first'),18);
  assert.equal(kicks.driveCost('i','scissor'),32);
  p.movement.stamina=31;
  assert.equal(kicks.strike('i',.8,game,'bicycle',{direction:vector(0,0,1)}),false);
  assert.equal(p.movement.stamina,31);
  p.movement.stamina=32;
  assert.equal(kicks.strike('i',.8,game,'bicycle',{direction:vector(0,0,1)}),true);
  assert.equal(p.movement.stamina,0);
});

test('Egoist frames the scorer from behind the opponent and settles both knees near the turf',()=>{
  const visual=new PlayerVisual();
  const camera=vector(), target=vector(), rival=vector(0,0,2), scorer=vector();
  egoistCameraShot(scorer,rival,camera,target);
  assert.ok(camera.z>rival.z+2.5 && camera.y<.6 && target.y>camera.y);
  visual.stagger(1);
  for (let i=0;i<90;i++) visual.animate(1/60,0,0);
  const heights=[visual.leftLeg,visual.rightLeg].map(leg=>leg.userData.knee.getWorldPosition(vector()).y);
  assert.ok(heights.every(height=>height>.04 && height<.14),heights.join(', '));
  assert.ok(Math.abs(visual.group.rotation.z)<.01);
  visual.resetAnimation();
  assert.ok(visual.hips.position.y>.6);
});

test('a brief reverse holds heading and vertical aim trim does not change shot azimuth',()=>{
  const player=actor();
  const camera=new ActionCamera(new THREE.PerspectiveCamera(60,16/9,.1,120));
  camera.reset(player,arena);
  player.movement.backing=true;
  player.velocity.set(0,0,-3);
  for(let i=0;i<20;i++)camera.update(1/60,player,arena,{x:1,y:1});
  assert.ok(camera.forward.z>.999);
  assert.ok(camera.aimDirection.distanceTo(camera.forward)<1e-9);
  assert.ok(camera.aimElevation>.4);
});

test('center framing never drifts during a moving turn or along a wall',()=>{
  const player=actor();
  const camera=new ActionCamera(new THREE.PerspectiveCamera(60,16/9,.1,120));
  camera.reset(player,arena);
  assert.deepEqual(camera.camera.position.toArray(),[0,4,-6.2]);
  for(let i=0;i<320;i++){
    const angle=i*.036;
    player.position.set(9+Math.sin(angle)*3.2,0,15+Math.cos(angle)*5);
    player.velocity.set(Math.cos(angle)*5,0,-Math.sin(angle)*8);
    camera.update(1/120,player,arena);
    const point=camera.center.clone().project(camera.camera);
    assert.ok(Math.abs(point.x)<1e-8 && Math.abs(point.y)<1e-8);
    const offset=camera.camera.position.clone().sub(player.position);
    assert.ok(Math.abs(offset.dot(camera.right))<1e-8);
    assert.ok(Math.abs(camera.camera.position.x)<=12.601 && Math.abs(camera.camera.position.z)<=22.601);
  }
});

test('a player can lunge, slide, jockey, and backstep only in the defensive context',()=>{
  const player=actor();
  const camera=new ActionCamera(new THREE.PerspectiveCamera(60,16/9,.1,120));
  camera.reset(player,arena);
  const ball={owner:null,position:vector(0,.265,6),tryTackle:()=>false};
  const game={player,camera,arena,toast(){}};
  const makeInput=(action)=>({getMovement:()=>new THREE.Vector2(),down:key=>action===key,tap:key=>action===key});
  player.movement.update(.016,makeInput('burst'),ball,game);
  assert.ok(player.movement.pressing && !player.movement.sliding);
  player.movement.reset();
  player.movement.update(.016,makeInput('shoot'),ball,game);
  assert.ok(player.movement.sliding);
  player.movement.reset();
  player.movement.update(.016,makeInput('skill'),ball,game);
  assert.ok(player.movement.jockeying);
  player.movement.update(.016,makeInput('pass'),ball,game);
  assert.ok(player.movement.retreatRemaining>0 && player.velocity.z<0);
  ball.owner=player;
  player.movement.reset();
  player.movement.update(.016,makeInput('shoot'),ball,game);
  assert.equal(player.movement.sliding,false);
});

test('rank tuning is continuous and harder ranks improve reaction and keeper reflexes',()=>{
  const low=difficultyAtRating(0), high=difficultyAtRating(1700);
  assert.equal(low.reaction,.55);
  assert.equal(high.reaction,.12);
  assert.ok(high.keeperReaction < low.keeperReaction && high.passVision > low.passVision);
  assert.ok(Math.abs(difficultyAtRating(899).reaction - difficultyAtRating(901).reaction)<.003);
});

test('rating and XP are local, persistent and restricted to completed eligible modes',()=>{
  const memory=new Map();
  const storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
  const profile=new PlayerRankProfile(storage);
  profile.finish(4,0,'practice',true);
  assert.equal(profile.xp,0);
  profile.finish(2,0,'ai',false);
  assert.equal(profile.points,0);
  profile.finish(3,1,'ai',true);
  assert.equal(new PlayerRankProfile(storage).points,34);
  assert.ok(profile.xp>0 && profile.coins>0);
});

test('a five-player team assigns each tactical role once and the carrier presses',()=>{
  const players=[actor(0,-5),actor(9,-8),actor(-9,-8),actor(0,-14),actor(0,-21,'blue',true)];
  const squad=new TeamTactics('blue');
  squad.update(.2,{activePlayers:()=>players,player:players[0],ball:{owner:players[1],position:players[1].position,velocity:vector()}});
  assert.equal(squad.roles.get(players[1]),'press');
  assert.deepEqual([...squad.roles.values()].sort(),['anchor','keeper','left','press','right']);
});

test('the shared model uses rounded sole geometry and no boxes within the ankle',()=>{
  const visual=new PlayerVisual();
  for(const leg of [visual.leftLeg,visual.rightLeg]){
    assert.equal(leg.userData.sole.geometry.type,'ExtrudeGeometry');
    leg.userData.ankle.traverse(node=>assert.notEqual(node.geometry?.type,'BoxGeometry'));
  }
  visual.setHair('#283966','spiked');
  assert.deepEqual(Object.keys(visual.hairstyles).filter(key=>visual.hairstyles[key].visible),['spiked']);
  visual.setSkin('#a86748');
  assert.equal(visual.skinMaterial.color.getHex(),0xa86748);
  assert.equal(visual.skinMaterial.isMeshToonMaterial,true);
});

test('organic limbs bend continuously and all hairstyles use sculpted strand geometry',()=>{
  const visual=new PlayerVisual();
  const styles=vm.runInContext('EVO_HAIRSTYLES.map(([id])=>id)',world);
  for (const style of styles) {
    visual.setHair('#283966',style);
    assert.deepEqual(Object.keys(visual.hairstyles).filter(name=>visual.hairstyles[name].visible),[style]);
    assert.ok(visual.hairstyles[style].userData.cut.meshes.length>8);
  }
  const shells=[];
  visual.group.traverse(node=>{
    if (!node.isMesh) return;
    assert.ok(!['BoxGeometry','CylinderGeometry','CapsuleGeometry'].includes(node.geometry.type));
    if (node.isSkinnedMesh) shells.push(node);
  });
  assert.equal(shells.length,11);
  const arm=visual.leftArm.children.find(mesh=>mesh.isSkinnedMesh && mesh.material===visual.skinMaterial);
  const link=visual.links.find(entry=>entry.joint===visual.leftArm.userData.elbow), original=new THREE.Vector3(), result=new THREE.Vector3();
  const coords=arm.geometry.attributes.position;
  // A bent elbow deforms the lower sleeve continuously while keeping the shoulder fixed.
  link.bend.quaternion.identity();visual.group.position.set(4,0,3);visual.group.updateMatrixWorld(true);
  original.fromBufferAttribute(coords,120);result.copy(original);
  arm.applyBoneTransform(120,result);assert.ok(original.distanceTo(result)<1e-6);
  link.bend.rotation.x=.9;visual.group.updateMatrixWorld(true);
  arm.applyBoneTransform(120,result.copy(original));assert.ok(original.distanceTo(result)>.04);
  const blend=arm.geometry.attributes.skinWeight.array;
  assert.ok(blend.some(value=>value>.15&&value<.85));
  const shader={uniforms:{},fragmentShader:THREE.ShaderLib.toon.fragmentShader};
  visual.skinMaterial.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('outgoingLight +=') && shader.uniforms.evoRim.value>0);
});

test('expanded hair cuts have individual silhouettes, dye maps, fitted strands, and replayable spring motion',()=>{
  const visual=new PlayerVisual();
  const styles=vm.runInContext('Object.keys(ATHLETE_CUTS)',world);
  const signatures=new Set();
  assert.equal(styles.length,12);
  for (const style of styles) {
    visual.setHair('#16161c',style,'#00a8ff','underlayer');
    const cut=visual.hairStyle.userData.cut;
    const silhouette=new THREE.Box3().setFromObject(cut.root,true);
    signatures.add(silhouette.min.toArray().concat(silhouette.max.toArray()).map(n=>n.toFixed(3)).join());
    assert.ok(cut.meshes.some(({base})=>base.getAttribute('hairUnder').array.some(n=>n===1)),style);
    assert.equal(visual.hairDye.value,1);
    assert.equal(visual.hairTips.value.getHex(),0x00a8ff);
    visual.setHeadgear('visor');
    for (const {mesh,node,cap} of cut.meshes) {
      const p=mesh.geometry.attributes.position;
      for (let i=0;i<p.count;i++) {
        const y=p.getY(i)+node.position.y;
        if (y<.154 || y>.213) continue;
        const radius=Math.hypot(p.getX(i)+node.position.x,p.getZ(i)+node.position.z+.005);
        assert.ok(cap ? radius<=.1435 : radius>=.158,`${style}: ${radius}`);
      }
    }
    visual.setHeadgear('off');
  }
  assert.equal(signatures.size,styles.length);
  visual.setHair('#162131','mane','off','underlayer');
  assert.equal(visual.hairTips.value.getHex(),0x162131);
  const nodes=visual.hairStyle.userData.cut.movingNodes();
  for (const node of nodes) assert.ok(visual.replayNodes().includes(node));
  for (let frame=0;frame<18;frame++) visual.animate(1/60,9.5,.46);
  const before=nodes.map(node=>node.quaternion.clone());
  visual.kick(vector(0,0,1),0,'bicycle','right',1.4,.9);
  for (let frame=0;frame<15;frame++) visual.animate(1/60,9.5,.46);
  assert.ok(nodes.some((node,i)=>node.quaternion.angleTo(before[i])>.04));
  visual.resetAnimation();
  assert.ok(nodes.every(node=>node.quaternion.angleTo(new THREE.Quaternion())<1e-5));
});

test('shorts stay anchored at the waist while the cuff follows a raised kicking leg',()=>{
  const visual=new PlayerVisual();
  const leg=visual.rightLeg, cloth=leg.userData.shorts;
  const link=visual.links.find(entry=>entry.joint===leg);
  const vertices=cloth.geometry.attributes.position;
  const top=vertices.count-1;
  const planted=new THREE.Vector3(), lifted=new THREE.Vector3();
  leg.quaternion.identity();link.bend.quaternion.identity();visual.group.updateMatrixWorld(true);
  cloth.applyBoneTransform(top,planted.fromBufferAttribute(vertices,top));
  const low=new THREE.Vector3().fromBufferAttribute(vertices,0);
  leg.rotation.x=-1.8;link.bend.quaternion.copy(leg.quaternion);visual.group.updateMatrixWorld(true);
  cloth.applyBoneTransform(top,lifted.fromBufferAttribute(vertices,top));
  assert.ok(lifted.distanceTo(planted)<.002);
  assert.ok(cloth.applyBoneTransform(0,low.clone()).distanceTo(low)>.25);
  const shirt=visual.jersey, shirtLink=visual.links.find(entry=>entry.joint===visual.body);
  const shirtVertices=shirt.geometry.attributes.position;
  shirtLink.bend.quaternion.identity();visual.group.updateMatrixWorld(true);
  shirt.applyBoneTransform(0,planted.fromBufferAttribute(shirtVertices,0));
  const chest=shirtVertices.count-35, before=new THREE.Vector3().fromBufferAttribute(shirtVertices,chest);
  shirt.applyBoneTransform(chest,before);
  shirtLink.bend.rotation.x=-1.2;visual.group.updateMatrixWorld(true);
  shirt.applyBoneTransform(0,lifted.fromBufferAttribute(shirtVertices,0));
  assert.ok(lifted.distanceTo(planted)<.002);
  assert.ok(shirt.applyBoneTransform(chest,new THREE.Vector3().fromBufferAttribute(shirtVertices,chest)).distanceTo(before)>.20);
});

test('the bodysuit, eye color and aura are independent, and sprint and skills trigger visible effects',()=>{
  const visual=new PlayerVisual();
  visual.setCompression('on','off');
  assert.ok(visual.baseCollar.visible && visual.leftArm.userData.sleeve.visible && visual.rightLeg.userData.tight.visible);
  visual.setCompression('off','left');
  assert.ok(visual.leftArm.userData.sleeve.visible && !visual.rightArm.userData.sleeve.visible && !visual.leftLeg.userData.tight.visible);
  visual.setEyes('#7952bc');visual.setAura('speed');
  for (let i=0;i<32;i++) visual.animate(1/60,9,0,0,1,0,{sprinting:true});
  assert.ok(visual.flow.effect.root.visible && visual.iris.emissiveIntensity>.45);
  assert.equal(visual.flow.style.color,0x70d64b);
  assert.equal(visual.eyeStreaks[0].material.uniforms.tint.value.getHex(),0x7952bc);
  visual.flow.reset();visual.kick(vector(0,0,1),0,'flick');
  visual.animate(.05,0,0);assert.ok(visual.flow.effect.root.visible);
  visual.setAura('off');visual.triggerAura();visual.animate(.08,9,0,0,1,0,{sprinting:true});
  assert.equal(visual.flow.effect,null);
  assert.ok(visual.eyeStreaks.every(eye=>!eye.visible));
});

test('Flow styles use unique geometry and their signature triggers activate even from rest',()=>{
  const visual=new PlayerVisual();
  const signatures=new Set();
  const triggers={puzzle:'cut',monster:'beat',speed:'dash',water:'cut',icebound:'trap',neon:'dash'};
  for (const [id,trigger] of Object.entries(triggers)) {
    visual.setAura(id);
    visual.flow.signal(trigger);
    visual.animate(.12,0,0);
    const {effect,pulseState,strength}=visual.flow;
    assert.equal(pulseState.event,trigger);
    assert.ok(effect.root.visible && strength>.61,id);
    const signature=[];
    effect.root.traverse(({geometry})=>{if(geometry) signature.push([geometry.type,geometry.attributes.position.count].join('/'));});
    signatures.add(signature.join(','));
    visual.resetAnimation();
    if (id==='monster') {
      visual.animate(.12,0,0,0,1,0,{charge:{key:'i',amount:.83,foot:'right'}});
      assert.ok(effect.root.visible && visual.flow.strength>.6);
    }
    visual.flow.preview();
    visual.animate(.12,0,0);
    assert.ok(effect.root.visible && visual.flow.previewTime>0,id);
  }
  assert.equal(signatures.size,6);
});

test('the shared rig alternates stride taps and blends a hop, sweep, and high volley',()=>{
  const visual=new PlayerVisual();
  let sawLeft=false,sawRight=false,maxTap=0,minAnkle=1;
  for(let i=0;i<280;i++){
    visual.animate(1/120,6.2,.65,0,1,0,{dribbling:true,ball:{x:0,y:.12,z:.55}});
    const feet=visual.motion.feet;
    sawLeft ||= feet[0].target.z>feet[1].target.z+.12;
    sawRight ||= feet[1].target.z>feet[0].target.z+.12;
    maxTap=Math.max(maxTap,visual.dribbleTouch);
    minAnkle=Math.min(minAnkle,visual.lowestFoot(visual.leftLeg),visual.lowestFoot(visual.rightLeg));
  }
  assert.ok(sawLeft && sawRight && maxTap>.6 && minAnkle>-.012);
  for(const [kind,foot,frames] of [['flick','left',35],['cut','right',15],['volley','right',28],['bicycle','right',38]]){
    visual.kick(vector(kind==='cut' ? -1:0,0,kind==='cut'?0:1),0,kind,foot,1.67);
    let maxCue=0;
    for(let i=0;i<frames;i++){
      const previous=visual.body.quaternion.clone();
      visual.animate(1/120,5.4,.33);
      assert.ok(visual.body.quaternion.angleTo(previous)<.19);
      const pose=visual.motion.actionOutput;
      const cue=kind==='flick'?pose.hop:kind==='cut'?Math.abs(pose.hip):pose.right[1];
      maxCue=Math.max(maxCue,cue);
    }
    assert.ok(maxCue>((kind==='volley'||kind==='bicycle')?.58:.07),kind);
    for(let i=0;i<115;i++)visual.animate(1/120,6,.2);
    assert.equal(visual.motion.action,null);
  }
});

test('push and rainbow apply their ball impulses at the animation contact, without bypassing ownership',()=>{
  const ball=new Ball(new THREE.Scene());
  const player=actor();
  player.visual=new PlayerVisual();
  player.ballControl=new ArcadeBallControl(player,ball);
  const hits=[];
  const game={player, audio:{hit(...args){hits.push(args)}}, toast(){}};
  ball.position.set(0,ball.radius,.77);
  ball.claim(player);
  assert.ok(player.ballControl.push(vector(0,0,1),game));
  assert.equal(player.stamina??player.movement.stamina,100-DRIVE_COST.push);
  player.ballControl.advance(.08,game);
  assert.equal(ball.owner,player);
  player.ballControl.advance(.015,game);
  assert.equal(ball.owner,null);
  assert.ok(ball.velocity.z>8);
  ball.claim(player);
  assert.ok(player.ballControl.skill(vector(0,0,1),null,game));
  player.ballControl.advance(.14,game);
  assert.equal(ball.owner,player);
  player.ballControl.advance(.04,game);
  assert.equal(ball.owner,null);
  assert.ok(ball.velocity.y>7);
  assert.deepEqual(hits.map(hit=>hit[0]),['pass','flick']);
  assert.equal(player.movement.stamina,100-DRIVE_COST.push-DRIVE_COST.flick);
});

test('intercepting an opponent uses a directional plant while a self-recovery can keep its stride',()=>{
  const ball=new Ball(new THREE.Scene());
  const player=actor(), opponent=actor(0,3,'red');
  player.visual=new PlayerVisual();
  player.ballControl=new ArcadeBallControl(player,ball);
  for (const side of [-1,1]) {
    ball.reset();
    player.visual.resetAnimation();
    ball.position.set(side*.43,.14,.54);
    ball.release(opponent,vector(0,0,-1),7,0,{kind:'pass'});
    assert.ok(player.ballControl.tryCollect());
    const clip=player.visual.motion.action;
    assert.equal(clip.kind,'intercept');
    assert.equal(clip.foot,side>0 ? 'left' : 'right');
    for (let i=0;i<10;i++) player.visual.animate(1/120,4,0);
    const pose=player.visual.motion.actionOutput;
    assert.ok(pose.hop<-.04);
    assert.ok(pose[clip.foot][0]*side>.12);
    assert.equal(ball.owner,player);
  }
  ball.reset();
  player.visual.resetAnimation();
  ball.position.set(.23,.14,.58);
  ball.release(player,vector(0,0,1),7,0,{kind:'push',lock:0});
  assert.ok(player.ballControl.tryCollect());
  assert.equal(player.visual.motion.action,null);
});

test('Ego Flow needs a real bypass and only pays a knock-on after the runner regains it',()=>{
  const flow=new EgoFlow(), ball=new Ball(new THREE.Scene());
  const runner=actor(0,0), defender=actor(0,2.4,'red');
  runner.velocity.z=5; runner.movement.stamina=48;
  ball.position.set(0,ball.radius,.49); ball.claim(runner);
  assert.equal(flow.update(.02,runner,ball,[defender]),0);
  ball.release(runner,vector(0,0,1),8.5,.1,{kind:'push'});
  runner.position.set(.9,0,3.1); ball.position.z=3.54;
  assert.equal(flow.update(.55,runner,ball,[defender]),0);
  ball.claim(runner);
  assert.equal(flow.update(.02,runner,ball,[defender]),23);
  assert.equal(runner.movement.stamina,71);
  assert.equal(flow.update(.02,runner,ball,[defender]),0);
  flow.reset(); runner.position.set(0,0,0); defender.position.z=2.4;
  flow.update(.02,runner,ball,[defender]); defender.position.z=-1;
  assert.equal(flow.update(.3,runner,ball,[defender]),0);
  ball.claim(defender); flow.update(.01,runner,ball,[defender]);
  assert.equal(flow.routes.size,0);
});

test('the smaller dribble ball rolls in a tight ground pocket at jogging speed',()=>{
  const ball = new Ball(new THREE.Scene());
  const runner = actor(); runner.visual=new PlayerVisual();
  runner.ballControl=new ArcadeBallControl(runner,ball);
  const game={player:runner,arena:{...arena,roundCorner(){},goalHalfWidth:3,goalHeight:2.6},activePlayers:()=>[runner],audio:{hit(){}}};
  ball.position.z=.48; ball.claim(runner);
  const dt=1/120;
  for(let i=0;i<120;i++) {
    runner.velocity.z=Math.min(5.9,i*.17); runner.position.z+=runner.velocity.z*dt;
    ball.update(dt,game);
  }
  assert.equal(ball.owner,runner);
  assert.equal(ball.radius,.12);
  assert.equal(ball.position.y,ball.radius);
  assert.ok(ball.distanceTo(runner)>.40 && ball.distanceTo(runner)<.67,ball.distanceTo(runner));
  assert.ok(ball.mesh.quaternion.angleTo(new THREE.Quaternion())>.1);
});

test('stride contacts alternate, move the ball across both feet and add a low rolling hop',()=>{
  const ball=new Ball(new THREE.Scene());
  const runner=actor();
  runner.visual=new PlayerVisual();
  runner.ballControl=new ArcadeBallControl(runner,ball);
  runner.kicks=new PlayerKicks(runner,ball);
  const hits=[],dt=1/120;
  const game={player:runner,arena:{...arena,roundCorner(){},goalHalfWidth:3,goalHeight:2.6},activePlayers:()=>[runner],audio:{hit:kind=>{
    if (kind==='tap') hits.push(runner.visual.motion.contactFoot);
  }},toast(){}};
  ball.position.z=.48;
  ball.claim(runner);
  let minimum=0,maximum=0,hop=0,lateralSpin=0;
  const run=direction=>{
    runner.movement.updateIntent(dt,direction,{},ball,game);
    runner.ballControl.advance(dt,game);
    ball.update(dt,game);
  };
  for (let i=0;i<270;i++) {
    run(vector(0,0,1));
    minimum=Math.min(minimum,ball.position.x);
    maximum=Math.max(maximum,ball.position.x);
    hop=Math.max(hop,ball.position.y-ball.radius);
    lateralSpin=Math.max(lateralSpin,Math.abs(ball.angularVelocity.z));
  }
  assert.ok(hits.length>=5 && hits.every((side,i)=>!i || side===-hits[i-1]),JSON.stringify(hits));
  assert.ok(minimum<-.10 && maximum>.10 && hop>.010 && hop<.054 && lateralSpin>5,JSON.stringify({minimum,maximum,hop,lateralSpin}));
  assert.equal(ball.owner,runner);
  run(vector(1,0,0));
  assert.equal(runner.visual.motion.action.kind,'carry-cut');
  const start=ball.position.x;
  for (let i=0;i<24;i++) run(vector(1,0,0));
  assert.ok(ball.position.x>start+.30 && ball.owner===runner);
});

test('low Drive denies a cut and a lofted pass plays once on the contact frame',()=>{
  const ball=new Ball(new THREE.Scene()), runner=actor();
  runner.visual=new PlayerVisual(); runner.ballControl=new ArcadeBallControl(runner,ball); runner.kicks=new PlayerKicks(runner,ball);
  const hits=[];
  const game={player:runner,camera:{aimElevation:0,aimDirection:vector(0,0,1),turnRate:0},audio:{hit:(...args)=>hits.push(args)},toast(){}};
  ball.position.set(0,ball.radius,.48);
  ball.claim(runner); runner.movement.stamina=17;
  assert.equal(runner.ballControl.skill(vector(0,0,1),vector(1,0,0),game),false);
  assert.equal(runner.movement.stamina,17);
  assert.equal(runner.kicks.strike('l',.5,game,'lob'),true);
  assert.equal(runner.movement.stamina,11);
  runner.kicks.advance(.08,game);assert.equal(hits.length,0);
  runner.kicks.advance(.025,game);runner.kicks.advance(.2,game);
  assert.deepEqual(hits.map(hit=>hit[0]),['lob']);
  assert.equal(ball.owner,null);
});

test('audio is silent outside play, and a charged curling shot adds sub and whip layers',()=>{
  const audio = new GameplayAudio();
  audio.context={state:'running',currentTime:2};
  audio.bus={gain:{setTargetAtTime(){}}};
  const layers=[];
  audio.tone=(...args)=>layers.push(['tone',...args]);
  audio.hiss=(...args)=>layers.push(['hiss',...args]);
  audio.hit('shot',25,1,25);assert.equal(layers.length,0);
  audio.setLive(true);audio.hit('pass',13);assert.equal(layers.length,2);
  layers.length=0;audio.hit('shot',26,1,24);
  assert.ok(layers.filter(layer=>layer[0]==='tone').length>=3);
  assert.ok(layers.filter(layer=>layer[0]==='hiss').length>=2);
  audio.setVolume(0);layers.length=0;audio.hit('volley',25);assert.equal(layers.length,0);
});

test('an interrupted audio context plays one recent impact on recovery and never relays it twice',async()=>{
  const audio=new GameplayAudio();
  let time=0;
  world.window.performance={now:()=>time};
  world.window.AudioContext=class {};
  const context=audio.context={state:'interrupted',currentTime:2,async resume(){ this.state='running'; }};
  const played=[], relayed=[];
  audio.bus={gain:{setTargetAtTime(){}}};
  audio.playContact=(...contact)=>played.push(contact[0]);
  audio.onContact=(...contact)=>relayed.push(contact[0]);
  try {
    audio.setLive(true);
    audio.hit('shot',22);
    time=45;
    audio.hit('turf',2);
    await audio.unlock();
    assert.deepEqual(played,['shot']);
    assert.deepEqual(relayed,['shot','turf']);

    context.state='suspended';
    audio.hit('slide',13);
    time=300;
    await audio.unlock();
    assert.deepEqual(played,['shot']);

    context.state='suspended';
    audio.hit('board',16);
    audio.setLive(false);
    await audio.unlock();
    assert.deepEqual(played,['shot']);
    audio.setVolume(Number.NaN);
    assert.equal(audio.level,.72);
  } finally {
    delete world.window.performance;
    delete world.window.AudioContext;
  }
});

test('a touch or turf bounce does not swallow the sound of a subsequent wall impact',()=>{
  const audio=new GameplayAudio();
  audio.context={state:'running',currentTime:2};
  audio.bus={gain:{setTargetAtTime(){}}};
  const layers=[];
  audio.tone=()=>layers.push('tone');
  audio.hiss=()=>layers.push('hiss');
  audio.setLive(true);
  audio.hit('tap',5);
  audio.hit('turf',2);
  audio.hit('board',13);
  assert.equal(layers.length,7);
  audio.hit('board',13);
  audio.hit('turf',2);
  assert.equal(layers.length,7);
});

test('crates and menus have no audio hooks',()=>{
  const audio=new GameplayAudio();
  assert.equal(audio.ui,undefined);
  assert.equal(audio.bindInterface,undefined);
  assert.equal(audio.uiBus,undefined);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'rewards.js'),'utf8'),/uiAudio|\.ui\(/);
});

test('confirmed passes, assists, on-target shots, saves and MVP drive one itemized payout',()=>{
  const passer=actor(), scorer=actor(), keeper=actor(0,22,'red',true);
  const stats=new MatchStats([passer,scorer,keeper]);
  stats.release(passer,'pass'); stats.claim(scorer); stats.release(scorer,'shot');
  assert.equal(stats.goal('blue'),scorer);
  assert.equal(stats.rows.get(passer).passes,1);
  assert.equal(stats.rows.get(passer).assists,1);
  assert.equal(stats.rows.get(scorer).onTarget,1);
  stats.release(scorer,'shot'); stats.save(keeper); stats.save(keeper); stats.claim(keeper);
  assert.equal(stats.rows.get(scorer).onTarget,2);
  assert.equal(stats.rows.get(keeper).saves,1);
  assert.equal(stats.best('blue'),scorer);
  const profile=new PlayerRankProfile();
  const payout=profile.finish(1,0,'ai',true,stats.rows.get(scorer),true);
  assert.equal(payout.coins,78);
  assert.equal(profile.coins,78);
  assert.equal(payout.rp,34);
  assert.deepEqual(Array.from(payout.breakdown,entry=>entry[1]),[25,30,8,15]);
});

test('only a clean slide on a live carrier applies the one-second stun and post-stun grace',()=>{
  const ball=new Ball(new THREE.Scene()), carrier=actor(0,.6,'red'), tackler=actor();
  carrier.visual=new PlayerVisual();
  const game={player:tackler,audio:{hit(){}},toast(){}};
  ball.position.set(0,ball.radius,.7);
  assert.equal(ball.tryTackle(tackler,1.55,game,vector(0,0,1),'slide'),false);
  ball.claim(carrier);
  carrier.movement.shielding=true;
  assert.equal(ball.tryTackle(tackler,1.55,game,vector(0,0,1),'slide'),false);
  assert.equal(ball.owner,carrier);
  assert.equal(carrier.movement.isStunned,false);
  carrier.movement.shielding=false;
  assert.equal(ball.tryTackle(tackler,1.55,game,vector(0,0,-1),'slide'),false);
  assert.equal(ball.tryTackle(tackler,1.55,game,vector(0,0,1),'press'),true);
  assert.equal(carrier.movement.isStunned,false);
  ball.claim(carrier); ball.tackleDelay=0;
  assert.equal(ball.tryTackle(tackler,1.55,game,vector(0,0,1),'slide'),true);
  assert.equal(carrier.movement.stunTime,1);
  assert.equal(ball.owner,tackler);
  assert.equal(ball.claim(carrier),false);
  carrier.movement.tickStatus(.8);
  assert.ok(Math.abs(carrier.visual.group.rotation.z)>1.2);
  assert.equal(carrier.movement.isStunned,true);
  carrier.movement.tickStatus(.201);
  assert.equal(carrier.movement.isStunned,false);
  assert.ok(carrier.movement.stunGrace>.29);
  assert.equal(carrier.movement.knockDown(vector(0,0,1)),false);
  carrier.visual.animate(.28,0,0);
  assert.ok(Math.abs(carrier.visual.group.rotation.z)<.01);
  carrier.movement.tickStatus(.31);
  assert.equal(carrier.movement.knockDown(vector(0,0,1)),true);
});

test('shield saves unused time across presses and recharges only after its full three seconds are spent',()=>{
  const ball = new Ball(new THREE.Scene()), carrier = actor(), tackler = actor(0,-.2,'red');
  ball.claim(carrier);
  ball.position.set(0,ball.radius,.24);
  const move = carrier.movement;
  const game = {player:carrier,arena,audio:{hit(){}},toast(){}};
  const tick = (frames,shield = true) => {
    for (let i=0;i<frames;i++) move.updateIntent(1/60,vector(),{shield},ball,game);
  };
  tick(60);
  assert.equal(move.shielding,true);
  assert.ok(Math.abs(move.stamina-80)<1e-6);
  assert.equal(ball.tryTackle(tackler,1.55,game,vector(0,0,1),'slide'),false);
  tick(240,false);
  assert.equal(move.shielding,false);
  assert.ok(Math.abs(move.shieldTime-2)<1e-6);
  assert.equal(move.shieldRecharge,0);
  tick(119);
  assert.equal(move.shielding,true);
  tick(1);
  assert.equal(move.shieldTime,0);
  assert.equal(move.shieldRecharge,3);
  assert.ok(Math.abs(move.stamina-60)<1e-6);
  tick(179);
  assert.equal(move.shieldTime,0);
  tick(1);
  assert.equal(move.shieldTime,3);
  assert.equal(move.shielding,false);
  tick(1,false);
  move.stamina = 5;
  tick(16);
  assert.equal(move.stamina,0);
  assert.equal(move.shielding,false);
  assert.ok(Math.abs(move.shieldTime-2.75)<1e-6);
  assert.equal(move.shieldRecharge,0);
  assert.equal(ball.tryTackle(tackler,1.55,game,vector(0,0,1),'slide'),true);
});

test('the rolling replay restores actual athlete and standing keeper poses and terminal ball state',()=>{
  const scene = new THREE.Scene(), ball = new Ball(scene);
  const athlete = { group:new THREE.Group(), visual:new PlayerVisual() };
  const keeper = new GoalkeeperEntity(scene,'red');
  const stats = {clock:0};
  const game = {ball,stats,activePlayers:()=>[athlete],keeperSystem:{active:[keeper]}};
  const replay = new GoalReplay();
  const idleLeg = athlete.visual.leftLeg.quaternion.clone();
  for (let i=0;i<=300;i++) {
    stats.clock = i/30;
    athlete.group.position.x = 2+i*.02;
    athlete.group.rotation.y = 2.8;
    ball.position.z = i*.07;
    ball.mesh.rotation.y = i*.02;
    ball.spinY = 17;
    replay.record(game);
  }
  stats.clock = 10.013;
  athlete.visual.leftLeg.rotation.set(.79,-.37,.22);
  const strikeLeg = athlete.visual.leftLeg.quaternion.clone();
  keeper.visual.play('high-parry',1);
  keeper.visual.animate(.17,0);
  const shoulder = keeper.visual.arms[0].shoulder.quaternion.clone();
  ball.position.set(2.12,1.32,23.14);
  replay.seal(game);
  assert.ok(replay.frames.length <= 212);
  assert.ok(replay.end-replay.start > 6.95);
  assert.ok(replay.end-replay.start <= 7);
  athlete.visual.leftLeg.rotation.set(0,0,0);
  keeper.visual.reset(false);
  ball.position.set(0,0,0);
  replay.sample(replay.start,ball);
  assert.ok(Math.abs(1-Math.abs(athlete.visual.leftLeg.quaternion.dot(idleLeg)))<1e-6);
  const trail = replay.sample(replay.end,ball);
  assert.ok(Math.abs(1-Math.abs(athlete.visual.leftLeg.quaternion.dot(strikeLeg)))<1e-6);
  assert.ok(Math.abs(athlete.facing-2.8)<1e-5);
  assert.ok(Math.abs(1-Math.abs(keeper.visual.arms[0].shoulder.quaternion.dot(shoulder)))<1e-6);
  assert.ok(Math.abs(keeper.visual.root.rotation.z)<1e-6);
  assert.ok(ball.position.distanceTo(vector(2.12,1.32,23.14))<1e-5);
  assert.equal(trail.spinY,17);
});

test('a live charged shot pulls farther back than a compact inside-foot pass while stride advances',()=>{
  const shot=new PlayerVisual(), pass=new PlayerVisual();
  for (let i=0;i<70;i++) {
    shot.animate(1/120,6.25,.15,0,1,0,{charge:{key:'i',foot:'right',amount:i/70}});
    pass.animate(1/120,6.25,.15,0,1,0,{charge:{key:'l',foot:'right',amount:i/70}});
  }
  assert.ok(shot.stride>3);
  assert.ok(shot.motion.actionOutput.right[2]<pass.motion.actionOutput.right[2]-.14);
  assert.ok(shot.motion.feet[1].shoeQ.angleTo(pass.motion.feet[1].shoeQ)>.15);
  shot.kick(vector(0,0,1),0,'shot','right',.12,1);
  for (let i=0;i<20;i++) shot.animate(1/120,6.25,0);
  assert.ok(shot.motion.actionOutput.right[2]>.30);
});

test('ricochet forecast matches live impacts and visual distance scaling preserves the collision radius',()=>{
  const scene=new THREE.Scene(), ball=new Ball(scene);
  const style=vm.runInContext('ARENA_STYLE.neon',world);
  const venue={...arena,roundCorner(){},goalHalfWidth:3,goalHeight:2.5,style};
  const view=new BallPresentation(scene,ball); view.reset(true);
  ball.position.set(12,.95,0); ball.velocity.set(16,2,1);
  const first=forecastBall(ball,venue).marks[0];
  assert.equal(first.kind,'wall');
  const game={arena:venue,ballView:view,player:{isBallInVolleyRange:false},liveActors:[],
    cameraThree:{position:vector(-29,4,7)},activePlayers:()=>[],audio:{hit(){}},scoreGoal(){}};
  for (let i=0;i<16;i++) ball.update(1/120,game);
  assert.ok(view.wall[0].disc.visible);
  assert.ok(view.wall[0].origin.z-first.point.z<1e-6);
  for (let i=0;i<20;i++) view.step(1/60,game,true);
  assert.ok(view.scale>1.9);
  assert.equal(ball.radius,.12);
  assert.equal(ball.mesh.scale.x,1);
  assert.ok(view.path.visible);
});

test('system keepers stay outside player stats and distribute a caught shot without diving',()=>{
  const scene=new THREE.Scene(),gk=new SystemKeepers(scene),ball=new Ball(scene);
  const field=[actor(0,8,'blue'),actor(-3,11,'red')];
  const venue={...arena,goalHalfWidth:3,goalHeight:2.5,roundCorner(){return null}};
  gk.configure(false);gk.reset(venue,difficultyAtRating(1700));
  assert.equal(gk.active.length,2);
  const red=gk.active.find(keeper=>keeper.team==='red');
  const stats=new MatchStats(field), saves=[];
  const game={arena:venue,ball,keeperSystem:gk,activePlayers:()=>field,audio:{hit(){}},toast(){},
    keeperSave(p,kind){ if (stats.save(p)) saves.push(kind); },scoreGoal(){assert.fail('Center shot should be caught');}};
  ball.stats=stats;ball.position.set(0,.75,12);
  ball.release(field[0],vector(0,0,1),13,3,{kind:'shot'});
  let held=false;
  for(let i=0;i<190;i++) {
    gk.step(1/120,game);ball.update(1/120,game);
    held ||= ball.owner===red;
    assert.equal(red.visual.root.rotation.z,0);
  }
  assert.ok(held);
  assert.equal(ball.owner,null);
  assert.equal(ball.releasedBy,red);
  assert.ok(['keeper-roll','keeper-throw'].includes(ball.releaseKind));
  assert.ok(ball.velocity.z<0);
  assert.deepEqual(saves,['Catch']);
  assert.equal(stats.keeperSaves.red,1);
  assert.equal(stats.rows.size,2);
  assert.ok(!stats.rows.has(red));
  assert.equal(stats.rows.get(field[0]).onTarget,1);
  assert.equal(stats.best(),field[0]);
  gk.configure(true); assert.deepEqual(Array.from(gk.active,p=>p.team),['red']);
  gk.hide(); assert.ok(gk.entities.every(p=>!p.group.visible));
});

test('the keeper reads a curved high shot and parries it from a standing pose',()=>{
  const scene=new THREE.Scene(),system=new SystemKeepers(scene),ball=new Ball(scene);
  const shooter=actor(5,8,'blue');
  const venue={...arena,goalHalfWidth:3,goalHeight:2.5,roundCorner(){return null}};
  const stats=new MatchStats([shooter]),saved=[];
  const game={arena:venue,ball,keeperSystem:system,activePlayers:()=>[shooter],audio:{hit(){}},
    keeperSave(p,kind){ stats.save(p); saved.push(kind); },scoreGoal(){assert.fail('The curved shot reached the net');}};
  system.configure(true);system.reset(venue,difficultyAtRating(1700));
  const keeper=system.active[0]; keeper.brain.random=()=>.5;
  ball.stats=stats;ball.position.set(1.95,1.4,14);
  ball.release(shooter,vector(0,0,1),19,5.2,{kind:'shot',spin:12});
  const path=forecastBall(ball,venue,1.72,21.97);
  assert.ok(path.crossing.point.x>2.16 && path.goal==='blue');
  for(let i=0;i<125;i++) {
    system.step(1/120,game);ball.update(1/120,game);
    assert.deepEqual(keeper.visual.root.rotation.toArray().slice(0,3),[0,0,0]);
  }
  assert.deepEqual(saved,['High parry']);
  assert.equal(stats.keeperSaves.red,1);
  assert.equal(ball.releasedBy,keeper);
});

test('display names validate local saves and untrusted peer names identically',()=>{
  const fs=require('node:fs');
  const clean=require('node:vm').runInNewContext(fs.readFileSync('src/display-name.js','utf8')+'\nDisplayName.clean');
  assert.equal(clean('  Fast    Feet  '),'Fast Feet');
  assert.equal(clean('Kai'),'Kai');
  assert.equal(clean('a'.repeat(16)),'a'.repeat(16));
  for(const bad of [null,{},'ab','a'.repeat(17),'   ','a\u202ebc']) assert.equal(clean(bad),'');
});
