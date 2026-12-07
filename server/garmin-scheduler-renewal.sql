do $repair$
declare c text; old_guard constant text := 'and (s.retry_at is null or s.retry_at<=now());';
 new_guard constant text := 'and (s.retry_at is null or s.retry_at<=now() or (s.ciphertext is not null and s.expires_at>now()+interval ''5 minutes'' and s.error_kind in (''upstream_error'',''network_error'',''invalid_token'') and coalesce(s.retry_seconds,0)=0));';
begin
 select command into strict c from cron.job where jobid=1 and jobname='benfitness_garmin_sync' and active=true;
 if position(old_guard in c)=0 or (length(c)-length(replace(c,old_guard,'')))<>length(old_guard) then raise exception 'Unexpected scheduler source; no change'; end if;
 perform cron.alter_job(1,command:=replace(c,old_guard,new_guard));
end $repair$;