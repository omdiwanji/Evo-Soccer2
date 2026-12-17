const EVO_COSMETIC_TYPES = { goal:'Goal Explosions', trail:'Ball Trails', celebration:'Celebrations', ball:'Ball Skins', aura:'Flow Auras' };
const EVO_AURA_ITEMS = Object.fromEntries(Object.entries(EVO_AURAS).filter(([id])=>id!=='off')
  .map(([aura,style])=>[aura,{id:`${aura}-aura`,type:'aura',aura,...style}]));
const CRATE_PRICE=95;
const MAP_ITEMS = {
  neon:['Neon Overdrive','grid','Neon Light-Cycle Trail','laser','Egoist Point',4,'Neon Cyber Core','cyber','neon'],
  ocean:['Tsunami Wave','wave','Flowing Water Stream','water','Tidal Knee Slide',5,'Tidal Orb','tidal','water'],
  pro:['EVO Grid Surge','evo-grid','EVO Lightning','lightning','Acrobatic Backflip',7,'EVO Ball','egoist','puzzle'],
  favela:['Solar Eruption','solar','Inferno Ember Trail','ember','Heat Check',8,'Magma Core','magma','monster'],
  ice:['Frost Shatter','shatter','Frost Mist','mist','Cold',6,'Snowball','snow','icebound'],
  moss:['Jungle Overgrowth','pollen','Pollen Drift','pollen','Sui',9,'Canopy Seed Ball','fern','speed']
};
const CRATE_NAMES = {
  neon:'Neon Crate', ocean:'Ocean Crate', pro:'EVO Crate', favela:'Inferno Crate',
  ice:'Frost Crate', moss:'Jungle Crate'
};
const EVO_CONTAINERS = Object.entries(ARENA_STYLE).map(([id,style],i)=>{
  const [body,trim,light] = style.crate;
  const [goal,burst,trail,stream,celebration,pose,ball,skin,aura] = MAP_ITEMS[id];
  const entries = [
    {type:'ball',name:ball,color:skin==='egoist' ? EGOIST_BALL_BLUE : skin==='snow' ? 0xf0f9ff : trim,skin},
    {type:'trail',name:trail,color:id==='pro' ? 0x72caff : trim,style:stream},
    {type:'celebration',name:celebration,color:light,pose},
    {type:'goal',name:goal,color:id==='pro' ? 0x00a8ff : trim,accent:light,style:burst,rare:true}
  ].map(item=>({ ...item, id:stream==='lightning' && item.type==='trail' ? 'neon-lightning-trail' : `${id}-${item.type}`, theme:id }));
  entries.splice(1,0,EVO_AURA_ITEMS[aura]);
  return {id,arena:id,cost:CRATE_PRICE,body,trim,light,motif:style.motif,rails:i%3+1,entries};
});
const EVO_COSMETICS=EVO_CONTAINERS.flatMap(tier=>tier.entries);
const EVO_COSMETIC_BY_ID=new Map(EVO_COSMETICS.map(item=>[item.id,item]));
const CRATE_HOUR = 3600000;
const CRATE_DUPLICATE = 15;
const CRATE_OPEN_DURATION = 1.85;
const CRATE_REEL_LENGTH = 40;
const CRATE_REEL_WINNER = 34;
const CRATE_REEL_DURATION = 4;
const CRATE_REEL_HOLD = .8;

function crateOpeningFrame(elapsed) {
  const reelTime=Math.max(0,elapsed-CRATE_OPEN_DURATION);
  const landed=elapsed>=CRATE_OPEN_DURATION+CRATE_REEL_DURATION;
  const progress=landed ? 1 : reelTime/CRATE_REEL_DURATION;
  const reveal=elapsed>=CRATE_OPEN_DURATION+CRATE_REEL_DURATION+CRATE_REEL_HOLD;
  return {
    phase:elapsed<CRATE_OPEN_DURATION ? 'opening' : reveal ? 'reveal' : 'spin',
    openingTime:Math.min(elapsed,CRATE_OPEN_DURATION),
    reelPosition:1-(1-progress)**3*.75-(1-progress)**5*.25,
    landed
  };
}

function cosmeticById(id) { return EVO_COSMETIC_BY_ID.get(id); }

function activeCrate(hour) {
  return EVO_CONTAINERS[((hour%EVO_CONTAINERS.length)+EVO_CONTAINERS.length)%EVO_CONTAINERS.length];
}

