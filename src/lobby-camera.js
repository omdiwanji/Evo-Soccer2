const LOBBY_GLIDE_SECONDS=.52;
const CELEBRATION_PREVIEW_NAMES = {5:'Tidal Knee Slide preview',6:'Cold celebration preview'};

class LobbyCamera {
  constructor(camera, model, preview, room) {
    const T=window.THREE;
    this.camera = camera;
    this.model = model;
    this.surface = preview;
    this.room = room;
    this.tab='play';
    this.locker = false;
    this.target=new T.Vector3();
    this.fromPosition=new T.Vector3();
    this.fromTarget=new T.Vector3();
    this.nextPosition=new T.Vector3();
    this.nextTarget=new T.Vector3();
    this.elapsed=0;
    this.yaw = this.yawTarget = 0;
    preview.addEventListener('pointerdown',event=>{
      if (!this.locker || this.celebrationPreview || this.section==='ball' || event.button!==0 || event.target.closest('button')) return;
      this.drag={id:event.pointerId,x:event.clientX};
      preview.setPointerCapture(event.pointerId);
      preview.classList.add('dragging');
    });
    preview.addEventListener('pointermove',event=>{
      if (this.drag?.id!==event.pointerId) return;
      this.yawTarget-=(event.clientX-this.drag.x)*.012;
      this.drag.x=event.clientX;
    });
    const release=event=>{
      if (this.drag?.id!==event.pointerId) return;
      this.drag=null;
      preview.classList.remove('dragging');
    };
    for (const event of ['pointerup','pointercancel','lostpointercapture']) preview.addEventListener(event,release);
    preview.addEventListener('keydown', (event) => {
      if (!this.locker || this.celebrationPreview || this.section==='ball') return;
      if (event.key === 'Home') this.centerRotation();
      else if (event.key === 'ArrowLeft') this.yawTarget -= Math.PI / 12;
      else if (event.key === 'ArrowRight') this.yawTarget += Math.PI / 12;
      else return;
      event.preventDefault();
    });
  }

  centerRotation() {
    this.yawTarget = this.yaw - Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
  }

  setTab(tab) {
    this.tab=tab;
    this.resetDragSurface();
  }

  setLockerSection(section) {
    this.section=section;
    this.resetDragSurface();
  }

  showCelebrationPreview(pose) {
    this.celebrationPreview=CELEBRATION_PREVIEW_NAMES[pose] ? pose : null;
    this.surface.classList.toggle('cold-preview',pose===6);
    this.surface.setAttribute('aria-label',CELEBRATION_PREVIEW_NAMES[pose] ??
      'Drag or use left and right arrows to rotate. Home to reset.');
    if (this.celebrationPreview && this.drag) {
      if (this.surface.hasPointerCapture(this.drag.id)) this.surface.releasePointerCapture(this.drag.id);
      this.drag=null;
      this.surface.classList.remove('dragging');
    }
  }

  resetDragSurface() {
    const show=this.tab==='customization' && this.section!=='ball';
    this.locker = show;
    if (!show) {
      if (this.drag && this.surface.hasPointerCapture(this.drag.id)) this.surface.releasePointerCapture(this.drag.id);
      this.drag=null;
      this.surface.classList.remove('dragging');
      this.centerRotation();
    }
    this.surface.hidden = this.tab!=='customization';
    this.surface.tabIndex=show ? 0 : -1;
    this.surface.setAttribute('aria-label',show ? 'Drag or use left and right arrows to rotate. Home to reset.' : 'Ball preview');
    this.surface.classList.toggle('ball-focus',!show);
  }

  framing() {
    if (this.pair && this.tab==='play') return 'pair';
    if (this.opening) return 'opening';
    if (this.tab==='rewards') return 'shop';
    if (this.tab!=='customization') return 'play';
    if (this.section==='ball') return 'ball';
    if (this.celebrationPreview===6) return 'cold';
    if (this.celebrationPreview===5) return 'tidal';
    return this.closeup ? 'face' : 'athlete';
  }

