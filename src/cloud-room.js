// Public browser credential. Room ownership requires a separate, per-seat token.
window.EVO_SUPABASE=Object.freeze({
  url:'https://rkbriylznhtcifsndjvn.supabase.co',
  key:'sb_publishable_MsnI7C7P12q6cW1lLqLweQ_yQvW-PfP'
});

class CloudRoom extends EventTarget {
  static async request(config,action,body,session) {
    if (action==='look'||action==='frame'||action==='input') {
      const link=session.link;
      if (!link?.online) throw Error('Offline');
      const status=await link.channel.send({type:'broadcast',event:action,payload:body.data});
      if(status!=='ok') throw Error('Update failed');
      return;
    }
    const response=await fetch(config.url+'/rest/v1/rpc/evo_room',{
      method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(8000),keepalive:action==='leave',
      body:JSON.stringify({op:action,invite:body.code,seat:session?.token,pitch:body.arena,
        connected:session?.link?.online ? session.link.topic : null})
    });
    const result=await response.json();
    if(!response.ok) {
      const error=Error(result.code==='P0001'?result.message:'Room service unavailable.');
      error.closed=result.code==='P0001';
      throw error;
    }
    return result;
  }

  constructor(session,config) {
    super();
    session.link=this;
    this.session=session;
    this.config=config;
    this.init();
  }

  emit(type,data) {
    if(!this.done) this.dispatchEvent(new MessageEvent(type,{data:JSON.stringify(data)}));
  }

  async init() {
    try {
      const {RealtimeClient}=await import('https://esm.sh/@supabase/realtime-js@2.121.0?bundle');
      if(this.done) return;
      this.client=new RealtimeClient(this.config.url.replace('https:', 'wss:')+'/realtime/v1',
        {params:{apikey:this.config.key}});
      this.subscribe(this.session.channel);
      this.sync();
    } catch { this.emit('closed',{message:'Could not load multiplayer. Try again.'}); }
  }

  subscribe(topic) {
    this.online=false;
    this.topic=topic;
    const previous=this.channel;
    const channel=this.channel=this.client.channel('evo:'+topic);
    if(previous) this.client.removeChannel(previous);
    for(const event of ['look','input','frame']) channel.on('broadcast',{event},({payload})=>{
      if(this.channel===channel && payload && typeof payload==='object') this.emit(event,payload);
    });
    channel.subscribe(status=>{
      if(this.channel!==channel || this.done) return;
      this.online=status==='SUBSCRIBED';
      if(!this.online) this.onerror?.();
    });
  }

  async sync() {
    let delay=1200;
    try {
      const room=await CloudRoom.request(this.config,'sync',{},this.session);
      if(this.done) return;
      if(room.closed) return this.emit('closed',{message:'Opponent disconnected.'});
      if(room.channel!==this.topic) this.subscribe(room.channel);
      if(this.online) this.onopen?.();
      if(room.started) delay=2200;
      const state=JSON.stringify(room);
      if(state!==this.last) this.emit('room',room);
      this.last=state;
    } catch(error) {
      if(this.done) return;
      if(error.closed) return this.emit('closed',{message:error.message});
      this.onerror?.();
    }
    if(!this.done) this.timer=setTimeout(()=>this.sync(),delay);
  }

  close() {
    this.done=true;
    this.online=false;
    clearTimeout(this.timer);
    this.client?.disconnect();
  }
}
