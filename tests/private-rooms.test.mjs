import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { privateRooms } from '../private-rooms.mjs';

test('two private seats join by code, then exchange input and frames until a player leaves',async t=>{
  const server=http.createServer((req,res)=>rooms(req,res,new URL(req.url,'http://localhost')));
  const rooms=privateRooms(server);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base=`http://127.0.0.1:${server.address().port}`;
  const sessions=new AbortController();
  t.after(async()=>{
    sessions.abort();
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  });
  const send=(action,data={})=>fetch(`${base}/api/private`,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})
  });
  async function stream(token) {
    const response=await fetch(`${base}/api/private/events?token=${token}`,{signal:sessions.signal});
    const read=response.body.getReader(), decoder=new TextDecoder();
    let pending='';
    return async function expect(type,predicate=()=>true) {
      while (true) {
        const split=pending.indexOf('\n\n');
        if (split<0) {
          const {value,done}=await read.read();
          if (done) throw Error(`Disconnected before ${type}`);
          pending+=decoder.decode(value,{stream:true});
          continue;
        }
        const event=pending.slice(0,split);
        pending=pending.slice(split+2);
        if (!event.startsWith(`event: ${type}\n`)) continue;
        const data=JSON.parse(event.slice(event.indexOf('data: ')+6));
        if (predicate(data)) return data;
      }
    };
  }

  assert.equal((await send('join',{code:'BAD'})).status,400);
  const host=await (await send('create')).json();
  assert.match(host.code,/^[A-Z2-9]{6}$/);
  assert.equal(host.role,'host');
  const hostNext=await stream(host.token);
  assert.equal((await hostNext('room')).ready,false);
  assert.equal((await send('ready',{token:host.token,code:'0',arena:'neon'})).status,409);
  const guest=await (await send('join',{code:host.code})).json();
  assert.equal(guest.role,'guest');
  assert.notEqual(guest.token,host.token);
  assert.equal((await send('join',{code:host.code})).status,409);
  const guestNext=await stream(guest.token);
  assert.equal((await hostNext('room',data=>data.ready)).code,host.code);
  const vote=(seat,round,action='ready')=>send(action,{token:seat.token,code:String(round),arena:'neon'});
  assert.equal((await vote(guest,0)).status,204);
  assert.equal((await hostNext('room',data=>data.guestVote)).started,false);
  await vote(guest,0,'cancel');
  await hostNext('room',data=>!data.guestVote);
  await vote(guest,0);
  assert.equal((await vote(host,0)).status,204);
  assert.equal((await guestNext('room',data=>data.started)).arena,'neon');
  const input={keys:[1,0,0,0,0,0,0,0]};
  assert.equal((await send('input',{token:guest.token,data:input})).status,204);
  assert.deepEqual(await hostNext('input'),input);
  const frame={n:1,pose:[]};
  assert.equal((await send('frame',{token:guest.token,data:frame})).status,403);
  assert.equal((await send('frame',{token:host.token,data:frame})).status,204);
  assert.deepEqual(await guestNext('frame'),frame);
  assert.equal((await vote(guest,1,'finish')).status,204);
  const lobby=await hostNext('room',data=>data.round===1&&!data.started);
  assert.ok(!lobby.guestVote&&!lobby.hostVote);
  assert.equal((await vote(host,0)).status,409);
  await send('look',{token:guest.token,data:{look:{number:25}}});
  assert.equal((await hostNext('look')).look.number,25);
  await vote(host,1);
  await vote(guest,1);
  assert.equal((await guestNext('room',data=>data.round===2)).started,true);
  await vote(guest,2,'finish');
  await send('leave',{token:host.token});
  const promoted=await guestNext('room',data=>data.role==='host');
  assert.equal(promoted.code,host.code);
  assert.equal(promoted.paired,false);
  const replacement=await (await send('join',{code:host.code})).json();
  assert.equal(replacement.role,'guest');
  await send('leave',{token:replacement.token});
  await send('leave',{token:guest.token});
  assert.equal((await send('join',{code:host.code})).status,404);
});

test('team rooms preserve occupied seats across host transfer and AI rematches',async t=>{
  const {teamRooms}=await import('../team-rooms.mjs');
  const server=http.createServer();
  const {call,events}=teamRooms(server);
  t.after(()=>server.emit('close'));
  const h=call({action:'create',data:{size:4}});
  const join=()=>call({action:'join',code:h.code});
  const b=join(), c=join(), d=join();
  assert.throws(join,/full/);
  const send=(m,action,data={})=>call({token:m.token,action,data:{round:m.round,arena:'pro',...data}});
  assert.throws(()=>send(b,'fill',{fill:true}),/Invalid/);
  assert.throws(()=>send(h,'team',{side:1}),/full/);
  for(const m of [h,b,c,d]){
    const stream=new http.ServerResponse({method:'GET'});
    // The HTTP adapter is tested separately. Mark presence using the SSE handler.
    stream.write=()=>true;
    stream.end=()=>{};
    events(null,stream,new URL('http://localhost/?token='+m.token));
    send(m,'sync');
  }
  let r;
  for(const m of [h,b,c,d]) r=send(m,'ready');
  assert.equal(r.lineup.length,4);
  send(h,'leave');
  r=send(b,'sync');
  assert.equal(r.leader,b.id);
  assert.equal(r.members.length,3);
  assert.equal(r.arena,'pro');
  r=send(r,'finish',{result:{score:[1,0]}});
  send(r,'fill',{fill:true});
  assert.equal(send(r,'team',{side:0}).members[0].slot,0);
  for(const m of [b,c,d])r=send(send(m,'sync'),'ready');
  assert.equal(r.round,2);
  assert.equal(r.lineup.length,3);
});
