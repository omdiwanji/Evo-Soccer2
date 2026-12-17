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
  assert.equal((await send('start',{token:host.token,arena:'neon'})).status,409);
  const guest=await (await send('join',{code:host.code})).json();
  assert.equal(guest.role,'guest');
  assert.notEqual(guest.token,host.token);
  assert.equal((await send('join',{code:host.code})).status,409);
  const guestNext=await stream(guest.token);
  assert.equal((await hostNext('room',data=>data.ready)).code,host.code);
  assert.equal((await send('start',{token:guest.token,arena:'neon'})).status,403);
  assert.equal((await send('start',{token:host.token,arena:'neon'})).status,204);
  assert.equal((await guestNext('room',data=>data.started)).arena,'neon');
  const input={keys:[1,0,0,0,0,0,0,0]};
  assert.equal((await send('input',{token:guest.token,data:input})).status,204);
  assert.deepEqual(await hostNext('input'),input);
  const frame={n:1,pose:[]};
  assert.equal((await send('frame',{token:guest.token,data:frame})).status,403);
  assert.equal((await send('frame',{token:host.token,data:frame})).status,204);
  assert.deepEqual(await guestNext('frame'),frame);
  assert.equal((await send('leave',{token:guest.token})).status,204);
  assert.equal((await hostNext('closed')).message,'The opponent left the room.');
  assert.equal((await send('join',{code:host.code})).status,404);
});
