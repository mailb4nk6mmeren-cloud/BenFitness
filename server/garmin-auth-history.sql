-- Additive, private, metadata-only audit. No token, key, payload, user or health values.
create schema benfitness_private;
revoke all on schema benfitness_private from public, anon, authenticated;
grant usage on schema benfitness_private to service_role;
create table benfitness_private.garmin_auth_history (
 at_utc timestamptz not null,
 stage text not null check(stage in ('probe','token')),
 auth_result text not null,
 relay_http integer check(relay_http between 100 and 599),
 upstream_http integer check(upstream_http between 100 and 599),
 upstream_ms integer check(upstream_ms between 0 and 60000),
 elapsed_ms integer check(elapsed_ms between 0 and 120000),
 worker_colo text check(worker_colo ~ '^[A-Z]{3}$'),
 upstream_ray text check(upstream_ray ~ '^[a-fA-F0-9]{16,32}(-[A-Z]{3})?$'),
 relay_ray text check(relay_ray ~ '^[a-fA-F0-9]{16,32}(-[A-Z]{3})?$'),
 retry_after_seconds integer check(retry_after_seconds>=0),
 relay_version text check(relay_version in ('3','4')),
 result text,
 captured_at timestamptz not null default now(),
 primary key(at_utc,stage)
);
alter table benfitness_private.garmin_auth_history enable row level security;
revoke all on table benfitness_private.garmin_auth_history from public, anon, authenticated;
grant select,insert,delete on table benfitness_private.garmin_auth_history to service_role;
create function benfitness_private.capture_auth_diagnostic(d jsonb) returns void language plpgsql security invoker set search_path='' as $f$
declare ts timestamptz;
begin
 if d is null or d->>'schema' is distinct from '1' or coalesce(d->>'stage','') not in ('probe','token') then return; end if;
 if coalesce(d->>'at_utc','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$' then return; end if;
 ts := (d->>'at_utc')::timestamptz;
 if ts < now()-interval '90 days' or ts > now()+interval '5 minutes' then return; end if;
 insert into benfitness_private.garmin_auth_history(at_utc,stage,auth_result,relay_http,upstream_http,upstream_ms,elapsed_ms,worker_colo,upstream_ray,relay_ray,retry_after_seconds,relay_version,result)
 values(ts,d->>'stage',
 case when d->>'auth_result' in ('success','upstream_error','network_error','invalid_token','key_rejected','rate_limit','blocked','relay_config','unexpected_response') then d->>'auth_result' else 'other' end,
 case when d->>'relay_http' ~ '^[1-5][0-9]{2}$' then (d->>'relay_http')::integer end,
 case when d->>'upstream_http' ~ '^[1-5][0-9]{2}$' then (d->>'upstream_http')::integer end,
 case when d->>'upstream_ms' ~ '^[0-9]{1,5}$' then least((d->>'upstream_ms')::integer,60000) end,
 case when d->>'elapsed_ms' ~ '^[0-9]{1,6}$' then least((d->>'elapsed_ms')::integer,120000) end,
 case when d->>'worker_colo' ~ '^[A-Z]{3}$' then d->>'worker_colo' end,
 case when d->>'upstream_ray' ~ '^[a-fA-F0-9]{16,32}(-[A-Z]{3})?$' then d->>'upstream_ray' end,
 case when d->>'relay_ray' ~ '^[a-fA-F0-9]{16,32}(-[A-Z]{3})?$' then d->>'relay_ray' end,
 case when d->>'retry_after_seconds' ~ '^[0-9]{1,10}$' then least((d->>'retry_after_seconds')::bigint,2147483647)::integer end,
 case when d->>'relay_version' in ('3','4') then d->>'relay_version' end,
 case when d->>'result' in ('upstream_response','transport_error','redirect_refused','probe_rejected','probe_timeout','relay_timeout','relay_config','probe_ok') then d->>'result' else 'other' end)
 on conflict (at_utc,stage) do nothing;
 delete from benfitness_private.garmin_auth_history where at_utc < now()-interval '90 days';
end $f$;
revoke all on function benfitness_private.capture_auth_diagnostic(jsonb) from public,anon,authenticated;
grant execute on function benfitness_private.capture_auth_diagnostic(jsonb) to service_role;
create function benfitness_private.on_garmin_auth_diagnostic() returns trigger language plpgsql security invoker set search_path='' as $f$
begin
 perform benfitness_private.capture_auth_diagnostic(new.last_auth_diagnostic);
 return new;
exception when others then
 -- Diagnostics must never block token persistence. No exception details or payloads.
 raise warning 'BenFitness auth history capture failed';
 return new;
end $f$;
revoke all on function benfitness_private.on_garmin_auth_diagnostic() from public,anon,authenticated;
grant execute on function benfitness_private.on_garmin_auth_diagnostic() to service_role;
-- Exercise real trigger and sanitizer using a temporary row, roll test changes back.
do $test$
declare d jsonb; n integer;
begin
 begin
 create temporary table bf_auth_history_fixture(last_auth_diagnostic jsonb) on commit drop;
 create trigger fixture_capture after update of last_auth_diagnostic on bf_auth_history_fixture for each row when (old.last_auth_diagnostic is distinct from new.last_auth_diagnostic) execute function benfitness_private.on_garmin_auth_diagnostic();
 insert into bf_auth_history_fixture values(null);
 d:=jsonb_build_object('schema',1,'stage','token','at_utc',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'auth_result','upstream_error','upstream_http',504,'worker_colo','DUB','upstream_ray','0123456789abcdef-DUB','relay_ray','not allowed','secret','fixture-only');
 update bf_auth_history_fixture set last_auth_diagnostic=d;
 update bf_auth_history_fixture set last_auth_diagnostic=d;
 select count(*) into n from benfitness_private.garmin_auth_history where at_utc=(d->>'at_utc')::timestamptz and upstream_http=504 and relay_ray is null;
 if n<>1 then raise exception 'Fixture capture/deduplication failed'; end if;
 raise exception using errcode='ZX001',message='Rollback synthetic fixture';
 exception when sqlstate 'ZX001' then null;
 end;
 if exists(select 1 from benfitness_private.garmin_auth_history) then raise exception 'Synthetic data not rolled back'; end if;
end $test$;
-- Seed only existing distinct snapshots; no fabricated past events.
select benfitness_private.capture_auth_diagnostic(last_auth_failure_diagnostic) from public.benfitness_garmin_token_state;
select benfitness_private.capture_auth_diagnostic(last_auth_diagnostic) from public.benfitness_garmin_token_state;
create trigger benfitness_auth_history_capture after update of last_auth_diagnostic on public.benfitness_garmin_token_state
 for each row when (old.last_auth_diagnostic is distinct from new.last_auth_diagnostic)
 execute function benfitness_private.on_garmin_auth_diagnostic();