function hourlyCratePool(tier,hour) {
  const boost = ((Math.floor(hour/EVO_CONTAINERS.length)%3)+3)%3;
  const weights = [30-boost*2,22,23,17,8+boost*2];
  return tier.entries.map((item,index)=>({item,odds:weights[index]}));
}

function crateReel(tier,hour,winner,random = Math.random) {
  const pool = hourlyCratePool(tier,hour);
  return Array.from({length:CRATE_REEL_LENGTH},(_,index)=>{
    if (index===CRATE_REEL_WINNER) return winner;
    let roll = Math.min(99.9999,Math.max(0,random()*100));
    return pool.find(entry=>(roll-=entry.odds)<0).item;
  });
}

function cosmeticRarity(item) {
  return item.rare ? 'special' : ['trail','celebration','aura'].includes(item.type) ? 'rare' : 'common';
}

function crateName(tier) { return CRATE_NAMES[tier.id]; }

class CosmeticCollection {
  constructor(profile, changed = () => {}) {
    this.profile=profile;
    this.changed=changed;
    const inventory=profile.inventory.filter(id=>EVO_COSMETIC_BY_ID.has(id));
    let cleaned=inventory.length!==profile.inventory.length;
    profile.inventory=inventory;
    for (const [type,id] of Object.entries(profile.equipment)) {
      if (!inventory.includes(id) || cosmeticById(id)?.type!==type) {
        delete profile.equipment[type];
        cleaned=true;
      }
    }
    const pending=profile.pendingCrate;
    if (pending && !cosmeticById(pending.id)) {
      if (!pending.delivered) {
        if (pending.useToken===true) profile.crates++;
        else profile.coins+=CRATE_PRICE;
      }
      profile.pendingCrate=null;
      cleaned=true;
    }
    if (cleaned) profile.save();
  }
  equipped(type) {
    const item = cosmeticById(this.profile.equipment[type]);
    return item?.type === type && this.owns(item) ? item : undefined;
  }
  owns(item) { return EVO_COSMETIC_BY_ID.has(item.id) && this.profile.inventory.includes(item.id); }
  canOpen(tier,useToken) {
    return EVO_CONTAINERS.includes(tier) && !this.profile.pendingCrate &&
      (useToken ? this.profile.crates>=1 : this.profile.coins>=tier.cost);
  }
  items(type) {
    return EVO_COSMETICS.filter(item=>item.type===type);
  }
  commit() { this.profile.save(); this.changed(); }
  equip(item) {
    if (!this.owns(item)) return false;
    if (this.equipped(item.type)===item) delete this.profile.equipment[item.type];
    else this.profile.equipment[item.type] = item.id;
    this.commit();
    return true;
  }
  open(tier, hour, useToken, random = Math.random) {
    const profile = this.profile;
    if (!Number.isInteger(hour) || !this.canOpen(tier,useToken)) return null;
    let roll = Math.max(0, Math.min(99.9999, random() * 100));
    const { item } = hourlyCratePool(tier,hour).find(entry => (roll -= entry.odds) < 0);
    const duplicate = this.owns(item);
    if (useToken) profile.crates--;
    else profile.coins -= tier.cost;
    // Save the paid roll before animation so a reload keeps this exact outcome.
    profile.pendingCrate = { id:item.id, duplicate, tier:tier.id, hour, useToken, delivered:false };
    this.commit();
    return profile.pendingCrate;
  }
  deliver({close=false} = {}) {
    const {pendingCrate:reward}=this.profile;
    if (!reward || (reward.delivered!==false && !close)) return reward;
    if (reward.delivered===false) {
      if (reward.duplicate) this.profile.coins+=CRATE_DUPLICATE;
      else if (!this.profile.inventory.includes(reward.id)) this.profile.inventory.push(reward.id);
      reward.delivered=true;
    }
    if (close) this.profile.pendingCrate=null;
    this.commit();
    return reward;
  }
  claim() {
    this.profile.pendingCrate = null;
    this.commit();
  }
}

