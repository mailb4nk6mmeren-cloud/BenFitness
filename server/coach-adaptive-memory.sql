-- Existing owner-only RLS and service-role writes remain unchanged.
-- No default, no backfill, no new grants or public endpoint.
alter table public.benfitness_coach_reports add column adaptive_snapshot jsonb;
alter table public.benfitness_coach_reports add constraint benfitness_coach_adaptive_snapshot_shape check (
 adaptive_snapshot is null or (
 kind in ('day','morning') and status='completed'
 and jsonb_typeof(adaptive_snapshot)='object'
 and adaptive_snapshot->>'v'='1'
 and adaptive_snapshot->>'source'='cloud'
 and octet_length(adaptive_snapshot::text)<=8192
 )
);
