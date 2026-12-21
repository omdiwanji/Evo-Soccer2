import {randomUUID, randomInt} from 'node:crypto';

// LAN equivalent of the team_room RPC. All seat changes run synchronously.
export function teamRooms(server) {
  const rooms=new Map(), seats=new Map();
  const fail=message=>{throw Object.assign(Error(message),{status:409});};
  const reset=r=>r.members.forEach(m=>m.ready=false);
  function remove(m) {
    const r=m.room;
    seats.delete(m.token);
    r.members.splice(r.members.indexOf(m),1);
    m.stream?.end();
    reset(r);
    if(!r.members.length) rooms.delete(r.code);
  }
  const sweep=setInterval(()=>{
    for(const m of seats.values()) if(Date.now()-m.seen>18000 || Date.now()>m.room.expires) remove(m);
  },3000).unref();
  server.on('close',()=>clearInterval(sweep));
  function events(req,res,url) {
    const m=seats.get(url.searchParams.get('token'));
    if(!m) return res.writeHead(204).end();
    m.stream?.end();
    m.stream=res;
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
    res.write('retry: 1000\n\n');
    res.on('close',()=>{if(m.stream===res)m.stream=null;});
  }
  function call({action,token,code,data={}}) {
    let me=seats.get(token),r=me?.room;
    if(action==='create'||action==='join'){
      if(action==='create'){
        if(rooms.size>=128)fail('Rooms busy.');
        do{code=Array.from({length:6},()=>'23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[randomInt(32)]).join('');}while(rooms.has(code));
        r={code,size:data.size===4?4:2,fill:false,round:0,arena:null,members:[],expires:Date.now()+1800000};
        rooms.set(code,r);
      }else r=rooms.get(code);
      if(!r||r.arena||r.members.length>=r.size)fail('Room missing, full or already playing.');
      let slot=0;
      while(r.members.some(m=>m.slot===slot))slot++;
      me={token:randomUUID(),id:randomUUID(),room:r,slot,online:false};
      seats.set(me.token,me);
      r.members.push(me);
      reset(r);
    }
    if(!me)return {closed:true};
    const host=r.members[0];
    me.seen=Date.now();
    if(action==='leave'){remove(me);return {closed:true};}
    if(!r.arena && data.outfit && JSON.stringify(data.outfit).length<1800)me.outfit=data.outfit;
    if(action==='sync')me.online=!!me.stream;
    if(['frame','input'].includes(action)){
      if(!r.arena || data.round!==r.round || (host===me)!==(action==='frame'))fail('Invalid relay.');
      const message='event: '+action+'\ndata: '+JSON.stringify({...data,id:me.id})+'\n\n';
      for(const m of r.members)if(m!==me && m.stream?.writableLength<196608)m.stream.write(message);
      return;
    }
    const roster=()=>r.members.map(({id,slot,online,ready,outfit})=>({id,slot,online,ready,outfit}));
    if(!['create','join','sync'].includes(action)){
      if(data.round!==r.round)fail('Round changed.');
      if(action==='finish' && host===me && r.arena){
        r.result=data.result;r.arena=r.lineup=null;
      }else if(r.arena)fail('Match in progress.');
      else if(action==='fill' && host===me && r.size===4){r.fill=data.fill===true;reset(r);}
      else if(action==='team'&&!me.ready){
        const slot=[0,1,2,3].find(i=>i<r.size && i%2===data.side && !r.members.some(m=>m.slot===i));
        if(slot==null)fail('Team full.');
        me.slot=slot;reset(r);
      }else if(['ready','cancel'].includes(action)){
        if(!['pro','ocean','neon','ice','moss','favela'].includes(data.arena))fail('Invalid arena.');
        me.ready=action==='ready';
        if(r.members.length>=2 && (r.fill||r.members.length===r.size)&&r.members.every(m=>m.ready&&m.online)){
          r.lineup=roster();r.round++;r.arena=data.arena;r.result=null;r.expires=Date.now()+1800000;reset(r);
        }
      }else fail('Invalid room action.');
    }
    return {code:r.code,id:me.id,token:me.token,leader:host.id,size:r.size,fill:r.fill,round:r.round,
      arena:r.arena,members:roster(),lineup:r.lineup,result:r.result};
  }
  return {call,events};
}
