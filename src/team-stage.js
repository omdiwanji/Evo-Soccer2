// Slots alternate blue/red so 1v1 uses the first pair of the same rig pool.
class TeamStage {
  constructor(game) {
    this.game=game;
    this.root=new THREE.Group();
    game.lobbyStage.add(this.root);
    this.pool=[];
    this.benches=[-1,1].map((side,i)=>{
      const bench=new THREE.Group();
      const bar=(x,y,z,w,h,d,color,lit=false)=>{
        const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),lit?
          new THREE.MeshBasicMaterial({color}):new THREE.MeshStandardMaterial({color,roughness:.62,metalness:.32}));
        mesh.position.set(x,y,z);
        bench.add(mesh);
      };
      for(const x of [-.89,.89]){
        bar(x,.24,0,.09,.48,.38,0x121a2f);
        bar(x,.65,-.2,.07,.91,.07,0x0b0d12);
      }
      bar(0,.45,0,2.15,.09,.48,0x121a2f);
      bar(0,.91,-.23,2.15,.3,.06,0x121a2f);
      for(const y of [.45,1.06]) bar(0,y,y<1?.25:-.19,2.15,.034,.024,i?0xff465d:0x00a8ff,true);
      bench.position.set(side*1.23,-.12,.32);
      this.root.add(bench);
      return bench;
    });
  }

  ensure(size) {
    while(this.pool.length<size) {
      const i=this.pool.length, red=i%2, color=red?0xef4c5a:0x00a8ff;
      const p=new Player(this.game.scene,this.game.ball,{team:red?'red':'blue',color,number:i+1});
      p.slot=i;
      p.group.visible=false;
      p.sit=1;
      p.brain=new UtilityBot(p,this.game.teamTactics[p.team]);
      p.ring=new THREE.Mesh(new THREE.RingGeometry(.36,.398,40),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
      p.ring.rotation.x=-Math.PI/2;
      p.ring.position.y=.018;
      p.group.add(p.ring);
      p.marker=new THREE.Mesh(new THREE.RingGeometry(.42,.45,40),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}));
      p.ring.add(p.marker);
      this.pool.push(p);
    }
    return this.pool.slice(0,size);
  }

  dress(p,member,mine,match) {
    const outfit=mine?this.game.privateMatch.outfit():member?.outfit;
    const key=JSON.stringify([match,outfit,member?.id]);
    if(p.dressed===key)return;
    p.dressed=key;
    const bot=!member;
    const look=this.game.locker.validateLook(bot?{number:p.slot+1,hairStyle:['wolf','crown','crop','ace'][p.slot]}:outfit?.look??{});
    look.aura=Object.hasOwn(EVO_AURAS,outfit?.look?.aura)?outfit.look.aura:'off';
    p.setName(bot?['Blitz','Nexus','Rook','Vega'][p.slot]:DisplayName.clean(outfit?.name)||'NovaStriker');
    applyAthleteAppearance(p.visual,look,match||bot?(p.team==='red'?['#d33d59','#ffffff']:['#1264de','#ffffff']):null);
  }

  lobby(pm) {
    const g=this.game,r=pm.room;
    const show=!!r && g.lobbyStage.visible && g.tab==='play';
    g.lobbyCamera.pair=this.root.visible=show;
    pm.tags.hidden=!show;
    if(!g.lobbyStage.visible)return;
    g.duelPlayers[0].group.visible=!show;
    for(const p of this.pool)p.group.visible=false;
    if(!show)return;
    pm.tags.replaceChildren();
    pm.tags.dataset.size=r.size;
    for(const p of this.ensure(r.size)){
      const member=r.members.find(m=>m.slot===p.slot);
      const mine=member?.id===r.id;
      const bot=!member && r.fill;
      const side=p.slot%2?1:-1;
      const x=side*1.23+(r.size===4?(p.slot<2?-.51:.51):0);
      p.group.visible=!!member||bot;
      p.label.visible=p.ring.visible=false;
      p.group.scale.setScalar(1);
      p.group.rotation.set(0,-side*.075,0);
      p.position.set(x,0,.32);
      p.standing=!!member?.ready||bot;
      if(p.group.visible)this.dress(p,member,mine,false);
      const tag=document.createElement('span');
      tag.className=p.team+(p.standing?' ready':'');
      tag.style.order=(side>0?2:0)+(p.slot>=2?1:0);
      const label=document.createElement('b');
      label.textContent=p.group.visible?p.name:'+';
      tag.append(label,bot?'AI':member?[(member.id===r.leader?'HOST':''),mine?'YOU':'',member.ready?'READY':'WAITING'].filter(Boolean).join(' · '):'OPEN');
      if(mine)tag.append(g.identity.roomEdit);
      pm.tags.append(tag);
    }
  }

  step(dt) {
    for(const p of this.pool){
      if(!p.group.visible)continue;
      const v=p.visual;
      p.sit=THREE.MathUtils.damp(p.sit,p.standing?0:1,8,dt);
      const s=THREE.MathUtils.smoothstep(p.sit,0,1);
      p.position.z=.32+.55*(1-s);
      v.animate(dt,0,0);
      v.hips.position.y=THREE.MathUtils.lerp(v.hips.position.y,.46,s);
      v.body.rotation.x=THREE.MathUtils.lerp(v.body.rotation.x,.13,s);
      for(const leg of [v.leftLeg,v.rightLeg]){
        leg.rotation.x=THREE.MathUtils.lerp(leg.rotation.x,-1.27,s);
        leg.userData.knee.rotation.x=THREE.MathUtils.lerp(leg.userData.knee.rotation.x,1.3,s);
        leg.userData.ankle.rotation.x*=1-s;
      }
      for(const arm of [v.leftArm,v.rightArm]){
        arm.rotation.x=THREE.MathUtils.lerp(arm.rotation.x,-.18,s);
        arm.userData.elbow.rotation.x=THREE.MathUtils.lerp(arm.userData.elbow.rotation.x,-.76,s);
      }
      v.syncSkin();
    }
  }
}
