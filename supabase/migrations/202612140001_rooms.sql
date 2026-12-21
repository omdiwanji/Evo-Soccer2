create schema if not exists evo_private;
create table evo_private.rooms (
  code text primary key,
  host uuid unique default gen_random_uuid(),
  guest uuid unique,
  channel uuid default gen_random_uuid(),
  h_seen timestamptz default now(), g_seen timestamptz,
  h_ready boolean default false, g_ready boolean default false,
  arena text,
  expires timestamptz default now()+interval '30 minutes'
);
alter table evo_private.rooms enable row level security;
revoke all on evo_private.rooms from public, anon, authenticated;

create function evo_private.evo_room(op text, invite text default '', seat uuid default null,
  pitch text default null, connected uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  r evo_private.rooms;
  owner_seat boolean;
  stale timestamptz := now()-interval '25 seconds';
  alphabet text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
begin
  if op='create' then
    perform pg_advisory_xact_lock(721933);
    delete from evo_private.rooms where expires<now() or h_seen<stale;
    if (select count(*) from evo_private.rooms)>=128 then
      raise exception 'Rooms busy. Try again shortly.';
    end if;
    loop
      select string_agg(substr(alphabet,1+(get_byte(uuid_send(gen_random_uuid()),0)%32),1),'')
        into invite from generate_series(1,6);
      insert into evo_private.rooms(code) values(invite) on conflict do nothing returning * into r;
      exit when found;
    end loop;
    owner_seat := true;
  elsif op='join' then
    update evo_private.rooms set guest=gen_random_uuid(),g_seen=now(),channel=gen_random_uuid(),
      h_ready=false,g_ready=false where code=invite and expires>now() and h_seen>=stale
      and arena is null and (guest is null or g_seen<stale) returning * into r;
    if not found then raise exception 'Room missing, full or already playing.'; end if;
    owner_seat := false;
  else
    select * into r from evo_private.rooms where (host=seat or guest=seat) and expires>now()
      and h_seen>=stale for update;
    if not found then raise exception 'Room closed.'; end if;
    owner_seat := r.host=seat;
    if op='leave' or (r.guest is not null and r.g_seen<stale) then
      if (op='leave' and owner_seat) or r.arena is not null then
        delete from evo_private.rooms where code=r.code;
        return '{"closed":true}';
      end if;
      update evo_private.rooms set guest=null,g_seen=null,g_ready=false,h_ready=false,
        channel=gen_random_uuid() where code=r.code returning * into r;
      if not owner_seat then return '{"closed":true}'; end if;
    end if;
    if op='start' then
      if not owner_seat or r.arena is not null or not (r.h_ready and r.g_ready)
        or connected is distinct from r.channel or pitch is null
        or pitch not in ('pro','neon','ocean','favela','ice','moss') then
        raise exception 'Wait for both players to connect.';
      end if;
      update evo_private.rooms set arena=pitch,expires=now()+interval '30 minutes'
        where code=r.code returning * into r;
    elsif op='sync' then
      if owner_seat then
        update evo_private.rooms set h_seen=now(),h_ready=connected is not distinct from channel
          where host=seat returning * into r;
      else
        update evo_private.rooms set g_seen=now(),g_ready=connected is not distinct from channel
          where guest=seat returning * into r;
      end if;
    else raise exception 'Unknown room action.';
    end if;
  end if;
  return jsonb_build_object('code',r.code,'token',case when owner_seat then r.host else r.guest end,
    'role',case when owner_seat then 'host' else 'guest' end,'channel',r.channel,
    'ready',r.h_ready and r.g_ready,'arena',r.arena,'started',r.arena is not null);
end $$;
revoke all on function evo_private.evo_room(text,text,uuid,text,uuid) from public;
grant execute on function evo_private.evo_room(text,text,uuid,text,uuid) to anon, authenticated;

-- Only the invoker wrapper is exposed through PostgREST.
grant usage on schema evo_private to anon, authenticated;
create function public.evo_room(op text, invite text default '', seat uuid default null,
  pitch text default null, connected uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
  select evo_private.evo_room(op,invite,seat,pitch,connected)
$$;
revoke all on function public.evo_room(text,text,uuid,text,uuid) from public;
grant execute on function public.evo_room(text,text,uuid,text,uuid) to anon, authenticated;
