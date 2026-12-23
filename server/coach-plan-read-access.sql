-- The owner-filtered AI coach uses the private server role to read the current plan.
-- No changes to RLS or client role privileges.
grant select on table public.benfitness_plan_versions to service_role;
