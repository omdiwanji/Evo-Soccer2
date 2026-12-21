import { randomBytes, randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { teamRooms } from './team-rooms.mjs';

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const ARENAS = new Set(['pro','neon','ocean','favela','ice','moss']);
const WAIT_LIMIT = 30 * 60_000;
const STREAM_GRACE = 12_000;
const MAX_BODY = 48 * 1024;
const MAX_ROOMS = 128;

class RoomError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(JSON.stringify(body));
}

async function readMessage(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw new RoomError(415, 'Expected a room message.');
  const parts=[];
  let bytes=0;
  for await (const part of req.iterator({destroyOnReturn:false})) {
    bytes+=part.length;
    if (bytes>MAX_BODY) {
      req.resume();
      throw new RoomError(413, 'Room message is too large.');
    }
    parts.push(part);
  }
  try {
    const message=JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (message && typeof message==='object' && !Array.isArray(message)) return message;
  } catch { /* Send the same error for invalid JSON and unsupported message shapes. */ }
  throw new RoomError(400, 'Invalid room message.');
}

export function privateRooms(server) {
  const teams=teamRooms(server);
  const rooms=new Map(), members=new Map();

  function inviteOrigin(req) {
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host ?? '')) return;
    if (['127.0.0.1','::1'].includes(server.address().address)) return;
    const adapters=Object.entries(networkInterfaces()).sort(([a],[b])=>
      Number(/virtual|hyper-v|vethernet|vpn|docker|wsl|loopback/i.test(a))-Number(/virtual|hyper-v|vethernet|vpn|docker|wsl|loopback/i.test(b)));
    const address=adapters.flatMap(([,interfaces])=>interfaces).find(item=>item.family==='IPv4' && !item.internal &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address))?.address;
    if (address) return `http://${address}:${req.socket.localPort}`;
  }

  function send(member, type, data) {
    const stream=member?.stream;
    if (stream && !stream.destroyed && !stream.writableEnded) {
      if (stream.writableLength>MAX_BODY*4) stream.destroy();
      else stream.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  }

  function info(room, member) {
    return {code:room.code, role:member.role, round:room.round, paired:!!room.guest,
      hostVote:!!room.host.vote,guestVote:!!room.guest?.vote, ready:Boolean(room.host.stream && room.guest?.stream), started:room.started, arena:room.arena};
  }

  function announce(room) {
    for (const member of [room.host,room.guest]) if (member) send(member,'room',info(room,member));
  }

  function disconnect(member) {
    members.delete(member.token);
    const stream=member.stream;
    member.stream=null;
    stream?.end();
  }

  function leave(member, reason) {
    const {room}=member;
    if (!members.has(member.token)) return;
    const survivor=member===room.host ? room.guest : room.host;
    disconnect(member);
    if (!survivor) { rooms.delete(room.code); return; }
    survivor.role='host';
    survivor.vote=false;
    Object.assign(room,{host:survivor,guest:null,started:false,arena:null,latest:null,round:room.round+1});
    announce(room);
  }

  function seat(room, role) {
    const member={token:randomBytes(24).toString('hex'), role, room, stream:null, lastSeen:Date.now(), lastRelay:0};
    members.set(member.token,member);
    room[role]=member;
    return member;
  }

  function openStream(req,res,url) {
    const member=members.get(url.searchParams.get('token'));
    // A 204 stops EventSource from retrying an expired session.
    if (!member) { res.writeHead(204).end(); return; }
    const old=member.stream;
    member.stream=res;
    old?.end();
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform', 'X-Accel-Buffering':'no'});
    res.flushHeaders();
    res.write('retry: 1000\n\n');
    announce(member.room);
    if (member.role==='guest' && member.room.latest) send(member,'frame',member.room.latest);
    res.on('close',()=>{
      if (member.stream!==res) return;
      member.stream=null;
      member.lastSeen=Date.now();
      announce(member.room);
    });
  }

  const sweep=setInterval(()=>{
    const now=Date.now();
    for (const member of members.values()) {
      if (!member.stream && now-member.lastSeen>STREAM_GRACE) leave(member,member.role==='host' ? 'The host disconnected.' : 'The opponent disconnected.');
      else if (member.stream && !member.room.started && now-member.room.created>WAIT_LIMIT) leave(member,'This room expired. Create a new room to play.');
      else if (member.stream?.writableLength===0) member.stream.write(': keepalive\n\n');
    }
  },2_500).unref();
  server.on('close',()=>clearInterval(sweep));

  return async function handleRooms(req,res,url) {
    try {
      if(req.method==='GET' && url.pathname==='/api/private/team/events') return teams.events(req,res,url);
      if(req.method==='POST' && url.pathname==='/api/private/team'){
        const result=teams.call(await readMessage(req));
        if(!result) return res.writeHead(204).end();
        return json(res,200,{...result,inviteOrigin:inviteOrigin(req)});
      }
      if (req.method==='GET' && url.pathname==='/api/private/events') { openStream(req,res,url); return; }
      if (req.method!=='POST' || url.pathname!=='/api/private') throw new RoomError(404,'Room endpoint unavailable.');
      const {action,token,code,arena,data}=await readMessage(req);
      if (action==='create') {
        if (rooms.size>=MAX_ROOMS) throw new RoomError(503,'All rooms are busy. Try again shortly.');
        let code;
        do { code=Array.from({length:6},()=>ALPHABET[randomInt(ALPHABET.length)]).join(''); } while (rooms.has(code));
        const room={code,created:Date.now(),round:0,started:false,arena:null};
        rooms.set(code,room);
        const member=seat(room,'host');
        json(res,201,{...info(room,member),token:member.token,inviteOrigin:inviteOrigin(req)});
        return;
      }
      if (action==='join') {
        if (typeof code!=='string' || !/^[A-Z2-9]{6}$/.test(code)) throw new RoomError(400,'Enter a six-character room code.');
        const room=rooms.get(code);
        if (!room) throw new RoomError(404,'Room not found. Check the code with the host.');
        if (room.guest || room.started) throw new RoomError(409,'This room is full or already playing.');
        const member=seat(room,'guest');
        json(res,200,{...info(room,member),token:member.token});
        return;
      }

      const member=members.get(token);
      if (!member) throw new RoomError(404,'Your room is closed.');
      const {room,role}=member;
      if (action==='leave') leave(member,role==='host' ? 'The host left the room.' : 'The opponent left the room.');
      else if (action==='ready'||action==='cancel') {
        if (room.started || !room.host.stream || !room.guest?.stream || code!==String(room.round))
          throw new RoomError(409,'Wait for both players to connect.');
        if (!ARENAS.has(arena)) throw new RoomError(400,'Choose a valid arena.');
        member.vote=action==='ready';
        if (room.host.vote && room.guest.vote) {
          room.host.vote=room.guest.vote=false;
          Object.assign(room,{started:true,arena,round:room.round+1,created:Date.now()});
        }
        announce(room);
      } else if (action==='finish') {
        if (role!=='guest'||code!==String(room.round)) throw new RoomError(403,'Invalid round.');
        Object.assign(room,{started:false,arena:null,latest:null});
        announce(room);
      } else if (action==='look') {
        if (!room.started && data && typeof data==='object') send(role==='host'?room.guest:room.host,'look',data);
      } else if (action==='input' || action==='frame') {
        const expected=action==='frame' ? 'host' : 'guest';
        if (!room.started || role!==expected) throw new RoomError(403,'This seat cannot send that update.');
        if (!data || typeof data!=='object' || Array.isArray(data)) throw new RoomError(400,'Invalid match update.');
        const now=Date.now();
        if (now-member.lastRelay<7) throw new RoomError(429,'Too many match updates.');
        member.lastRelay=now;
        if (action==='frame') room.latest=data;
        send(role==='host' ? room.guest : room.host,action,data);
      } else throw new RoomError(400,'Unknown room action.');
      res.writeHead(204,{'Cache-Control':'no-store'}).end();
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      json(res,error.status ?? 500,{error:error.status ? error.message : 'The room server could not complete the request.'});
    }
  };
}
