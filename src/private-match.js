const PRIVATE_FRAME_STEP=1/20;
const PRIVATE_INPUT_STEP=1/30;
const PRIVATE_ACTIONS=['sprint','burst','touch','shoot','skill','guard','pass','finish'];

class PrivateInput {
  constructor() {
    this.axes=new window.THREE.Vector2();
    this.resetCount=0;
    this.clear();
  }
  clear() {
    this.axes.set(0,0);
    this.pressed=this.held=0;
    this.last=-Infinity;
    this.resetCount++;
  }
  down(action) { return Boolean(this.held & (1<<PRIVATE_ACTIONS.indexOf(action))); }
  tap(action) { return Boolean(this.pressed & (1<<PRIVATE_ACTIONS.indexOf(action))); }
  getMovement() { return this.axes; }
  receive(keys) {
    if (!Array.isArray(keys) || keys.length!==8 || !keys.every(Number.isFinite)) return false;
    if (keys[7]!==this.clientReset) {
      this.clear();
      this.clientReset=keys[7];
    }
    this.axes.set(keys[0],keys[1]).clampLength(0,1);
    this.held=keys[2]&255;
    this.pressed|=keys[3]&255;
    this.last=performance.now();
    return true;
  }
}

class PrivateMatch {
  constructor(game) {
    this.game=game;
    this.cloud=location.protocol==='https:' && window.EVO_SUPABASE;
    this.dialog=document.getElementById('private-match');
    const find=id=>document.getElementById('private-'+id);
    this.entry=find('entry'); this.waiting=find('waiting'); this.status=find('status');
    this.code=find('code'); this.share=find('share'); this.start=find('start');
    this.leave=findRoom('leave');
    this.tags=findRoom('tags');
    this.note=findRoom('note');
    function findRoom(id) { return document.getElementById('room-'+id); }
    this.leave.onclick=()=>{ this.close(); this.game.selectTab('play'); };
    window.addEventListener('pagehide',()=>this.close());
    this.input=new PrivateInput();
    this.neutral=new PrivateInput();
    this.position=new THREE.Vector3();
    this.rotation=new THREE.Quaternion();
    this.remoteCamera={forward:new THREE.Vector3(),right:new THREE.Vector3(),aimDirection:new THREE.Vector3(),aimElevation:0,turnRate:0};
    this.contacts=[];
    find('create').addEventListener('click',()=>this.requestSeat('create'));
    this.entry.addEventListener('submit',event=>{ event.preventDefault(); this.requestSeat('join'); });
    find('close').addEventListener('click',()=>this.close());
    this.dialog.addEventListener('cancel',event=>{ event.preventDefault(); this.close(); });
    this.start.addEventListener('click',()=>this.startMatch());
    find('copy').addEventListener('click',async()=>{
      try { await navigator.clipboard.writeText(this.share.value); this.note.textContent='Invite link copied.'; }
      catch { this.share.hidden=false; this.share.select(); }
    });
  }

  get guest() { return this.session?.role==='guest'; }
  get host() { return this.session?.role==='host'; }

  open(code='') {
    if (this.dialog.open) return;
    this.code.value=code;
    this.status.textContent=location.protocol==='file:' ? 'Open EVO Soccer from its server to make or join a room.' : '';
    this.entry.hidden=false;
    this.waiting.hidden=true;
    this.dialog.showModal();
    if (code) this.code.focus();
  }

