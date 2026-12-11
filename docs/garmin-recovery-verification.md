# Garmin outage recovery verification

Production baseline: Garmin Import v21. The pure planning/cooldown functions are snapshotted for regression tests; this module does not run in production. No additional Garmin requests or deployment required.

- The first eligible full import after 06:00 Europe/Amsterdam on a day without a completed full import covers 28 inclusive calendar days and seven record types. Before 06:00, smart import may cover just three days; the later full import is still required.
- Existing records are upserted by user_id, record_type and external_id. No history deletion. A successful response does not imply complete wearable coverage: empty responses, skipped/unusable records or device gaps are possible.
- Verify after natural retry: new token issued_at/expiry, new auth-history event, sync_last_success_at and sync_full_at, per-type date coverage and import timestamps, partial errors and blocked status. Check missing records before declaring data recovered.
- Do not reset retries, rotate keys, switch egress to evade restrictions, or force sync. Honor 429/Retry-After and explicit denial. A persistent 504 requires vendor investigation.
- Stability gate: observe three successful token renewals and seven days of successful routine sync; not merely one successful request.
