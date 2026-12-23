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
    this.stage=new TeamStage(game);
    this.size=2;
    this.fill=document.getElementById('team-fill');
    this.fill.onclick=()=>this.action('fill',{fill:!this.room.fill});
    for(const b of document.querySelectorAll('#room-format button'))b.onclick=()=>{
      this.size=Number(b.dataset.size);
      for(const option of b.parentElement.children)option.setAttribute('aria-pressed',String(option===b));
    };
    this.sides=[...document.querySelectorAll('#team-choice button')];
    this.sides.forEach((b,side)=>b.onclick=()=>this.action('team',{side}));
    this.neutral=new PrivateInput();
    this.position=new THREE.Vector3();
    this.rotation=new THREE.Quaternion();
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

  get guest() { return !!this.session && !this.host; }
  get host() { return !!this.session && this.room?.leader===this.session.id; }

  open(code='') {
    if (this.dialog.open) return;
    this.code.value=code;
    this.status.textContent=location.protocol==='file:' ? 'Open EVO Soccer from its server to make or join a room.' : '';
    this.entry.hidden=false;
    this.waiting.hidden=true;
    this.dialog.showModal();
    if (code) this.code.focus();
  }

  outfit() {return {name:this.game.identity.value,look:{...this.game.locker.appearance(),heatCheck:this.game.collection.equipped('celebration')?.pose===8}};}

  async send(action,body={},session=this.session) {
    if(this.cloud)return CloudRoom.request(this.cloud,action,body,session);
    const response=await fetch('/api/private/team',{
      method:'POST',headers:{'Content-Type':'application/json'},keepalive:action==='leave',
      body:JSON.stringify({action,token:session?.token,...body})
    });
    if(response.status===204)return;
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    return result;
  }

  async requestSeat(action) {
    if (this.pending || this.session || location.protocol==='file:') return;
    const code=this.code.value.trim().toUpperCase();
    if (action==='join' && !/^[A-Z2-9]{6}$/.test(code)) { this.status.textContent='Enter a six-character room code.'; return; }
    this.pending=true;
    this.game.audio.unlock();
    this.status.textContent=action==='create' ? 'Creating room…' : 'Joining room…';
    try {
      const session=await this.send(action,{code,data:{size:this.size,outfit:this.outfit()}});
      if (!this.dialog.open) { this.send('leave',{},session).catch(()=>{}); return; }
      if(session.closed)throw Error('Room closed.');
      this.session=session;
      session.poll=()=>this.send('sync',{data:{channel:session.link?.online?session.link.topic:null,
        outfit:this.started?undefined:this.outfit()}},session);
      this.entry.hidden=true;
      this.waiting.hidden=false;
      document.getElementById('private-room-code').textContent=session.code;
      const invite=new URL(location.pathname,session.inviteOrigin ?? location.origin);
      invite.searchParams.set('room',session.code);
      this.share.value=invite.href;
      this.dialog.close();
      this.note.textContent='';
      this.room={...session};
      this.renderRoom();
      this.connect(session);
    } catch (error) { this.status.textContent=error.message; }
    finally { this.pending=false; }
  }

  connect(session) {
    const stream=new CloudRoom(session,this.cloud);
    this.stream=stream;
    const listen=(type,handle)=>stream.addEventListener(type,event=>{
      if (this.session===session) handle(JSON.parse(event.data));
    });
    listen('room',room=>this.updateRoom(room));
    listen('input',data=>{
      if(this.host && this.started && data.round===this.room.round)this.receiveInput(data);
    });
    listen('frame',state=>{
      if(this.guest && this.started && state.id===this.room.leader && state.round===this.room.round)this.receiveFrame(state);
    });
    listen('closed',({message})=>this.closed(message));
    stream.onopen=()=>{ clearTimeout(this.reconnect); this.reconnect=null; };
    stream.onerror=()=>{
      if (!this.session || this.reconnect) return;
      this.status.textContent='Connection interrupted. Reconnecting…';
      if (this.game.playing) this.game.toast('RECONNECTING');
      this.reconnect=setTimeout(()=>this.closed('The private match connection was lost.'),14_000);
    };
  }

  updateRoom(room) {
    const g=this.game, promoted=this.guest && room.leader===room.id;
    const old=this.room;
    this.room=room;
    if(promoted)this.note.textContent='You are now the host.';
    if(room.arena && !this.started)this.begin(room.arena);
    if(this.started){
      if(!room.arena && room.result){
        if(g.playing){
          this.restoreStats(room.result.stats);
          [g.blue,g.red]=room.result.score;
          g.matchTime=0;
          g.endMatch();
        }
        this.started=false;
        this.finalResult=null;
        this.pendingFinish=false;
        g.audio.onContact=null;
      }else if(room.arena){
        if(promoted)this.promote();
        if(old.leader!==room.leader && !promoted)this.latest=this.previous=null;
        this.removeDepartures();
      }
    }
    this.renderRoom();
  }

  removeDepartures(){
    const g=this.game;
    for(const p of this.players){
      if(!p.seat || this.room.members.some(m=>m.id===p.seat) || p.left)continue;
      p.left=true;
      p.group.visible=false;
      if(g.ball.owner===p)g.ball.owner=null;
      g.toast(p.name+' LEFT');
    }
    this.active=this.players.filter(p=>!p.left);
    g.liveActors=this.active;
  }

  renderRoom(){
    const g=this.game, r=this.room;
    this.waiting.hidden=this.leave.hidden=!r;
    g.ui.lobby.classList.toggle('in-room',!!r);
    this.stage.lobby(this);
    if(!r || !g.lobbyStage.visible)return;
    const me=r.members.find(m=>m.id===r.id);
    this.sides.forEach((button,i)=>{
      const mine=me.slot%2===i, count=r.members.filter(m=>m.slot%2===i).length;
      button.textContent=(i?'RED':'BLUE')+' '+count+'/'+r.size/2;
      button.setAttribute('aria-pressed',String(mine));
      button.disabled=mine||count>=r.size/2||me.ready||this.started;
    });
    this.fill.hidden=r.size!==4;
    this.fill.disabled=!this.host||this.started;
    this.fill.textContent='AI FILL '+(r.fill?'ON':'OFF');
    this.fill.setAttribute('aria-pressed',String(r.fill));
    this.voted=me.ready;
    const missing=(r.fill?2:r.size)-r.members.length;
    const connected=r.members.every(m=>m.online);
    this.start.disabled=this.started||missing>0||!connected||!!this.busy;
    this.start.firstElementChild.textContent=this.started?'FINALIZING':missing>0?'WAITING FOR '+missing:
      !connected?'CONNECTING':me.ready?'CANCEL READY':'READY UP';
  }

  async action(action,options={}){
    if(this.busy||!this.session)return;
    this.busy=true;
    this.start.disabled=true;
    this.note.textContent='';
    const session=this.session;
    try{
      await this.send(action,{data:{...options,round:this.room.round,outfit:this.outfit()}});
      // Polling is the single ordered source of roster changes.
      await new Promise(resolve=>setTimeout(resolve,950));
    }catch(err){this.note.textContent=err.message;}
    finally{this.busy=false;if(this.session===session)this.renderRoom();}
  }

  startMatch(){return this.action(this.voted?'cancel':'ready',{arena:this.game.selectArena()});}

  close(){
    if(this.session)this.send('leave').catch(()=>{});
    this.release();
    this.dialog.close();
  }

  release(){
    clearTimeout(this.reconnect);
    this.reconnect=null;
    this.stream?.close();
    this.stream=this.session=this.room=this.finalResult=null;
    this.started=this.pendingFinish=false;
    this.share.hidden=true;
    for(const p of this.stage.pool)p.group.visible=false;
    this.game.audio.onContact=null;
    this.renderRoom();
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
    const g=this.game,r=this.room;
    g.identity.dialog.close();
    this.started=true;
    this.stage.root.visible=g.lobbyCamera.pair=false;
    this.note.textContent='';
    this.latest=this.previous=this.viewEpoch=this.remoteCelebration=this.goalVisual=null;
    this.sequence=this.networkClock=this.pendingTaps=this.epoch=0;
    this.contacts.length=0;
    this.players=this.stage.ensure(r.size);
    for(const p of this.players){
      const member=r.lineup.find(m=>m.slot===p.slot);
      p.seat=member?.id;
      p.left=false;
      p.local=member?.id===r.id;
      p.heatCheck=member?.outfit?.look?.heatCheck===true;
      p.group.visible=p.label.visible=p.ring.visible=true;
      p.marker.visible=p.local;
      this.stage.dress(p,member,p.local,true);
      p.remoteInput=new PrivateInput();
      const camera={forward:new THREE.Vector3(0,0,-1),right:new THREE.Vector3(1,0,0),aimDirection:new THREE.Vector3(0,0,-1),aimElevation:0,turnRate:0};
      p.context=Object.assign(Object.create(g),{player:p,camera,toast:()=>{}});
    }
    this.active=this.players;
    this.me=this.players.find(p=>p.local);
    g.selectTab('play');
    g.setMode('private');
    g.start(arena);
    for(const p of this.players)p.brain.reset(g.matchDifficulty);
    this.actors=[...this.players,...g.keeperSystem.active];
    this.nodes=this.actors.flatMap(actor=>[actor.group,...actor.visual.replayNodes(false)]);
    if(this.host)this.captureAudio();
  }

  captureAudio(){
    this.game.audio.onContact=(...contact)=>{if(this.contacts.length<12)this.contacts.push(contact);};
  }

  promote(){
    const g=this.game,b=this.latest;
    if(b){
      this.previous=b;
      this.view(.1);
      this.sequence=b.n;
      this.epoch=b.epoch;
      this.restoreStats(b.stats);
      g.stats.lastTouch=this.actors[b.touch]??null;
      if(b.stage){g.postGoal.reset();g.arena.resetGoal();g.resetKickoff();}
    }
    this.captureAudio();
    g.toast('YOU ARE HOST');
  }

  resetKickoff(){
    this.epoch++;
    this.pendingTaps=0;
    this.players.forEach((p,i)=>{
      p.remoteInput.clear();
      const side=i%2?-1:1;
      p.reset(this.players.length===4?(i<2?-3:3):0,-side*(i<2?3.8:6.5),side===1?0:Math.PI);
      p.group.visible=!p.left;
    });
  }

  receiveInput({keys,id}){
    const p=this.active.find(p=>p.seat===id && !p.local);
    if(!p||!p.remoteInput.receive(keys))return;
    const camera=p.context.camera;
    camera.forward.set(Math.sin(keys[4]),0,Math.cos(keys[4]));
    camera.right.set(-camera.forward.z,0,camera.forward.x);
    camera.aimDirection.copy(camera.forward);
    camera.aimElevation=THREE.MathUtils.clamp(keys[5],-1,1);
    camera.turnRate=THREE.MathUtils.clamp(keys[6],-5,5);
  }

  driveRemote(dt,frozen){
    const g=this.game;
    for(const tactic of Object.values(g.teamTactics))tactic.update(dt,g);
    for(const p of this.active){
      if(p.local||frozen.has(p))continue;
      if(!p.seat){
        p.brain.update(dt,g,[...this.active,...g.keeperSystem.active].filter(a=>a.team!==p.team));
      }else{
        const input=p.remoteInput;
        if(input.last!==-Infinity && performance.now()-input.last>700)input.clear();
        p.updateHuman(dt,input,g.ball,p.context);
        input.pressed=0;
      }
    }
  }

  requestSkip(){
    if(!this.game.paused && this.latest?.stage==='replay')this.pendingTaps|=1<<PRIVATE_ACTIONS.indexOf('touch');
  }

  consumeReplayInput(){
    let skip=false;
    for(const p of this.active){
      if(p.remoteInput.tap('touch'))skip=true;
      p.remoteInput.pressed=0;
    }
    return skip;
  }

  stats(){
    const s=this.game.stats;
    return [this.players.map(p=>s.rows.get(p)),s.keeperSaves,s.clock];
  }

  restoreStats(stats){
    const s=this.game.stats;
    if(!Array.isArray(stats?.[0]))return;
    this.players.forEach((p,i)=>{
      const row=s.rows.get(p);
      for(const key of Object.keys(row))row[key]=Number(stats[0][i]?.[key])||0;
    });
    s.clock=Number(stats[2])||0;
    for(const team of ['blue','red'])s.keeperSaves[team]=Number(stats[1]?.[team])||0;
  }

  tick(dt){
    if(!this.session || !this.started)return;
    const {game:g}=this;
    if(!g.playing){
      if(this.host && !this.pendingFinish){
        this.pendingFinish=true;
        this.finalResult??={stats:this.stats(),score:[g.blue,g.red]};
        this.send('finish',{data:{round:this.room.round,result:this.finalResult}}).catch(()=>{
          this.pendingFinish=false;
        });
      }
      return;
    }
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
      this.relay('input',{keys,id:session.id,round:this.room.round},session);
    } else if (this.sending!==session) {
      const data=this.frame();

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
    const drive=this.players.map(({movement:m,kicks:k})=>[m.stamina,m.shieldTime,m.shieldRecharge,m.shielding,m.shieldNeedsRelease,m.cooldown,k.charge?.key,k.charge?.time]);
    const event=g.postGoal.event;
    const stage=g.postGoal.stage;
    const finished=!g.playing;
    return { id:this.session.id, touch:this.actors.indexOf(g.stats.lastTouch), scorer:this.players.indexOf(event?.scorer), round:this.room.round,n:++this.sequence,epoch:this.epoch,score:[g.blue,g.red],clock:g.matchTime,kickoff:g.kickoffTime,
      pose, velocity:this.actors.flatMap(actor=>actor.velocity.toArray().map(round)), owner:this.actors.indexOf(ball.owner),
      ball:[...ball.position.toArray(),...ball.mesh.quaternion.toArray(),...ball.velocity.toArray(),ball.spinY,ball.reboundTime].map(round),
      drive,
      stage, goal:event && [event.origin.toArray(),event.explosion,event.scorer?.team,event.strike?.speed,
        stage==='celebration' && g.postGoal.emoting && [5,6,8].includes(g.postGoal.pose) ? g.postGoal.pose : null,
        round(g.postGoal.accent.age??0),this.players.indexOf(g.postGoal.rival)],
      camera:stage && [...g.cameraThree.position.toArray(),...g.cameraThree.quaternion.toArray(),g.cameraThree.fov],
      contacts:this.contacts.splice(0),finished,
      stats:this.stats() };
  }

  receiveFrame(state) {
    if (!Number.isInteger(state.n) || !Array.isArray(state.pose) || state.pose.length!==this.nodes.length*7 ||
        !Array.isArray(state.ball) || !Array.isArray(state.velocity) || !Array.isArray(state.drive) || !Array.isArray(state.score)) return;
    if (this.latest && state.n<=this.latest.n) return;
    if(state.drive.length!==this.players.length||!state.drive.every(Array.isArray))return;
    const from=this.latest;
    this.latest=state;
    this.previous=from?.epoch===state.epoch && from.stage===state.stage ? from : state;
    this.age=0;
    const g=this.game;
    const pose=state.stage==='celebration' ? state.goal?.[4] : null;
    if ((pose===5 || pose===6 || pose===8) && !this.remoteCelebration) {
      this.remoteCelebration=this.players[state.scorer];
      if (this.remoteCelebration) {
        this.remoteCelebration.visual.flow.reset();
        g.postGoal.accent.start(pose,pose===5 ? 0x42cef0 : 0xc3f2ff,pose===5 ? CELEBRATION_TIME-TIDAL_RUN_UP : pose===8 ? CELEBRATION_TIME : undefined);
      }
    } else if (!pose && this.remoteCelebration) {
      g.postGoal.accent.clear();
      g.postGoal.impact.clear();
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
      g.ui.goalScorer.textContent=this.players[state.scorer]?.name??team.toUpperCase();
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
      if (i<this.players.length) {
        const m=actor.movement;
        [m.stamina,m.shieldTime,m.shieldRecharge,m.shielding,m.shieldNeedsRelease,m.cooldown]=b.drive[i];
        actor.ring.visible=!b.stage;
        actor.visual.syncSkin();
        if (actor!==this.remoteCelebration) actor.visual.flow.step(dt,actor.velocity.length(),{},actor.visual.motion.phase);
        actor.label.visible=!b.stage;
      }
    });
    if (this.remoteCelebration) {
      const {position,facing,visual}=this.remoteCelebration;
      const {accent,impact}=g.postGoal;
      if (accent.pose===8) {
        const age=lerp(a.goal?.[5]??0,b.goal[5],t);
        const rival=this.players[b.goal[6]];
        if(rival && accent.age<HEAT_CHECK.impact && age>=HEAT_CHECK.impact) impact.start(rival.position,0xff8238);
        impact.update(dt);
        accent.step(Math.max(0,age-accent.age),position,facing,visual.group.position.z,visual,rival?.position);
      } else accent.step(dt,position,facing,visual.group.position.z,visual);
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
    const p=g.player,drive=b.drive[p.slot];
    p.kicks.charge=drive[6]?{key:drive[6],time:drive[7]}:null;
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
  }
}
