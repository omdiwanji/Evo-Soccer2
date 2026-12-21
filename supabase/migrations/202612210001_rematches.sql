alter table evo_private.rooms add column round_no integer not null default 0,
  add column host_vote boolean not null default false,
  add column guest_vote boolean not null default false;

create or replace function evo_private.evo_room(op text, invite text default '', seat uuid default null,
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
    delete from evo_private.rooms where expires<now() or (h_seen<stale and (guest is null or g_seen<stale));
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
      host_vote=false,guest_vote=false,h_ready=false,g_ready=false where code=invite and expires>now() and h_seen>=stale
      and arena is null and (guest is null or g_seen<stale) returning * into r;
    if not found then raise exception 'Room missing, full or already playing.'; end if;
    owner_seat := false;
  else
    select * into r from evo_private.rooms where (host=seat or guest=seat) and expires>now()
      for update;
    if not found then raise exception 'Room closed.'; end if;
    owner_seat := r.host=seat;
    if op='leave' or r.h_seen<stale or (r.guest is not null and r.g_seen<stale) then
      -- A departing or timed-out host passes the code to the live guest.
      if (op='leave' and owner_seat) or r.h_seen<stale then
        if r.guest is null or r.g_seen<stale or (op='leave' and not owner_seat) then
          delete from evo_private.rooms where code=r.code;
          return '{"closed":true}';
        end if;
        update evo_private.rooms set host=guest,h_seen=g_seen where code=r.code;
      end if;
      update evo_private.rooms set guest=null,g_seen=null,g_ready=false,h_ready=false,
        host_vote=false,guest_vote=false,arena=null,round_no=round_no+1,
        channel=gen_random_uuid() where code=r.code returning * into r;
      if r.host<>seat then return '{"closed":true}'; end if;
      owner_seat:=true;
    end if;
    if op in ('ready','cancel') then
      if r.arena is not null or not (r.h_ready and r.g_ready)
        or connected is distinct from r.channel or invite is distinct from r.round_no::text
        or pitch is null or pitch not in ('pro','neon','ocean','favela','ice','moss') then
        raise exception 'Wait for both players to connect.';
      end if;
      if owner_seat then r.host_vote:=op='ready'; else r.guest_vote:=op='ready'; end if;
      if r.host_vote and r.guest_vote then
        update evo_private.rooms set arena=pitch,round_no=round_no+1,host_vote=false,guest_vote=false,
          expires=now()+interval '30 minutes' where code=r.code returning * into r;
      else
        update evo_private.rooms set host_vote=r.host_vote,guest_vote=r.guest_vote
          where code=r.code returning * into r;
      end if;
    elsif op='finish' then
      if not owner_seat and invite=r.round_no::text and connected=r.channel then
        update evo_private.rooms set arena=null where code=r.code returning * into r;
      end if;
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
  return jsonb_build_object('round',r.round_no,'hostVote',r.host_vote,'guestVote',r.guest_vote,
    'paired',r.guest is not null,'code',r.code,'token',case when owner_seat then r.host else r.guest end,
    'role',case when owner_seat then 'host' else 'guest' end,'channel',r.channel,
    'ready',r.h_ready and r.g_ready,'arena',r.arena,'started',r.arena is not null);
end $$;
