-- Separate protocol so existing two-seat rooms can finish on the old client.
create table evo_private.matches (
 code text primary key, capacity int check(capacity in (2,4)), channel uuid default gen_random_uuid(),
 fill boolean default false, round_no int default 0, arena text, lineup jsonb, result jsonb,
 expires timestamptz default now()+interval '30 minutes'
);
create table evo_private.seats (
 token uuid primary key default gen_random_uuid(), id uuid unique default gen_random_uuid(),
 code text references evo_private.matches on delete cascade, slot int not null,
 joined timestamptz default clock_timestamp(), seen timestamptz default now(),
 ready boolean default false, online boolean default false, outfit jsonb default '{}',
 unique(code,slot)
);
alter table evo_private.matches enable row level security;
alter table evo_private.seats enable row level security;
revoke all on evo_private.matches,evo_private.seats from public,anon,authenticated;

create function evo_private.team_room(op text,seat uuid,invite text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r evo_private.matches; me evo_private.seats; leader uuid; target int; roster jsonb;
 stale timestamptz:=now()-interval '18 seconds'; removed int; c text;
begin
 if length(payload::text)>12000 then raise exception 'Message too large.'; end if;
 if op='create' then
   perform pg_advisory_xact_lock(721934);
   delete from evo_private.matches m where expires<now() or not exists
     (select 1 from evo_private.seats s where s.code=m.code and s.seen>=stale);
   if (select count(*) from evo_private.matches)>=128 then raise exception 'Rooms busy.'; end if;
   loop
     select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ',1+get_byte(uuid_send(gen_random_uuid()),0)%32,1),'') into c from generate_series(1,6);
     insert into evo_private.matches(code,capacity) values(c,case when payload->>'size'='4' then 4 else 2 end)
       on conflict do nothing returning * into r;
     exit when found;
   end loop;
 else
   if op='join' then c:=invite; else select code into c from evo_private.seats where token=seat; end if;
   select * into r from evo_private.matches where code=c and expires>now() for update;
   if not found then raise exception 'Room closed.'; end if;
 end if;
 delete from evo_private.seats where code=c and (seen<stale or (op='leave' and token=seat));
 get diagnostics removed=row_count;
 if removed>0 then
   update evo_private.seats set ready=false where code=c;
   update evo_private.matches set channel=gen_random_uuid() where code=c returning * into r;
 end if;
 if op='leave' or (op='join' and not exists(select 1 from evo_private.seats where code=c)) then
   delete from evo_private.matches where code=c and not exists(select 1 from evo_private.seats where code=c);
   return '{"closed":true}';
 end if;
 if op in ('create','join') then
   if r.arena is not null then raise exception 'Match in progress.'; end if;
   select i into target from generate_series(0,r.capacity-1) i where not exists
     (select 1 from evo_private.seats where code=c and slot=i) order by i limit 1;
   if target is null then raise exception 'Room full.'; end if;
   insert into evo_private.seats(code,slot) values(c,target) returning * into me;
   update evo_private.seats set ready=false where code=c;
 else
   select * into me from evo_private.seats where token=seat and code=c;
   if not found then return '{"closed":true}'; end if;
 end if;
 select id into leader from evo_private.seats where code=c order by joined,id limit 1;
 update evo_private.seats set seen=now(),
   online=case when op='sync' then coalesce(payload->>'channel'=r.channel::text,false) else online end,
   outfit=case when r.arena is null and jsonb_typeof(payload->'outfit')='object'
     and length((payload->'outfit')::text)<1800 then payload->'outfit' else outfit end where token=me.token;
 if op in ('team','fill','ready','cancel','finish') and (payload->>'round') is distinct from r.round_no::text then
   raise exception 'Round changed.';
 end if;
 if op='finish' then
   if leader<>me.id then raise exception 'Host only.'; end if;
   if r.arena is not null and jsonb_typeof(payload->'result')='object' then
     update evo_private.matches set arena=null,result=payload->'result' where code=c returning * into r;
   end if;
 elsif op in ('team','fill','ready','cancel') then
   if r.arena is not null then raise exception 'Match in progress.'; end if;
   if op='team' then
     select i into target from generate_series(0,r.capacity-1) i where i%2=(payload->>'side')::int
       and not exists(select 1 from evo_private.seats where code=c and slot=i) order by i limit 1;
     if target is null or me.ready then raise exception 'No open seat or already ready.'; end if;
     update evo_private.seats set slot=target where token=seat;
   elsif op='fill' then
     if leader<>me.id or r.capacity<>4 then raise exception 'Host only.'; end if;
     update evo_private.matches set fill=coalesce((payload->>'fill')::boolean,false) where code=c returning * into r;
   else
     update evo_private.seats set ready=(op='ready') where token=seat;
   end if;
   if op in ('team','fill') then update evo_private.seats set ready=false where code=c; end if;
 end if;
 select jsonb_agg(jsonb_build_object('id',id,'slot',slot,'ready',ready,'online',online,'outfit',outfit) order by slot)
   into roster from evo_private.seats where code=c;
 if op='ready' and jsonb_array_length(roster)>=2 and (r.fill or jsonb_array_length(roster)=r.capacity)
    and not exists(select 1 from evo_private.seats where code=c and not (ready and online)) then
   if coalesce(payload->>'arena','') not in ('pro','neon','ocean','favela','ice','moss') then raise exception 'Invalid arena.'; end if;
   update evo_private.matches set round_no=round_no+1,lineup=roster,arena=payload->>'arena',
     result=null,expires=now()+interval '30 minutes' where code=c returning * into r;
   update evo_private.seats set ready=false where code=c;
 end if;
 return jsonb_build_object('code',c,'token',me.token,'id',me.id,'leader',leader,'size',r.capacity,
   'channel',r.channel,'fill',r.fill,'round',r.round_no,'arena',r.arena,'members',roster,
   'lineup',case when r.arena is not null then r.lineup end,'result',r.result);
end $$;
create function public.team_room(op text,seat uuid default null,invite text default '',payload jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select evo_private.team_room(op,seat,invite,payload)
$$;
revoke all on function public.team_room(text,uuid,text,jsonb),evo_private.team_room(text,uuid,text,jsonb) from public;
grant execute on function public.team_room(text,uuid,text,jsonb),evo_private.team_room(text,uuid,text,jsonb) to anon,authenticated;
