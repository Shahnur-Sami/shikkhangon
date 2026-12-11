# Authenticated Supabase Storage HTTP API Integration Testing

This document describes Shikkhangon's opt-in Storage HTTP API integration test suite located at:

- [tests/integration/storageHarness.ts](../tests/integration/storageHarness.ts)
- [tests/integration/storageApi.test.ts](../tests/integration/storageApi.test.ts)

These tests complement the rolled-back SQL suites under `supabase/tests/` by testing live Supabase Storage API enforcement that PostgreSQL SQL scripts cannot exercise directly.

---

## 1. Why Live Supabase Checks Are Required

Direct SQL tests cannot cover two Storage behaviors on hosted Supabase:

1. **Runtime Storage `DELETE` RLS (`storage.protect_delete()`):** Supabase Storage blocks raw SQL `DELETE FROM storage.objects` statements. Live `storage.from(bucket).remove(...)` calls are required to verify `0010` and `0012` delete policies end-to-end.
2. **HTTP Storage API MIME & File Size Enforcement:** `storage-api` enforces `allowed_mime_types` (including blocking `image/svg+xml` on `centre-assets` from `0010`, and all 13 curated types / blocking `text/html` & `image/svg+xml` on `assignments` and `assignment-submissions` from `0014`) and `file_size_limit` (`10 MiB` on `centre-assets` and `payment-proofs`) at upload time.

Ordinary unit tests (`npm run test:unit`) are strictly offline and never connect to Supabase.

---

## 2. Required Environment Variable Names

Never place real credentials in Git-tracked files or expose service-role credentials in any `VITE_*` variable or `src/` file. Put integration secrets only in an ignored local file such as `.env.test.local` (covered by `.gitignore` `.env.*`).

Required environment variable **names**:

- `RUN_STORAGE_INTEGRATION_TESTS` — must be set to `'1'` (safety opt-in gate).
- `EXPECTED_SUPABASE_PROJECT_REF` — explicit expected Supabase project reference ID (must match the hostname `<ref>.supabase.co` of the configured URL).
- `VITE_SUPABASE_URL` (or `SUPABASE_URL`) — HTTPS URL of the dedicated Shikkhangon Supabase project.
- `VITE_SUPABASE_ANON_KEY` (or `SUPABASE_ANON_KEY`) — public anon/publishable key used for all authenticated per-user test sessions.
- `SUPABASE_SERVICE_ROLE_KEY` — server-side-only key used exclusively by `storageHarness.ts` to provision and delete temporary `itest-storage-*` fixtures (never used to prove ordinary user permissions, and never prefixed with `VITE_`).

---

## 3. Setting Up a Dedicated Test Environment

1. Ensure migrations `0001` through `0013` (including `0013` `service_role` setup grants) are applied on your dedicated Shikkhangon Supabase project (never Vector Academy). Scenarios `A`, `B`, `C`, `D` items 1–4, and `E` run cleanly on `0001`–`0013`; apply Migration `0014` before running Scenario `D` items 5–6 (`assignments` and `assignment-submissions` MIME checks).
2. Create an ignored `.env.test.local` file at the workspace root containing `RUN_STORAGE_INTEGRATION_TESTS=1`, `EXPECTED_SUPABASE_PROJECT_REF`, and `SUPABASE_SERVICE_ROLE_KEY` (or export those variables in your shell alongside `.env.local`).
3. Confirm `git status` shows `.env.local` and `.env.test.local` are ignored.

---

## 4. Safety Guards Enforced Before Execution

`loadStorageIntegrationConfig()` refuses to run before making any network call if any check fails:

- `RUN_STORAGE_INTEGRATION_TESTS` is not `'1'`.
- Any `VITE_*SERVICE*ROLE*` variable is non-empty.
- The Supabase URL is missing, is not `https://`, or contains placeholder values.
- `EXPECTED_SUPABASE_PROJECT_REF` is missing, malformed, or does not match the Supabase URL host `<expectedRef>.supabase.co`.
- The anon key or `SUPABASE_SERVICE_ROLE_KEY` is missing, contains placeholder text, or both keys are equal.