function cosmeticThumb(item) {
  const tile = document.createElement('span');
  tile.className = `cosmetic-thumb thumb-${item.type}`;
  tile.style.setProperty('--item-color',`#${item.color.toString(16).padStart(6,'0')}`);
  const styles={wave:'wave',grid:'grid',solar:'sun',shatter:'frost',pollen:'leaf',water:'wave',laser:'grid',
    lightning:'bolt',ember:'sun',mist:'frost',track:'steel',shock:'steel','evo-grid':'steel'};
  const auraIcons={puzzle:'grid',monster:'flame',speed:'leaf',water:'wave',icebound:'frost',neon:'bolt'};
  tile.append(evoIcon(auraIcons[item.aura] ?? styles[item.style] ?? (item.skin==='snow' || item.pose===6 ? 'frost' : item.type)));
  if (item.theme) { const mark = document.createElement('i'); mark.className='thumb-mark'; mark.append(evoIcon(ARENA_STYLE[item.theme].motif)); tile.append(mark); }
  return tile;
}

function evoButton(label, action, className = 'evo-button') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click',action);
  return button;
}

class RewardsShop {
  constructor(root, locker, collection, preview, lockerDisplay, roomDisplay) {
    this.root = root;
    this.locker = locker;
    this.collection = collection;
    this.profile = collection.profile;
    this.preview = preview;
    this.lockerDisplay = lockerDisplay;
    this.roomDisplay=roomDisplay;
    this.cratePreview=roomDisplay?.preview ?? preview;
    this.hour = null;
    this.clockSecond = -1;
    this.browsing = false;
    this.lockerType = null;
    this.stage = root.querySelector('#crate-stage');
    this.carousel = root.querySelector('#crate-carousel');
    this.manifest = root.querySelector('.shop-manifest');
    this.projectedCrate = new window.THREE.Vector3();
    this.arrows = [-1,1].map(direction=>{
      const arrow=root.querySelector(direction<0 ? '#crate-prev' : '#crate-next');
      arrow.addEventListener('click',()=>this.cycle(direction));
      return arrow;
    });
    this.carousel.addEventListener('keydown',event=>{
      if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
      event.preventDefault();
      this.cycle(event.key==='ArrowLeft' ? -1 : 1);
    });
    this.previewCaption = root.querySelector('#shop-preview-caption');
    this.backPreview = root.querySelector('#shop-preview-back');
    this.backPreview.addEventListener('click',() => this.showCrate());
    this.lockerStage=document.getElementById('locker-effect-stage');
    this.lockerPreviewMeta=document.getElementById('locker-preview-meta');
    this.lockerPreviewName=document.getElementById('locker-preview-name');
    this.lockerPreviewAction=locker.querySelector('#locker-preview-action');
    this.lockerEquip=locker.querySelector('#locker-equip-item');
    document.getElementById('locker-preview-stop').addEventListener('click',()=>this.stopLockerPreview());
    this.lockerPreviewAction.addEventListener('click',()=>this.showLockerPreview());
    this.lockerEquip.addEventListener('click',()=>{
      if (this.lockerSelection && this.collection.equip(this.lockerSelection)) this.paintLocker();
    });
    this.reveal = root.querySelector('#crate-reveal');
    this.openingStage=root.querySelector('#crate-opening-stage');
    this.openingPreview=root.querySelector('#crate-opening-preview');
    this.openingName=root.querySelector('#crate-opening-name');
    this.trigger=root.querySelector('#crate-trigger');
    this.cancel=root.querySelector('#crate-cancel');
    this.continue=root.querySelector('#crate-continue');
    this.roulette = root.querySelector('#crate-roulette');
    this.reel = root.querySelector('#crate-reel');
    this.equipReward = root.querySelector('#crate-claim');
    this.fallback = this.openingPreview.querySelector('.opening-box-fallback');
    this.trigger.addEventListener('click',()=>this.confirmOpen());
    this.openingPreview.addEventListener('click',event=>{
      if (!this.queuedOpening) return;
      if (this.cratePreview.hitCrate(event.clientX,event.clientY)) this.confirmOpen();
      else this.trigger.click();
    });
    this.openingStage.addEventListener('keydown',event=>{
      if (event.repeat && (event.key==='Enter' || event.key===' ')) event.preventDefault();
    });
    this.cancel.addEventListener('click',()=>this.returnToShop());
    this.openingStage.addEventListener('cancel',event=>{
      event.preventDefault();
      if ((this.queuedOpening && !this.profile.pendingCrate) || !this.reveal.hidden) this.returnToShop();
    });
    this.equipReward.addEventListener('click',() => {
      const reward=this.profile.pendingCrate;
      const item = reward?.delivered && cosmeticById(reward.id);
      if (!item || this.collection.equipped(item.type)===item || !this.collection.equip(item)) return;
      this.updateEquipReward(item);
      this.continue.focus();
    });
    this.continue.addEventListener('click',()=>this.returnToShop());
    root.querySelector('#open-crate').addEventListener('click',() => this.begin(false));
    root.querySelector('#use-crate-token').addEventListener('click',() => this.begin(true));
    if (roomDisplay) {
      this.stage.dataset.roomCrate='true';
      const initial=activeCrate(Math.floor(Date.now()/CRATE_HOUR));
      this.cratePreview.mountRoomCrate(roomDisplay,initial,0);
      roomDisplay.setManifest(initial);
    }
    this.paintLocker();
  }
  activate(tab) {
    this.opening = null;
    this.spin = null;
    this.queuedOpening=null;
    if (this.openingStage.open) this.closeStage();
    this.roulette.hidden = this.reveal.hidden = true;
    this.preview.hide();
    this.active = tab;
    this.stopLockerPreview();
    if (tab === 'rewards') {
      const pending=this.profile.pendingCrate;
      const tier=pending && EVO_CONTAINERS.find(entry=>entry.id===pending.tier);
      if (pending && !tier?.entries.some(item=>item.id===pending.id)) {
        const item=cosmeticById(pending.id);
        this.collection.deliver({close:true});
        if (pending.duplicate) this.roomDisplay?.notice(`Crate reward credited · ${CRATE_DUPLICATE} coins`);
        else if (item) this.roomDisplay?.notice(`${item.name} is in your Locker`);
      } else if (tier) this.tier=tier;
      this.updateClock(true);
    } else if (tab === 'customization') this.paintLocker();
  }
  step(dt) {
    if (this.active === 'rewards') this.updateClock();
    const opening=this.opening;
    if (opening) {
      opening.elapsed+=dt;
      const frame=crateOpeningFrame(opening.elapsed);
      this.cratePreview.setCrateOpeningTime(frame.openingTime);
      if (frame.phase!=='opening') {
        if (!this.spin) this.startReel(opening);
        this.stepReel(frame);
      }
      if (frame.phase==='reveal') this.finishReveal();
    }
    this.preview.step(dt);
    if (this.cratePreview!==this.preview) this.cratePreview.step(dt);
    if (this.openingStage.open) this.syncOpeningSurface();
  }
  updateClock(force = false, now = Date.now()) {
    const second = Math.floor(now/1000);
    if (!force && second === this.clockSecond) return;
    this.clockSecond = second;
    const hour = Math.floor(now/CRATE_HOUR);
    const remaining = Math.max(0,Math.ceil(((hour+1)*CRATE_HOUR-now)/1000));
    const clock = [Math.floor(remaining/60),remaining%60].map(value=>String(value).padStart(2,'0'));
    const timer = this.root.querySelector('#crate-timer');
    updateClockText(timer,clock.join(':'));
    timer.dateTime = `PT${remaining}S`;
    if (this.hour !== hour || force) {
      const previous=this.tier;
      this.hour = hour;
      this.featured=activeCrate(hour);
      if (!this.tier || (!this.browsing && !this.profile.pendingCrate && !this.queuedOpening)) this.tier=this.featured;
      if (force || this.tier!==previous) this.showCrate();
      else this.paintShop();
    }
  }