  update(dt, snap = false) {
    const { damp, degToRad, lerp, smoothstep } = window.THREE.MathUtils;
    const mode=this.framing();
    if (mode!==this.mode) {
      this.mode=mode;
      this.fromPosition.copy(this.camera.position);
      this.fromTarget.copy(this.target);
      this.fromFov=this.camera.fov;
      this.elapsed=0;
    }
    this.elapsed=snap ? LOBBY_GLIDE_SECONDS : Math.min(this.elapsed+dt,LOBBY_GLIDE_SECONDS);
    const mobile=innerWidth<=700;
    const narrow=Math.max(0,.85-this.camera.aspect);
    const openingMix=mode==='opening' ? smoothstep(this.openingTime ?? 0,.12,1.55) : 0;
    const openingNear=Math.max(4.20,2.85/this.camera.aspect);
    const openingWide=Math.max(5.42,4.38/this.camera.aspect);
    const shopScreenX=mobile ? .46 : lerp(.68,.70,smoothstep(innerWidth,700,1000));
    const shopMobileRoom=mobile ? .82+Math.max(0,.52-this.camera.aspect)*7.8+1.16*(1-smoothstep(innerHeight,540,740)) : 0;
    const athleteScale=this.model.scale.y;
    const presets={
      pair:{x:0,y:1,z:.56,distance:Math.max(4.6,7/this.camera.aspect),rise:.45,fov:42,screenY:mobile ? .42 : .54,screenX:mobile ? .5 : .41},
      play:{x:mobile ? -1.58 : -.92,y:1.37,z:-.91,distance:5.66+narrow*3.4,rise:.17,fov:42},
      athlete:{x:0,y:1.40,z:0,distance:5.37,rise:.39,fov:42,screenX:mobile ? .75 : .69},
      cold:{x:0,y:COLD_HERO.aim*athleteScale,z:0,distance:COLD_HERO.distance*athleteScale,
        rise:(COLD_HERO.height-COLD_HERO.aim)*athleteScale,fov:COLD_HERO.fov,screenX:mobile ? .75 : .69},
      tidal:{x:0,y:.86,z:.89,distance:5.37,rise:2.17,fov:44,screenX:mobile ? .75 : .69},
      face:{x:0,y:2.13,z:0,distance:3.12,rise:.24,fov:39,screenX:mobile ? .75 : .69},
      ball:{x:this.room.heroX,y:1.07,z:-.70,distance:2.10+narrow*1.25+(mobile ? .70 : 0),rise:.54,fov:37,screenX:mobile ? .74 : .69},
      shop:{x:this.room.shopX,y:1.43,z:-1.62,distance:3.43+narrow*1.55+shopMobileRoom,rise:.39,fov:40,screenX:shopScreenX,screenY:mobile ? .275 : .53},
      opening:{x:this.room.shopX,y:1.32+openingMix*.17,z:1.10,distance:lerp(openingNear,openingWide,openingMix),rise:.45,fov:42,screenY:.44}
    };
    const {x,y,z,distance,rise,fov,screenX=.5,screenY=.5}=presets[mode];
    const frustum=distance*Math.tan(degToRad(fov/2));
    const truck=(screenX*2-1)*frustum*this.camera.aspect;
    const lift=(screenY*2-1)*frustum;
    this.nextPosition.set(x-truck,y+rise+lift,z+distance);
    this.nextTarget.set(x-truck,y+lift,z);
    const mix=smoothstep(this.elapsed,0,LOBBY_GLIDE_SECONDS);
    this.camera.position.lerpVectors(this.fromPosition,this.nextPosition,mix);
    this.target.lerpVectors(this.fromTarget,this.nextTarget,mix);
    let yawTarget=this.yawTarget;
    if (mode==='cold' || mode==='tidal') {
      const front=Math.atan2(this.camera.position.x-this.model.position.x,this.camera.position.z-this.model.position.z)+(mode==='tidal' ? .47 : 0);
      yawTarget=this.yaw+Math.atan2(Math.sin(front-this.yaw),Math.cos(front-this.yaw));
    }
    this.yaw = snap ? yawTarget : damp(this.yaw,yawTarget,13,dt);
    this.model.rotation.y=this.yaw;
    this.camera.lookAt(this.target);
    this.camera.fov=lerp(this.fromFov,fov,mix);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
}
