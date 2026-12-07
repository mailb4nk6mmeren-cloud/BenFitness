alter table public.benfitness_garmin_token_state
 add column if not exists last_auth_diagnostic jsonb,
 add column if not exists last_auth_failure_diagnostic jsonb;
alter table public.benfitness_garmin_token_state
 add constraint benfitness_auth_diagnostic_bounded check (last_auth_diagnostic is null or (jsonb_typeof(last_auth_diagnostic)='object' and octet_length(last_auth_diagnostic::text)<=3000)),
 add constraint benfitness_auth_failure_diagnostic_bounded check (last_auth_failure_diagnostic is null or (jsonb_typeof(last_auth_failure_diagnostic)='object' and octet_length(last_auth_failure_diagnostic::text)<=3000));