---

## 5. What Each Test Scenario Verifies

All permission assertions run under real authenticated user sessions (`signInWithPassword` on anon-key clients), never on the service-role client. For every denied deletion, the test also downloads the object as an authorized owner/admin to prove the file still exists.

1. **Scenario A — Assignment File Deletion (`assignments`):**
   - Teacher A1 cannot delete an assignment file owned by Teacher A2 (`remove()` denied and file verified intact).
   - Teacher A2 can delete their own permitted assignment file (`1` deleted, download fails afterward).
   - Centre Admin A can delete Teacher A2's authorized assignment file (`1` deleted, download fails afterward).
2. **Scenario B — Student Submission Deletion (`assignment-submissions`):**
   - Student A1 can upload and delete their own submission file before review.
   - After Teacher A1 sets `is_reviewed = true` on `assignment_submissions`, Student A1 cannot delete the submission file (denied and file verified intact).
   - Centre Admin A can still delete the reviewed submission file.
3. **Scenario C — Centre-Assets Lifecycle (`centre-assets`):**
   - A `pending_approval` Centre Admin can upload, update, download, and delete assets in their own centre.
   - A `pending_approval` Centre Admin cannot upload, update, or delete assets belonging to another centre (`Beta`), and Beta's asset stays intact.
   - A `suspended` Centre Admin cannot upload, update, or delete assets in their suspended centre, and the seeded asset stays intact.
   - An `active` Centre Admin can upload, update, and delete assets in their own centre.
4. **Scenario D — MIME & File Size Validation:**
   - `centre-assets` rejects `image/svg+xml` and `application/pdf` uploads (`0001`–`0013`).
   - `centre-assets` rejects an `image/png` upload of `10 MiB + 1 byte` (`10,485,761` bytes) (`0001`–`0013`).
   - `study-materials` permits `application/pdf` (verified deleted and non-downloadable after cleanup) and rejects `image/svg+xml` (`0001`–`0013`).
   - `payment-proofs` permits `image/png` and rejects `image/svg+xml` (`0001`–`0013`).
   - `assignments` and `assignment-submissions` permit all 13 curated MIME types (`application/pdf`, `application/msword`, `.docx`, `application/vnd.ms-powerpoint`, `.pptx`, `application/vnd.ms-excel`, `.xlsx`, `text/plain`, `application/zip`, `application/x-zip-compressed`, `image/jpeg`, `image/png`, `image/webp`) and reject `text/html` and `image/svg+xml` (**requires Migration `0014` `SEC-003`**).
5. **Scenario E — Study-Material Ownership Deletion (`study-materials`):**
   - Teacher A1 cannot delete a `study-materials` object uploaded by Teacher A2 in the same centre (`remove()` denied and object remains downloadable by Teacher A2).
   - Uploader Teacher A2 can delete their own `study-materials` object (`1` deleted, download fails afterward).

---

## 6. How to Run Manually

Unit tests (offline, safe anytime):

```bash
npm run test:unit
```

Live Storage integration tests (loads `.env.test.local` before `.env.local` so test-specific variables take precedence; run only when targeting a dedicated test/dev Shikkhangon Supabase project):

```bash
npm run test:storage
```

---

## 7. Isolation & Cleanup Behavior

Each test run creates fresh `itest-storage-*` coaching centres and `itest+*@shikkhangon.test` auth accounts keyed by a unique `runId`, never reusing rolled-back SQL fixture UUIDs or customer data.

Every Storage object path and database primary key created during the run is appended to an explicit `RunTracker`. In `t.after(...)` (or on setup failure), `teardownStorageIntegrationFixtures()` deletes only those tracked Storage objects and database rows in reverse dependency order, then deletes the exact test auth users. It never deletes buckets or sweeps broad prefixes.
