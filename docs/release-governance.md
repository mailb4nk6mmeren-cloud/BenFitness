# BenFitness release governance — validation stage
This independent change improves the CI stage for future releases. It does not activate a deployment job, publish the pending coach changes, grant credentials, or replace a blocked action with another route.

## Phase 1: automated validation
- Run browser and deterministic suites on development pushes and pull requests targeting main or a development branch, including stacked PRs.
- Discover top-level tests/*.mjs except the browser smoke entry (run separately); require at least the existing 17 suites.
- Use read-only workflow permissions and do not persist checkout credentials.
- No Supabase access token, service-role key, Garmin token, live health data or paid AI calls are needed for validation. Never include private data or production source backups in public CI logs or artifacts.
- Record the tested commit and result in the job summary. A green check is not deployment authorization.

## Phase 2: independent release review (not implemented)
Review the exact combined commit, security boundaries, functional test results and semantic coaching quality. Establish the reason for any outstanding production-action restriction with the responsible support or administrator; do not treat a green build or alternative CI system as resolution. Require documented approval by an authorized independent reviewer before enabling any production workflow. Record an immutable revision, test evidence, rollback inventory and expected post-release checks. The currently blocked coach release remains on hold.

## Phase 3: future CD (not implemented)
Supabase supports CI/CD. A future production workflow should use a protected production environment, restricted branches, independent required reviewers and environment-scoped credentials only after release authority is verified. Never add deploy secrets to pull-request jobs. Keep private source/configuration outside this public repository; verify exactly what can safely be versioned. Test against a non-production environment with synthetic data before any production change. Preserve authentication and RLS. Verify version and smoke tests after each authorized release. Rollback must be authorized and tested. No automatic production publication is introduced by this PR.

References:
- https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
- https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow
- https://supabase.com/docs/guides/deployment