  alignCarousel() {
    if (this.active!=='rewards' || !this.roomDisplay || this.openingStage.open) return;
    const {camera,anchor}=this.roomDisplay;
    const {x,y,z}=camera.position;
    const key=`${x.toFixed(3)}|${y.toFixed(3)}|${z.toFixed(3)}|${anchor.position.z.toFixed(3)}|${innerWidth}|${innerHeight}`;
    if (key===this.carouselPosition) return;
    // Keep the selector in layout until the crate has entered the camera view.
    const point=this.projectedCrate;
    anchor.updateWorldMatrix(true,false);
    point.set(0,.65,0).applyMatrix4(anchor.matrixWorld).project(camera);
    if (Math.abs(point.x)>1 || Math.abs(point.y)>1 || Math.abs(point.z)>1) return;
    this.carouselPosition=key;
    const centerX=(point.x+1)*innerWidth*.5, centerY=(1-point.y)*innerHeight*.5;
    let left=Infinity,right=-Infinity;
    for (const a of [-1.24,1.24]) for (const b of [-.83,.83]) {
      point.set(a,.65,b).applyMatrix4(anchor.matrixWorld).project(camera);
      const screen=(point.x+1)*innerWidth*.5;
      left=Math.min(left,screen); right=Math.max(right,screen);
    }
    const workspace=this.carousel.parentElement.getBoundingClientRect();
    const manifest=this.manifest.getBoundingClientRect();
    const mobile=innerWidth<=700;
    const leftEdge=mobile ? workspace.left : manifest.right+8;
    const width=Math.max(0,Math.min(workspace.right-leftEdge,right-left+112));
    if (width<100) return;
    const clamp=window.THREE.MathUtils.clamp;
    const carouselX=clamp(centerX,leftEdge+width/2,workspace.right-width/2);
    const bottom=mobile ? manifest.top-this.stage.offsetHeight/2 : workspace.bottom-26;
    const carouselY=clamp(centerY,workspace.top+26,Math.max(workspace.top+26,bottom));
    this.carousel.style.setProperty('--crate-controls-width',`${width}px`);
    this.carousel.style.setProperty('--crate-controls-x',`${carouselX-workspace.left}px`);
    this.carousel.style.setProperty('--crate-controls-y',`${carouselY-workspace.top}px`);
    this.carousel.dataset.aligned='true';
  }
  cycle(direction) {
    if (this.profile.pendingCrate || this.queuedOpening) return;
    const count=EVO_CONTAINERS.length;
    const index=EVO_CONTAINERS.indexOf(this.tier);
    this.browsing=true;
    this.tier=EVO_CONTAINERS[(index+direction+count)%count];
    this.showCrate(direction);
  }
  showCrate(direction = 0) {
    this.backPreview.hidden = true;
    this.previewCaption.textContent = '';
    if (this.roomDisplay) {
      this.preview.hide();
      this.cratePreview.mountRoomCrate(this.roomDisplay,this.tier,direction);
    } else this.cratePreview.crate(this.stage,this.tier,direction);
    this.stage.querySelector('.crate-fallback').replaceChildren(evoIcon(this.tier.motif));
    this.paintShop();
    if (this.profile.pendingCrate) this.armStage(true);
    else this.reveal.hidden = true;
  }
  previewItem(item) {
    if (this.profile.pendingCrate || this.queuedOpening) return;
    this.preview.item(this.stage,item);
    this.previewCaption.textContent=item.name;
    this.backPreview.hidden=false;
    this.stage.scrollIntoView?.({block:'nearest'});
  }
  begin(useToken) {
    if (this.queuedOpening || !this.collection.canOpen(this.tier,useToken)) return;
    if (!this.backPreview.hidden) this.showCrate();
    this.queuedOpening={tier:this.tier,hour:Math.floor(Date.now()/CRATE_HOUR),useToken};
    this.armStage();
  }
  armStage(resume=false) {
    if (resume) {
      const result=this.profile.pendingCrate;
      if (!cosmeticById(result.id)) {
        this.collection.claim();
        this.paintShop();
        return;
      }
      this.queuedOpening={tier:this.tier,hour:result.hour ?? this.hour,resume:true};
    }
    this.presentStage('armed');
    this.cratePreview.arm();
    this.reveal.hidden=this.roulette.hidden=true;
    this.trigger.hidden=false;
    this.cancel.hidden=resume;
    this.paintShop();
    this.trigger.focus();
  }
  presentStage(phase) {
    if (!this.openingStage.open) {
      this.openingName.textContent=crateName(this.tier);
      this.fallback.querySelector('.opening-box-mark').replaceChildren(evoIcon(this.tier.motif));
      this.openingStage.dataset.theme=this.tier.id;
      this.openingStage.style.setProperty('--crate-trim',`#${this.tier.trim.toString(16).padStart(6,'0')}`);
      this.openingStage.style.setProperty('--crate-opening-time',`${CRATE_OPEN_DURATION}s`);
      if (this.roomDisplay) this.roomDisplay.present(true);
      else this.cratePreview.crate(this.openingPreview,this.tier);
      this.openingStage.showModal();
    }
    this.syncOpeningSurface();
    this.openingStage.dataset.phase=phase;
  }
  syncOpeningSurface() {
    const source=this.cratePreview.canRenderCrate() ? this.roomDisplay ? 'shared' : 'webgl' : 'fallback';
    if (this.openingPreview.dataset.surface===source) return;
    this.openingPreview.dataset.surface=source;
    this.openingStage.classList.toggle('opening-shared',source==='shared');
  }
  confirmOpen() {
    if (!this.queuedOpening) return;
    const {tier,hour,useToken,resume}=this.queuedOpening;
    this.queuedOpening=null;
    const result = resume ? this.profile.pendingCrate : this.collection.open(tier,hour,useToken);
    if (!result) { this.returnToShop(); return; }
    this.trigger.hidden=this.cancel.hidden=true;
    this.reveal.hidden = true;
    this.opening = {tier,hour,winner:cosmeticById(result.id),elapsed:0};
    this.presentStage('opening');
    this.openingStage.focus();
    this.paintShop();
    this.cratePreview.open();
  }
  closeStage() {
    this.openingStage.close();
    this.roomDisplay?.present(false);
  }
  returnToShop() {
    if (this.opening || this.spin) return;
    this.queuedOpening=null;
    if (!this.reveal.hidden && this.profile.pendingCrate) this.collection.claim();
    this.closeStage();
    this.showCrate();
    this.arrows[1].focus();
  }
  startReel({tier,hour,winner}) {
    const cards = crateReel(tier,hour,winner).map(item=>{
      const card = document.createElement('div');
      card.className = 'reel-card';
      card.dataset.rarity = cosmeticRarity(item);
      const title = document.createElement('b');
      title.textContent = item.name;
      card.append(cosmeticThumb(item),title);
      return card;
    });
    this.reel.replaceChildren(...cards);
    this.roulette.hidden = false;
    this.openingStage.dataset.phase='spin';
    this.spin = {winner:cards[CRATE_REEL_WINNER],first:cards[3]};
  }
  stepReel({reelPosition,landed}) {
    const spin = this.spin;
    const a = spin.first.offsetLeft+spin.first.offsetWidth*.5;
    const b = spin.winner.offsetLeft+spin.winner.offsetWidth*.5;
    const offset = this.roulette.clientWidth*.5-(a+(b-a)*reelPosition);
    this.reel.style.transform = `translate3d(${offset}px,0,0)`;
    if (landed) spin.winner.classList.add('reel-winner');
  }
  updateEquipReward(item) {
    const equipped = this.collection.equipped(item.type)===item;
    this.equipReward.disabled = equipped;
    this.equipReward.textContent = equipped ? 'Equipped' : 'Equip now';
  }
  finishReveal() {
    const result=this.collection.deliver();
    this.opening = null;
    this.spin = null;
    this.trigger.hidden=this.cancel.hidden=true;
    const item = cosmeticById(result?.id);
    if (!item) {
      if (result) this.collection.claim();
      this.reveal.hidden = true;
      if (this.openingStage.open) this.returnToShop();
      return;
    }
    this.presentStage('reveal');
    this.cratePreview.finishOpen();
    this.reveal.querySelector('#crate-result-thumb').replaceChildren(cosmeticThumb(item));
    this.reveal.querySelector('#crate-result-name').textContent = item.name;
    const copy = this.reveal.querySelector('#crate-result-copy');
    copy.replaceChildren(EVO_COSMETIC_TYPES[item.type],...(result.duplicate ? [' · Duplicate · ',coinAmount(CRATE_DUPLICATE,true)] : []));
    this.reveal.dataset.rarity = cosmeticRarity(item);
    this.updateEquipReward(item);
    this.reveal.hidden = false;
    this.paintShop();
    (this.equipReward.disabled ? this.continue : this.equipReward).focus();
  }
  paintShop() {
    this.roomDisplay?.setManifest(this.tier);
    const pending = Boolean(this.profile.pendingCrate || this.queuedOpening);
    for (const button of this.arrows) button.disabled=pending;
    const open = this.root.querySelector('#open-crate');
    open.replaceChildren('Open container',coinAmount(this.tier.cost));
    open.disabled = pending || this.profile.coins < this.tier.cost;
    this.root.querySelector('#crate-funds').hidden = pending || this.profile.coins >= this.tier.cost;
    const token = this.root.querySelector('#use-crate-token');
    token.textContent = `Use earned crate (${this.profile.crates})`;
    token.disabled = pending || !this.profile.crates;
    this.root.querySelector('#crate-name').textContent = crateName(this.tier);
    this.root.querySelector('#crate-position').textContent=`${EVO_CONTAINERS.indexOf(this.tier)+1} / ${EVO_CONTAINERS.length}`;
    this.root.querySelector('#crate-featured').hidden=this.tier!==this.featured;
    const odds = this.root.querySelector('#crate-odds');
    const focused = document.activeElement?.dataset?.shopFocus;
    odds.replaceChildren();
    hourlyCratePool(this.tier,this.profile.pendingCrate?.hour ?? this.hour).forEach(({item,odds:chance}) => {
      const button = evoButton('',()=>this.previewItem(item),'odds-tile');
      button.dataset.rarity=cosmeticRarity(item);
      button.dataset.shopFocus = item.id;
      button.disabled = pending;
      const name = document.createElement('b'); name.textContent = item.name;
      const info = document.createElement('small');
      info.textContent = item.rare ? 'Special · Goal explosion' : EVO_COSMETIC_TYPES[item.type];
      const probability = document.createElement('span'); probability.className = 'odds-number'; probability.textContent = `${chance}%`;
      const thumb=cosmeticThumb(item);
      if (this.collection.owns(item)) {
        button.dataset.owned='';
        const owned=document.createElement('span');
        owned.className='odds-owned';
        owned.append(evoIcon('check'),'Owned');
        thumb.append(owned);
      }
      button.append(thumb,name,info,probability);
      odds.append(button);
    });
    if (focused) this.root.querySelector(`[data-shop-focus="${focused}"]:not(:disabled)`)?.focus();
  }
  paintLocker() {
    const items = this.locker.querySelector('#locker-cosmetic-items');
    const focused = document.activeElement?.dataset?.gearFocus;
    items.replaceChildren();
    if (!this.lockerType) return;
    this.locker.querySelector('#locker-cosmetics-heading').textContent=EVO_COSMETIC_TYPES[this.lockerType];
    const active=this.collection.equipped(this.lockerType);
    for (const item of this.collection.items(this.lockerType)) {
      const card=evoButton('',()=>{
        this.lockerSelection=item;
        this.stopLockerPreview();
        this.paintLocker();
        if (item.type!=='goal') this.showLockerPreview();
      },'evo-button gear-card');
      const name = document.createElement('b'); name.textContent = item.name;
      const status=document.createElement('small');
      if (active===item) status.append(evoIcon('check'),'Equipped');
      else if (!this.collection.owns(item)) status.append(evoIcon('lock'),'Locked');
      else status.textContent='Unlocked';
      card.dataset.rarity=cosmeticRarity(item);
      card.dataset.gearFocus=item.id;
      card.setAttribute('aria-pressed',String(item===this.lockerSelection));
      card.append(cosmeticThumb(item),name,status);
      items.append(card);
    }
    const selected=this.lockerSelection;
    const owned=selected && this.collection.owns(selected);
    const equipped=selected && selected===active;
    this.lockerPreviewAction.textContent=this.lockerType==='goal' ? 'Preview effect' : 'Preview';
    this.lockerPreviewAction.disabled=!selected;
    this.lockerEquip.disabled=!owned;
    this.lockerEquip.textContent=equipped ? 'Unequip' : selected && !owned ? 'Locked' : 'Equip';
    if (focused) this.locker.querySelector(`[data-gear-focus="${focused}"]:not(:disabled)`)?.focus();
  }
  selectLocker(section) {
    this.stopLockerPreview();
    this.lockerType=section!=='aura' && Object.hasOwn(EVO_COSMETIC_TYPES,section) ? section : null;
    if (!this.lockerType) return;
    this.lockerSelection=this.collection.equipped(section) ?? (section==='ball' ? null : this.collection.items(section)[0]);
    this.paintLocker();
    if (section==='ball' || section==='trail') this.showLockerPreview();
  }
  showLockerPreview() {
    const item=this.lockerSelection;
    if (!item) return;
    this.stopLockerPreview();
    this.lockerLiveItem=item;
    this.lockerPreviewMeta.hidden=false;
    this.lockerPreviewName.textContent=item.name;
    if (item.type==='ball' || item.type==='celebration') {
      this.lockerDisplay.show(item);
      return;
    }
    this.lockerStage.hidden=false;
    this.lockerStage.querySelector('.crate-fallback').replaceChildren(evoIcon(item.type));
    this.preview.item(this.lockerStage.querySelector('.preview-viewport'),item);
  }
  stopLockerPreview() {
    if (!this.lockerStage.hidden) { this.lockerStage.hidden=true; this.preview.hide(); }
    if (this.lockerLiveItem) this.lockerDisplay.stop(this.lockerLiveItem);
    this.lockerLiveItem=null;
    this.lockerPreviewMeta.hidden=true;
  }
}