  async send(action,body={},session=this.session) {
    if(this.cloud) return CloudRoom.request(this.cloud,action,body,session);
    const response=await fetch('/api/private',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token:session?.token,...body})
    });
    if (response.status===204) return;
    const message=await response.json().catch(()=>({error:'Private matches require the EVO Soccer room server.'}));
    if (!response.ok) throw Error(message.error);
    return message;
  }

  async requestSeat(action) {
    if (this.pending || this.session || location.protocol==='file:') return;
    const code=this.code.value.trim().toUpperCase();
    if (action==='join' && !/^[A-Z2-9]{6}$/.test(code)) { this.status.textContent='Enter a six-character room code.'; return; }
    this.pending=true;
    this.game.audio.unlock();
    this.status.textContent=action==='create' ? 'Creating room…' : 'Joining room…';
    try {
      const session=await this.send(action,{code});
      if (!this.dialog.open) { this.send('leave',{},session).catch(()=>{}); return; }
      this.session=session;
      // Keep the offline AI's original rig intact when friends change outfits.
      const actor=this.game.opponent;
      this.offlineVisual=actor.visual;
      this.friendVisual??=new PlayerVisual(0x00a8ff,0xc58863,7);
      this.swapVisual(this.friendVisual);
      this.entry.hidden=true;
      this.waiting.hidden=false;
      document.getElementById('private-room-code').textContent=session.code;
      const invite=new URL(location.pathname,session.inviteOrigin ?? location.origin);
      invite.searchParams.set('room',session.code);
      this.share.value=invite.href;
      this.dialog.close();
      this.note.textContent='';
      this.room=session;
      this.renderRoom();
      this.connect(session);
    } catch (error) { this.status.textContent=error.message; }
    finally { this.pending=false; }
  }

  connect(session) {
    const stream=this.cloud ? new CloudRoom(session,this.cloud) : new EventSource(`/api/private/events?token=${encodeURIComponent(session.token)}`);
    this.stream=stream;
    const listen=(type,handle)=>stream.addEventListener(type,event=>{
      if (this.session===session) handle(JSON.parse(event.data));
    });
    listen('room',room=>this.updateRoom(room));
    listen('look',data=>{
      if (this.started || !this.room?.paired || data.round!==this.room.round || !data.look) return;
      const name=DisplayName.clean(data.name)||'NovaStriker';
      if (name!==this.remoteName) {
        this.remoteName=name;
        this.renderRoom();
      }
      const key=JSON.stringify(data.look);
      if (this.lookKey===key) return;
      const look=this.game.locker.validateLook(data.look);
      look.aura=Object.hasOwn(EVO_AURAS,data.look.aura)?data.look.aura:'off';
      this.remoteLook=look;
      this.lookKey=key;
      applyAthleteAppearance(this.game.opponent.visual,look);
      this.renderRoom();
    });
    listen('closed',({message})=>this.closed(message));
    listen('input',({keys,round})=>{ if (this.host && this.started && round===this.room.round) this.receiveInput(keys); });
    listen('frame',state=>{ if (this.guest && this.started && state.round===this.room.round && !this.sentFinish) this.receiveFrame(state); });
    stream.onopen=()=>{ clearTimeout(this.reconnect); this.reconnect=null; };
    stream.onerror=()=>{
      if (!this.session || this.reconnect) return;
      this.status.textContent='Connection interrupted. Reconnecting…';
      if (this.game.playing) this.game.toast('RECONNECTING');
      this.reconnect=setTimeout(()=>this.closed('The private match connection was lost.'),14_000);
    };
  }

  swapVisual(visual) {
    const actor=this.game.opponent;
    actor.group.remove(actor.visual.group,actor.visual.shadow);
    actor.visual=visual;
    actor.group.add(visual.group,visual.shadow);
    visual.resetAnimation();
  }

  updateRoom(room) {
    const wasPlaying=this.started;
    const changedSeat=this.session.role!==room.role;
    this.session.role=room.role;
    this.room=room;
    if (!room.paired || changedSeat) {
      this.remoteName=this.remoteLook=this.lookKey=null;
      this.note.textContent=changedSeat?'You are now the host.':'';
    }
    if (!room.started) {
      this.started=false;
      this.finalFrame=null;
      if (wasPlaying && this.game.playing) this.game.showLobby(true);
    } else if (!wasPlaying && Object.hasOwn(ARENA_NAMES,room.arena)) {
      this.begin(room.arena);
    }
    this.renderRoom();
  }

  renderRoom() {
    const g=this.game, room=this.room;
    const active=!!this.session;
    this.waiting.hidden=this.leave.hidden=!active;
    g.ui.lobby.classList.toggle('in-room',active);
    if (!g.lobbyStage.visible) return;
    const paired=!!room?.paired && g.tab==='play';
    this.tags.hidden=!paired;
    g.lobbyCamera.pair=paired;
    g.player.position.x=paired ? (this.host?-.74:.74) : 0;
    const other=g.opponent;
    other.group.visible=paired && !!this.remoteLook;
    if (other.group.visible) {
      other.group.scale.setScalar(1.35);
      other.position.set(-g.player.position.x,0,0);
      other.group.rotation.set(0,0,0);
      other.label.visible=false;
    }
    if (!active) return;
    this.voted=this.host?room.hostVote:room.guestVote;
    this.start.disabled=!room.ready || !this.remoteLook || room.started;
    this.start.firstElementChild.textContent=room.started?'FINALIZING':!room.paired?'WAITING FOR PLAYER':
      !room.ready || !this.remoteLook?'CONNECTING':this.voted?'CANCEL READY':'READY UP';
    [...this.tags.children].forEach((tag,i)=>{
      const ready=i?room.guestVote:room.hostVote;
      tag.classList.toggle('ready',!!ready);
      const mine=i?this.guest:this.host;
      const label=document.createElement('b');
      label.textContent=mine?g.identity.value:this.remoteName??'Connecting…';
      tag.replaceChildren(label,(i?'GUEST':'HOST')+(mine?' · YOU':'')+(ready?'  ✓ READY':'  · NOT READY'));
      if(mine) tag.append(g.identity.roomEdit);
    });
  }

  async startMatch() {
    this.start.disabled=true;
    this.note.textContent='';
    try {
      await this.send(this.voted?'cancel':'ready',{code:String(this.room.round),arena:this.game.selectArena()});
    } catch (error) { this.note.textContent=error.message; this.renderRoom(); }
  }

  close() {
    if (this.session) this.send('leave').catch(()=>{});
    this.release();
    if (this.dialog.open) this.dialog.close();
  }

  release() {
    this.remoteName=null;
    if (this.offlineVisual) {
      this.swapVisual(this.offlineVisual);
      this.offlineVisual=null;
    }
    clearTimeout(this.reconnect);
    this.reconnect=null;
    this.stream?.close();
    this.stream=this.session=this.room=this.remoteLook=this.lookKey=this.finalFrame=null;
    this.share.hidden=true;
    this.renderRoom();
    this.started=false;
    this.input.clear();
    this.game.audio.onContact=null;
    this.remoteCelebration=null;
  }

  closed(message) {
    this.release();
    if (this.game.playing) this.game.showLobby();
    if (this.dialog.open) {
      this.entry.hidden=false;
      this.waiting.hidden=true;
      this.status.textContent=message;
    } else if (this.game.lobbyStage.visible) this.game.lobbyNotice(message);
  }

  begin(arena) {
    this.game.identity.dialog.close();
    const g=this.game;
    this.started=true;
    this.game.lobbyCamera.pair=false;
    this.note.textContent='';
    this.viewEpoch=null;
    this.sequence=0;
    this.sentFinish=false;
    this.networkClock=0;
    this.pendingTaps=0;
    this.latest=this.previous=null;
    this.epoch=0;
    this.contacts.length=0;
    this.goalVisual=null;
    this.input.clear();
    this.remoteContext=Object.assign(Object.create(g),{player:g.duelPlayers[1],camera:this.remoteCamera,toast:()=>{}});
    this.remoteCamera.forward.set(0,0,-1);
    this.remoteCamera.right.set(1,0,0);
    this.remoteCamera.aimDirection.copy(this.remoteCamera.forward);
    this.dialog.close();
    g.setMode('private');
    g.start(arena);
    applyAthleteAppearance(g.player.visual,g.locker.appearance(),g.locker.squadColors(g.player.team));
    if (this.remoteLook) applyAthleteAppearance(g.duelPlayers[this.host?1:0].visual,this.remoteLook);
    this.actors=[...g.duelPlayers,...g.keeperSystem.active];
    this.nodes=this.actors.flatMap(actor=>[actor.group,...actor.visual.replayNodes(false)]);
    if (this.host) g.audio.onContact=(...contact)=>{ if (this.contacts.length<12) this.contacts.push(contact); };
  }

  resetKickoff() {
    this.epoch++;
    this.input.clear();
    this.pendingTaps=0;
  }

  receiveInput(keys) {
    if (!this.input.receive(keys)) return;
    const camera=this.remoteCamera;
    camera.forward.set(Math.sin(keys[4]),0,Math.cos(keys[4]));
    camera.right.set(-camera.forward.z,0,camera.forward.x);
    camera.aimDirection.copy(camera.forward);
    camera.aimElevation=THREE.MathUtils.clamp(keys[5],-1,1);
    camera.turnRate=THREE.MathUtils.clamp(keys[6],-5,5);
  }

  driveRemote(dt) {
    if (this.input.last!==-Infinity && performance.now()-this.input.last>700) this.input.clear();
    this.actors[1].updateHuman(dt,this.input,this.game.ball,this.remoteContext);
    this.input.pressed=0;
  }

  requestSkip() {
    if (!this.game.paused && this.latest?.stage==='replay') this.pendingTaps|=1<<PRIVATE_ACTIONS.indexOf('touch');
  }

  consumeReplayInput() {
    const skip=this.input.tap('touch');
    this.input.pressed=0;
    return skip;
  }

  tick(dt) {
    if (!this.session) return;
    // Repeat appearance snapshots so late joins and reconnects recover automatically.
    this.nextPulse=(this.nextPulse||0)-dt;
    if (!this.started || this.sentFinish || this.finalFrame) {
      if (this.nextPulse>0) return;
      this.nextPulse=.55;
      const round=this.room.round;
      if (!this.started && this.room.paired) {
        this.send('look',{data:{round,name:this.game.identity.value,look:this.game.locker.appearance()}}).catch(()=>{});
      } else if (this.started && this.guest && this.sentFinish) {
        this.send('finish',{code:String(round)}).catch(()=>{});
      } else if (this.finalFrame) this.relay('frame',this.finalFrame,this.session);
      return;
    }
    const {game:g}=this;
    this.networkClock+=dt;
    if (this.guest && !g.paused && g.playing) {
      PRIVATE_ACTIONS.forEach((name,i)=>{ if (g.input.tap(name)) this.pendingTaps|=1<<i; });
    }
    if (this.networkClock<(this.guest ? PRIVATE_INPUT_STEP : PRIVATE_FRAME_STEP)) return;
    this.networkClock=0;
    const session=this.session;
    if (this.guest) {
      if (!g.playing || this.sending===session) return;
      const axis=g.paused ? this.neutral.axes : g.input.getMovement();
      const held=g.paused ? 0 : PRIVATE_ACTIONS.reduce((mask,name,i)=>mask | (g.input.down(name) ? 1<<i : 0),0);
      const {forward,aimElevation,turnRate}=g.camera;
      const keys=[axis.x,axis.y,held,this.pendingTaps,Math.atan2(forward.x,forward.z),aimElevation,turnRate,g.input.resetCount];
      this.pendingTaps=0;
      this.relay('input',{keys,round:this.room.round},session);
    } else if (this.sending!==session) {
      const data=this.frame();
      if (data.finished) this.finalFrame=data;
      this.relay('frame',data,session);
    }
  }

  relay(action,data,session) {
    this.sending=session;
    this.send(action,{data},session).catch(()=>{}).finally(()=>{ if (this.sending===session) this.sending=null; });
  }

  frame() {
    const g=this.game, {ball}=g;
    const round=value=>Math.round(value*1000)/1000;
    const pose=[];
    for (const node of this.nodes) {
      const {position:p,quaternion:q}=node;
      pose.push(round(p.x),round(p.y),round(p.z),round(q.x),round(q.y),round(q.z),round(q.w));
    }
    const m=this.actors[1].movement, k=this.actors[1].kicks;
    const event=g.postGoal.event;
    const stage=g.postGoal.stage;
    const finished=!g.playing;
    return { round:this.room.round,n:++this.sequence,epoch:this.epoch,score:[g.blue,g.red],clock:g.matchTime,kickoff:g.kickoffTime,
      pose, velocity:this.actors.flatMap(actor=>actor.velocity.toArray().map(round)), owner:this.actors.indexOf(ball.owner),
      ball:[...ball.position.toArray(),...ball.mesh.quaternion.toArray(),...ball.velocity.toArray(),ball.spinY,ball.reboundTime].map(round),
      drive:[m.stamina,m.shieldTime,m.shieldRecharge,m.shielding,m.shieldNeedsRelease,m.cooldown,k.charge?.key,k.charge?.time],
      stage, goal:event && [event.origin.toArray(),event.explosion,event.scorer?.team,event.strike?.speed,
        stage==='celebration' && g.postGoal.emoting && [5,6].includes(g.postGoal.pose) ? g.postGoal.pose : null],
      camera:stage && [...g.cameraThree.position.toArray(),...g.cameraThree.quaternion.toArray(),g.cameraThree.fov],
      contacts:this.contacts.splice(0),finished,
      stats:finished && [this.actors.slice(0,2).map(actor=>g.stats.rows.get(actor)),g.stats.keeperSaves] };
  }

  receiveFrame(state) {
    if (!Number.isInteger(state.n) || !Array.isArray(state.pose) || state.pose.length!==this.nodes.length*7 ||
        !Array.isArray(state.ball) || !Array.isArray(state.velocity) || !Array.isArray(state.drive) || !Array.isArray(state.score)) return;
    if (this.latest && state.n<=this.latest.n) return;
    const from=this.latest;
    this.latest=state;
    this.previous=from?.epoch===state.epoch && from.stage===state.stage ? from : state;
    this.age=0;
    const g=this.game;
    const pose=state.stage==='celebration' ? state.goal?.[4] : null;
    if ((pose===5 || pose===6) && !this.remoteCelebration) {
      this.remoteCelebration=this.actors.slice(0,2).find(actor=>actor.team===state.goal[2]);
      if (this.remoteCelebration) {
        this.remoteCelebration.visual.flow.reset();
        g.postGoal.accent.start(pose,pose===5 ? 0x42cef0 : 0xc3f2ff,pose===5 ? CELEBRATION_TIME-TIDAL_RUN_UP : undefined);
      }
    } else if (!pose && this.remoteCelebration) {
      g.postGoal.accent.clear();
      this.remoteCelebration=null;
    }
    g.audio.setLive(!state.kickoff && !state.stage && !state.finished);
    for (const contact of state.contacts ?? []) if (Array.isArray(contact) && Object.hasOwn(CONTACT_SFX,contact[0])) g.audio.hit(...contact);
    if ((from?.epoch!==state.epoch || !state.stage) && this.goalVisual) {
      g.arena.resetGoal(); g.cosmetics.clear(); g.clearCinematic();
      this.goalVisual=null;
    }
    if ((state.stage==='celebration' || state.stage==='replay') && this.goalVisual!==state.stage && state.goal) {
      this.goalVisual=state.stage;
      const [point,explosion,scorer,speed]=state.goal;
      const origin=new THREE.Vector3().fromArray(point);
      const team=scorer ?? (origin.z>0 ? 'blue' : 'red');
      g.cosmetics.goal(origin,explosion,g.arena);
      g.arena.cueGoal(g.arena.lighting.cue(explosion,team,origin),g.renderer);
      g.ui.goalTitle.textContent=state.stage==='replay' ? 'GOAL REPLAY' : `${team.toUpperCase()} GOAL`;
      g.ui.goalScorer.textContent=g.duelPlayers[team==='red'?1:0].name;
      g.ui.goalSpeed.textContent=speed ? `${Math.round(speed*3.6)} KM/H` : '';
      g.ui.goalExtra.hidden=false;
      g.ui.hud.classList.add('is-cinematic');
    }
  }

  view(dt) {
    if (!this.latest) return;
    const g=this.game, a=this.previous, b=this.latest, lerp=THREE.MathUtils.lerp;
    const t=Math.min(1,(this.age+=dt)/PRIVATE_FRAME_STEP);
    const setPose=(target,start,end,offset)=>{
      target.position.fromArray(start,offset).lerp(this.position.fromArray(end,offset),t);
      target.quaternion.fromArray(start,offset+3).normalize().slerp(this.rotation.fromArray(end,offset+3).normalize(),t);
    };
    this.nodes.forEach((node,i)=>setPose(node,a.pose,b.pose,i*7));
    this.actors.forEach((actor,i)=>{
      const {x,y,z,w}=actor.group.quaternion;
      actor.facing=Math.atan2(2*(x*z+w*y),1-2*(x*x+y*y));
      actor.velocity.fromArray(b.velocity,i*3);
      if (i<2) {
        actor.visual.syncSkin();
        if (actor!==this.remoteCelebration) actor.visual.flow.step(dt,actor.velocity.length(),{},actor.visual.motion.phase);
        actor.label.visible=!b.stage;
      }
    });
    if (this.remoteCelebration) {
      const {position,facing,visual}=this.remoteCelebration;
      g.postGoal.accent.step(dt,position,facing,visual.group.position.z,visual);
    }
    setPose(g.ball.mesh,a.ball,b.ball,0);
    g.ball.velocity.fromArray(b.ball,7);
    g.ball.spinY=b.ball[10];
    g.ball.reboundTime=b.ball[11];
    g.ball.owner=this.actors[b.owner] ?? null;
    [g.blue,g.red]=b.score;
    g.matchTime=lerp(a.clock,b.clock,t);
    g.kickoffTime=b.kickoff;
    g.goalPause=Number(Boolean(b.stage));
    g.ui.skipReplay.hidden=b.stage!=='replay';
    const p=g.player,m=p.movement, k=p.kicks;
    [m.stamina,m.shieldTime,m.shieldRecharge,m.shielding,m.shieldNeedsRelease,m.cooldown]=b.drive;
    k.charge=b.drive[6] ? {key:b.drive[6],time:b.drive[7]} : null;
    g.ui.kickoff.classList.toggle('show',b.kickoff>0);
    updateClockText(g.ui.kickoff,b.kickoff ? Math.ceil(b.kickoff) : '');
    g.ui.state.textContent=b.stage ? 'GOAL' : b.kickoff ? 'KICKOFF' : 'LIVE';
    if (this.viewEpoch!==b.epoch) { g.camera.reset(p,g.arena); this.viewEpoch=b.epoch; }
    if (b.camera) {
      setPose(g.cameraThree,a.camera ?? b.camera,b.camera,0);
      g.cameraThree.fov=b.camera[7];
      g.cameraThree.updateProjectionMatrix();
      g.cameraThree.updateMatrixWorld();
    } else g.camera.update(dt,p,g.arena,g.input.getAim());
    g.cosmetics.step(dt,g.ball,!b.stage && !b.kickoff);
    g.ballView.step(dt,g,!b.stage && !b.kickoff);
    g.aimGuide.update(g,!b.stage && !b.kickoff);
    g.updateBallLocator();
    g.updateUI();
    if (b.finished && b.stats) {
      b.stats[0].forEach((row,i)=>Object.assign(g.stats.rows.get(this.actors[i]),row));
      Object.assign(g.stats.keeperSaves,b.stats[1]);
      this.sentFinish=true;
      g.endMatch();
    }
  }
}
