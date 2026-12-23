# Production migration reconciliation

**Environment:** Supabase project `jjauutcqysriuqgjtdjt`  
**Last inspected:** 23 December 2026

## Current finding

The production migration history contains **25 applied entries**. The repository contains **12 SQL migration files**, of which **11 match a production version/name exactly**. The older initial shared-classroom file is still a separate, non-versioned repository file and must be compared with the production baseline before being treated as a migration.

The Web Push and delivery-index migrations now match the exact versions recorded in production:
- `20261223133731_studymate_web_push.sql`
- `20261223134613_studymate_push_retention_cleanup.sql`
- `20261223192352_index_studymate_push_deliveries_endpoint_hash.sql`

The Academic Tools migration is also aligned to its production version:
- `20261223075939_create_academic_tools_state.sql`

## Production entries whose original migration source is not in this repository

These 14 historical migrations appear in Supabase's migration history, but the corresponding SQL source file is not present in the current Git tree:

1. `20261221154337_secure_studymate_files_storage`
2. `20261222035649_support_multiple_assignment_components_and_index_foreign_keys`
3. `20261222044648_harden_studymate_oauth_hook_search_path`
4. `20261222064802_shared_classroom_public_read_manager_write`
5. `20261222064840_public_ai_and_file_rate_limits`
6. `20261222065050_public_read_course_tutorials`
7. `20261222065054_manager_read_shared_tutorials`
8. `20261222065148_shared_classroom_authenticated_read_safe_columns`
9. `20261222201020_secure_studymate_cloudflare_worker_secret`
10. `20261222201235_secure_studymate_cloudflare_worker_secret`
11. `20261222202915_studymate_full_library_chunks_and_weekly_refresh`
12. `20261222203005_refine_studymate_report_retrieval_priorities`
13. `20261222204218_support_shared_classroom_ai_library_retrieval`
14. `20261222211942_persistent_studymate_ai_chat_memory`

The repository also contains `20261222_shared_classroom_public_workspace.sql`, a non-versioned initial shared-classroom SQL file. It is not an exact filename match for the production entry `20261222064802_shared_classroom_public_read_manager_write`. Do not assume the two are byte-for-byte or semantically identical without comparing their effects to the live schema and recovered source history.

## Actions completed during the release-hardening pass

- Added and applied the Web Push subscription/delivery schema and server-only Vault configuration.
- Added and applied push-subscription and delivery-history retention scheduling.
- Added and applied a dedicated `endpoint_hash` index on `studymate_push_deliveries`; the primary-key index begins with `assignment_id` and does not cover this referencing-column lookup.
- Renamed the two new migration files to match the exact versions Supabase recorded.
- Renamed the Academic Tools migration file to match its recorded production version.
- Kept ordinary student access restricted by the existing RLS policies and kept push tables inaccessible to `anon` and `authenticated`.

## Safe reconciliation procedure

Until the 14 source files are recovered or a reviewed baseline is prepared:

1. **Do not run `supabase db reset` against production.**
2. Do not replay recreated versions of the missing historical migrations on the live database. Some of their effects have since been changed or replaced by later hardening migrations.
3. Recover the original SQL from the creator's machine, a trusted backup, or an earlier repository/branch snapshot. The GitHub history lookup for these exact paths returned no commits.
4. Take a fresh schema-only dump from the linked production project in a trusted terminal. Compare schemas, indexes, policies, grants, triggers, functions and extension placement against the tracked SQL and the recovered historical source.
5. Rebuild a clean development/staging database from a reviewed baseline and forward migrations. Validate its final schema against production before changing migration history.
6. Only then decide whether to restore the historical migration files, create a new baseline for fresh environments, or use a documented migration-repair operation. Keep production's current data and schema intact.

A successful production query or a matching migration name does not prove that an absent SQL file has been recovered. This document intentionally records the mismatch rather than fabricating migration history.
