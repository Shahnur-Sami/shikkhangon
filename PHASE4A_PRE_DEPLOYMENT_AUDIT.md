# Phase 4A — Pre-Deployment Database & Compatibility Audit
**Project:** Shikkhangon (শিক্ষাঙ্গন)  
**Scope:** Migrations `0001`–`0010`, SQL security test suites, Storage policies, and frontend Supabase query compatibility  
**Environment Status:** Audited offline before Supabase connection. Zero remote migrations or deployments executed. Original Vector Academy project untouched.

---

## 1. Migration-by-Migration Review (`0001`–`0010`)

> **CRITICAL NOTE ON LEGACY SQL FILES:**  
> Four root-level legacy files from the original Vector Academy single-tenant project remain untouched for historical reference (`supabase/migration.sql`, `supabase/admin_fix_migration.sql`, `supabase/complete_platform_migration.sql`, `supabase/fix_auth_trigger.sql`). **Never execute these files** against the Shikkhangon database. Only execute the ordered files inside `supabase/migrations/` (`0001` through `0010`).

| Migration | Primary Objects Created / Modified | Dependency & Execution Order Check | Audit Verdict |
|---|---|---|---|
| `0001_extensions_and_global_tables.sql` | Extensions `uuid-ossp`, `pgcrypto`; tables `profiles`, `coaching_centres`, `subscription_plans`, `centre_subscriptions`, `subscription_payments`, `platform_settings`, `audit_logs`; seeds `starter` (৳399), `professional` (৳799), `business` (৳1499). | Clean top-down FK ordering (`auth.users` -> `profiles` -> `coaching_centres`, `subscription_plans` -> `centre_subscriptions` -> `subscription_payments`). | **Safe** (immutable Phase 1 file). |
| `0002_membership_and_identity.sql` | `centre_memberships`, `centre_invitations`, `centre_student_counters`, `student_profiles`, `teacher_profiles`; `UNIQUE (centre_id, id)` composite targets and `fk_*_same_centre` composite FKs. | Depends cleanly on `0001`. Creates `centre_memberships.user_id` & `approved_by` dual FKs to `profiles` (must be disambiguated in PostgREST). | **Safe with FK hints** (`0002` preserved; frontend updated in 4A). |
| `0003_academic_structure_and_operations.sql` | `classes`, `batches`, `subjects`, `student_enrollments`, `teacher_assignments`, `study_materials`, `notices`, `notice_reads`, `assignments`, `assignment_submissions`; tenant-scoped composite FKs across all parent links. | Depends cleanly on `0001`–`0002`. `assignment_submissions` has dual FKs to `profiles` (`student_id`, `reviewed_by`). | **Safe with FK hints** (`0003` preserved; frontend updated in 4A). |
| `0004_security_functions_triggers_and_rpc.sql` | `set_updated_at()`, `try_parse_uuid()`, `is_super_admin()`, `is_centre_active()`, `is_centre_member()`, `has_centre_role()`, `is_teacher_assigned()`, `is_student_enrolled()`, `is_teacher_student_visible()`, auth/security triggers, `generate_centre_student_code()`, `register_coaching_centre()` (9-arg), `set_coaching_centre_status()`, `accept_centre_invitation()`. | Depends on `0001`–`0003`. Flagged: 9-arg `register_coaching_centre` was left alongside `0007`'s 12-arg overload; `accept_centre_invitation` omitted `extensions` in `search_path`; `protect_centre_security` allowed `created_by` mutation. | **Fixed in `0010`** (`0004` preserved untouched). |
| `0005_rls_policies.sql` | Least-privilege schema/table `GRANT`/`REVOKE`, `public_coaching_centres` view, `ENABLE ROW LEVEL SECURITY` on all 21 Phase 1 tables (`NO FORCE` on `profiles` and `centre_memberships`), tenant & role RLS policies. | Depends on `0001`–`0004`. Flagged: `coaching_centres` `SELECT` hid centres from `'pending'` members; `coaching_centres` `UPDATE` blocked `pending_approval` onboarding; `student_profiles` self-update lacked column-protection trigger. | **Fixed in `0010`** (`0005` preserved untouched). |
| `0006_storage_buckets_and_policies.sql` | Buckets `study-materials`, `assignments`, `assignment-submissions`, `payment-proofs` (private) and `centre-assets` (public read); path-scoped policies on `storage.objects`. | Depends on `storage.objects` & `0004` helpers. Flagged: broad `assignments` read for students, unvalidated `assignment_id` path upload in `assignment-submissions`, `centre-assets` blocked onboarding (`pending_approval`) admins. | **Fixed in `0010`** (`0006` preserved untouched). |
| `0007_phase2_centre_metadata.sql` | Adds `owner_name`, `website_url`, `expected_student_count` to `coaching_centres`; creates 12-arg `register_coaching_centre(...)`. | Clean additive `ALTER TABLE`, except `0004`'s 9-arg overload remained in `public`. | **Fixed in `0010`** (`0007` preserved untouched). |
| `0008_phase3_attendance_and_public_microsite.sql` | Adds `about_text`, `admission_open`, `admission_note` to `coaching_centres`, `uploader_name` + trigger to `study_materials`, `ensure_student_profile_code()` trigger; tables `attendance_sessions`, `attendance_records`, `admission_inquiries`; public views (`public_coaching_centres`, `public_centre_classes`, `public_centre_subjects`, `public_centre_teachers`). | Clean additive migration depending on `0001`–`0005`. Re-verified `REPLACE VIEW public_coaching_centres` grants `anon, authenticated` `SELECT` cleanly. | **Safe** (minor missing `updated_at` triggers attached in `0010`). |
| `0009_phase3_rls_rpcs_and_storage_hardening.sql` | RLS for `attendance_sessions`, `attendance_records`, `admission_inquiries`; teacher roster read policies on `centre_memberships` & `profiles`; student enrollment-scoped `study-materials` storage read; `create_centre_invitation()`, `admin_add_centre_student()`. | Clean additive migration. Flagged: `create_centre_invitation` omitted `extensions` in `search_path`; `admin_add_centre_student` could attach student membership/profile alongside staff role edge cases. | **Fixed in `0010`** (`0009` preserved untouched). |
| `0010_phase4a_security_and_compatibility_fixes.sql` | Additive Phase 4A hardening: drops 9-arg `register_coaching_centre` overload, adds `extensions` to `search_path` for `pgcrypto` RPCs, adds `protect_student_profile_security()`, hardens `protect_centre_security()` & `protect_assignment_security()`, attaches missing `updated_at` triggers, updates `coaching_centres` `SELECT`/`UPDATE` RLS for pending memberships & onboarding, hardens `admin_add_centre_student()` & storage policies. | Depends cleanly on `0001`–`0009`. | **Created & Audited** (ready for Phase 4B execution). |

---

## 2. Critical Security & Runtime Issues Found (Resolved in Phase 4A)

1. **Ambiguous PostgreSQL Function Overload on `register_coaching_centre()` (`0004` vs `0007`) — FIXED in `0010`**
   - `0004` created a 9-parameter `register_coaching_centre` with trailing defaults; `0007` created a 12-parameter overload with trailing defaults instead of dropping the 9-parameter version. Calling the RPC with named arguments in Supabase would fail with `SQLSTATE 42725 (function is not unique)` or invoke the wrong signature.
   - **Resolution:** `0010` drops the obsolete 9-argument signature (`DROP FUNCTION IF EXISTS public.register_coaching_centre(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);`), leaving the single 12-argument signature matching `RegisterCentrePage.tsx`.

2. **PostgREST `PGRST201` Ambiguous Foreign Key Embedding on `profiles` — FIXED in Frontend**
   - `centre_memberships` defines two foreign keys referencing `public.profiles(id)` (`user_id` and `approved_by`), and `assignment_submissions` defines two foreign keys referencing `public.profiles(id)` (`student_id` and `reviewed_by`).
   - Unqualified PostgREST embeds (e.g., `user:profiles(*)`, `student:profiles(...)`) fail at runtime with `PGRST201` (`Could not embed because more than one relationship was found`).
   - **Resolution:** Updated active frontend queries in `src/components/academics/AssignmentsWorkspace.tsx`, `src/components/academics/AttendanceWorkspace.tsx`, `src/pages/centre/admin/CentreAdminTeachers.tsx`, and `src/pages/centre/teacher/TeacherClassesAndStudents.tsx` with explicit FK hints (`!centre_memberships_user_id_fkey` and `!assignment_submissions_student_id_fkey`).

3. **Unprotected Sensitive Columns on `student_profiles` Self-Update (`0005`) — FIXED in `0010`**
   - Policy `"Students update own limited student profile"` allowed a student to execute `UPDATE` on their `student_profiles` row without a column-level guard trigger, leaving `student_code`, `admission_date`, `notes`, `membership_id`, `centre_id`, and `user_id` modifiable by the student.
   - **Resolution:** Added `public.protect_student_profile_security()` (`BEFORE UPDATE`) in `0010`, permitting students to modify only guardian and school/college contact fields while raising an exception on changes to protected identity/enrollment fields.

4. **Missing `extensions` Schema in `pgcrypto` RPC `search_path` (`0004`, `0009`) — FIXED in `0010`**
   - Supabase hosted PostgreSQL installs `pgcrypto` (`gen_random_bytes`, `digest`) in the `extensions` schema. Both `create_centre_invitation()` and `accept_centre_invitation()` used `SET search_path = public, auth`, which causes `function gen_random_bytes(integer) does not exist` or `function digest(text, unknown) does not exist` on hosted Supabase.
   - **Resolution:** Updated `search_path = public, auth, extensions` on `create_centre_invitation`, `accept_centre_invitation`, and `admin_add_centre_student` in `0010`.

---

## 3. Medium and Low-Priority Issues Found & Status

1. **[HIGH/MEDIUM] Pending Memberships Filtered Out in `AuthContext` (`0005`) — FIXED in `0010`**
   - `coaching_centres` `SELECT` policy required `cm.status = 'active'`, so users with `cm.status = 'pending'` received `centre: null` from `.select('*, centre:coaching_centres(*)')`, causing `AuthContext` to drop the membership before `CentreRoleRoute` could show the pending approval screen.
   - **Resolution:** Updated `"Super admins and centre members can view centres"` in `0010` to allow `cm.status IN ('pending', 'active')` while preserving `cm.status = 'active'` inside `is_centre_member()` and `has_centre_role()`.

2. **[HIGH/MEDIUM] Pending Onboarding Centre Admin Blocked From Saving Branding (`0005`, `0006`) — FIXED in `0010`**
   - `CentreOnboardingView.tsx` allows a newly registered centre (`status = 'pending_approval'`) to save branding/profile updates before Super Admin activation, and onboarding admins may upload a logo to `centre-assets`. Previously `coaching_centres` `UPDATE` and `centre-assets` policies called `has_centre_role()`, which rejected `pending_approval` centres via `is_centre_active()`.
   - **Resolution:** Updated `coaching_centres` `UPDATE` policy and `centre-assets` storage policies in `0010` to allow active `centre_admin` members when `coaching_centres.status IN ('pending_approval', 'active')` (still keeping `suspended`, `rejected`, and `archived` centres locked).

3. **[MEDIUM] Storage Policy Granularity on `assignments` & `assignment-submissions` (`0006`) — FIXED in `0010`**
   - Students could read any assignment file path in their centre regardless of enrollment/publication, and could upload files to `assignment-submissions/{centre}/submissions/{uid}/{arbitrary_assignment_id}/...`.
   - **Resolution:** Scoped `assignments` `SELECT` for students via `is_student_enrolled` + `is_published = TRUE`, and validated `(storage.foldername(name))[4]` against a published, enrolled assignment in `assignment-submissions` `INSERT`.

4. **[MEDIUM] `admin_add_centre_student()` Staff Role Protection (`0009`) — FIXED in `0010`**
   - Adding an email belonging to an existing active `centre_admin` or `teacher` in the same centre could leave a `student_profiles` row paired with a staff membership.
   - **Resolution:** Updated `admin_add_centre_student()` in `0010` to reject existing `'centre_admin'` or `'teacher'` memberships explicitly.

5. **[MEDIUM] Missing `set_updated_at()` & Immutability Triggers (`0003`, `0004`, `0008`) — FIXED in `0010`**
   - Added `created_by`/`id` immutability to `protect_centre_security()`, added `protect_assignment_security()`, and attached `set_updated_at()` `BEFORE UPDATE` triggers across mutable tables (`classes`, `batches`, `subjects`, `teacher_profiles`, `study_materials`, `notices`, `attendance_sessions`, `attendance_records`, `admission_inquiries`).

6. **[LOW] Legacy Vector Academy Single-Tenant Pages Retained on Disk (`src/pages/admin/*`, `src/pages/student/*`, `src/pages/AdmissionPage.tsx`, `src/pages/ContactPage.tsx`) — DOCUMENTED**
   - Active routes in `src/App.tsx` use the multi-tenant Phase 2–3 pages under `src/pages/centre/*`, `src/pages/super-admin/*`, `src/pages/public/*`, and `src/components/academics/*`. Legacy pages contain old single-tenant bucket (`'teachers'`) and column (`student_id`, `class_name`, `student_feedback`) queries but are unreachable from active routes and preserved only for reference until a future cleanup phase.

---

## 4. RLS Policy Review

### Security Helpers & Recursion Safety (`0004`)
- `is_super_admin()`, `is_centre_active(UUID)`, `is_centre_member(UUID)`, `has_centre_role(UUID, TEXT[])`, `is_teacher_assigned(UUID, UUID, UUID)`, `is_student_enrolled(UUID, UUID, UUID)`, and `is_teacher_student_visible(UUID, UUID)` all use `SECURITY DEFINER`, `SET search_path = public, auth`, explicit `auth.uid()` checks, and minimal `EXECUTE` grants (`REVOKE ALL ... FROM PUBLIC; GRANT EXECUTE ... TO authenticated`).
- `profiles` and `centre_memberships` intentionally keep RLS enabled **without** `FORCE ROW LEVEL SECURITY` (`0005`), allowing table-owner `SECURITY DEFINER` helpers to inspect membership without recursive RLS loops while still enforcing RLS for `authenticated` and `anon`.

### Role-by-Role Matrix
- **Super Admin:** Full read/manage access to `coaching_centres`, `subscription_plans`, `centre_subscriptions`, `subscription_payments`, `platform_settings`, `audit_logs`, and all tenant tables when acting via Super Admin policies or `set_coaching_centre_status()`. Self-promotion blocked by `protect_profile_security()` (triggers block `is_super_admin` and `account_status` edits by normal users).
- **Centre Admin:** Full CRUD inside active (and onboarding `pending_approval` for centre metadata/assets) own `centre_id`; prevented from changing centre `status`, `created_by`, or quota overrides by `protect_centre_security()`, and blocked from accessing any other `centre_id`.
- **Teacher:** Read-only access to assigned classes/batches/subjects, enrolled students in assigned classes (`is_teacher_student_visible`), centre notices (`'all'` / `'teacher'`), and all centre study materials (`SELECT`). `INSERT`/`UPDATE`/`DELETE` on `study_materials` enforced strictly to `uploaded_by = auth.uid()`; attendance & assignment management scoped by `is_teacher_assigned()`.
- **Student:** Read-only access to own `student_profiles`, `student_enrollments`, `attendance_records`, and published materials/assignments matching enrolled classes/batches (`is_student_enrolled`). `assignment_submissions` strictly isolated to `student_id = auth.uid()` and locked against tampering with review fields (`marks`, `admin_remarks`, `is_reviewed`, `reviewed_by`, `reviewed_at`) via `protect_submission_review_fields()`.
- **Anonymous (`anon`):** Zero table grants on private tenant tables (`coaching_centres`, `profiles`, `student_profiles`, `teacher_profiles`, `study_materials`, `notices`, etc.). Can `INSERT` inquiries into `admission_inquiries` for `active` centres and `SELECT` only from the 4 public views (`public_coaching_centres`, `public_centre_classes`, `public_centre_subjects`, `public_centre_teachers`), each filtering `c.status = 'active'` and omitting user emails/IDs. Intentional PostgreSQL default `security_invoker = false` is required on those 4 views so `anon` cannot query base tables directly while still reading curated public fields.

---

## 5. Storage Security Review (`0006`, `0009`, `0010`)

| Bucket | Public? | Path Convention (`src/lib/storage.ts`) | Read Access | Upload / Mutate / Delete |
|---|---|---|---|---|
| `study-materials` | **No (Private)** | `{centre_id}/materials/{uploader_id}/{ts}-{file}` | Super Admin, Centre Admin, Centre Teachers, and enrolled Students (verified via matching `study_materials.file_path` + `is_student_enrolled`). | Upload/Update/Delete restricted to `centre_admin`, or `teacher` only when `(storage.foldername(name))[3] = auth.uid()`. |
| `assignments` | **No (Private)** | `{centre_id}/assignments/{ts}-{file}` | Super Admin, Centre Admin, Teachers, and enrolled Students for published assignments (`0010`). | Centre Admin & assigned/active Centre Teachers (`{centre_id}/assignments/...`). |
| `assignment-submissions` | **No (Private)** | `{centre_id}/submissions/{student_uid}/{assignment_id}/{ts}-{file}` | Super Admin, Centre Admin, assigned Teachers, and owning Student (`folder[3] = auth.uid()`). | Student upload/delete only inside own `uid` folder **and** for a published enrolled assignment (`0010`). |
| `payment-proofs` | **No (Private)** | `{centre_id}/payment-proofs/{ts}-{file}` | Super Admin & Centre Admin of `{centre_id}` only (Teachers & Students excluded). | Centre Admin & Super Admin only. |
| `centre-assets` | **Yes (Public Read)** | `{centre_id}/assets/{ts}-{file}` | Public `SELECT` on `centre-assets` objects (logos/branding). | Active & onboarding (`pending_approval`) `centre_admin` (`0010`), plus Super Admin. |

---

## 6. SQL Test Coverage (`supabase/tests/`)

1. **`supabase/tests/rls_security_tests.sql`** (Phase 1 — 8 tests, rolled back): Cross-centre `student_profiles` isolation (Test A), cross-centre `study_materials` mutation denial (Test B), peer teacher material delete denial (Test C), student submission privacy (Test D), self-elevation to Super Admin denial (Test E), suspended centre operational lock (Test F), unassigned teacher class access denial (Test G), membership role/status escalation denial (Test H).
2. **`supabase/tests/phase3_rls_tests.sql`** (Phase 3 — 4 tests, rolled back): Attendance visibility isolation, microsite `anon` view exclusion of non-active centres & non-public classes, teacher roster read scope, unpublished material/assignment student isolation.
3. **`supabase/tests/phase4a_rls_and_storage_tests.sql`** (Phase 4A — comprehensive expansion, rolled back): Verifies single 12-arg `register_coaching_centre()`, unauthorized cross-centre admin `classes` insert/status mutation denial, `admin_add_centre_student` staff guard, `create_centre_invitation` `pgcrypto` execution under `extensions`, teacher material `SELECT`/`UPDATE`/`DELETE` boundaries, student enrollment storage checks on `study-materials`, `assignments`, and `assignment-submissions`, `student_profiles` self-update column lock, pending membership `coaching_centres` read visibility, pending-approval onboarding edits + `centre-assets` upload, and `anon` `public_centre_teachers` / private table blocks.

> **Honest Execution Status:** All three SQL suites use isolated UUID fixtures and end with `ROLLBACK;`, and are ready to execute against Supabase PostgreSQL / `psql` in Phase 4B. They have **not** been executed locally because no Supabase or PostgreSQL instance is connected in Phase 4A.

---

## 7. Frontend / Database Compatibility Audit

- **Embedded Relation Queries Checked:** Verified all active `.select('..., alias:table(...)')` queries across `src/contexts/`, `src/components/`, and `src/pages/` (`centre/*`, `super-admin/*`, `public/*`). Fixed all 4 dual-FK `profiles` embedding collisions (`AssignmentsWorkspace.tsx`, `AttendanceWorkspace.tsx`, `CentreAdminTeachers.tsx`, `TeacherClassesAndStudents.tsx`). Single-FK embeds (`centre:coaching_centres(*)`, `plan:subscription_plans(...)`, `subject:subjects(...)`, `student_profiles -> profiles/centre_memberships`) match unique schema FKs cleanly.
- **RPC Signatures Checked:**
  - `register_coaching_centre`: Frontend passes 12 `p_*` parameters (`RegisterCentrePage.tsx`) matching `0007`, with the conflicting `0004` 9-arg overload removed in `0010`.
  - `set_coaching_centre_status`: Frontend passes `p_centre_id`, `p_status`, `p_reason` (`SuperAdminDashboard.tsx`, `SuperAdminCentres.tsx`) matching `0004`.
  - `accept_centre_invitation`: Frontend passes `p_token` (`OnboardingPage.tsx`) matching `0004` + `0010` `extensions` search_path fix.
  - `create_centre_invitation`: Frontend passes `p_centre_id`, `p_email`, `p_role`, `p_phone` (`CentreAdminTeachers.tsx`) matching `0009` (`p_expires_days` defaults to `7`).
  - `admin_add_centre_student`: Frontend passes `p_centre_id`, `p_email`, `p_guardian_name`, `p_guardian_phone`, `p_school`, `p_class_id`, `p_batch_id` (`CentreAdminStudents.tsx`) matching `0009`/`0010`.
- **Storage Paths Checked:** `STORAGE_BUCKETS` (`study-materials`, `assignments`, `assignment-submissions`, `payment-proofs`, `centre-assets`) and `buildTenantStoragePath()` in `src/lib/storage.ts` produce exact tenant-prefixed paths matching every regex/folder-index assertion in `0006`, `0009`, and `0010`.
- **Slug & Membership Loading Checked:** `AuthContext.tsx` loads memberships joined with `coaching_centres(*)` and `CentreRoleRoute.tsx` matches `:slug` against loaded memberships, now guaranteed to receive `'pending'` memberships cleanly after `0010`.

---

## 8. Required Actions Before Live Deployment (Phase 4B)

### Fixed in Codebase During Phase 4A
- `supabase/migrations/0010_phase4a_security_and_compatibility_fixes.sql` created.
- Ambiguous PostgREST `profiles` FK embeds fixed in 4 active frontend components/pages.
- `supabase/tests/phase4a_rls_and_storage_tests.sql` added.

### Operational / Configuration Steps Required When Connecting Supabase (Phase 4B)
1. Create a **new** Supabase project dedicated to Shikkhangon (never reuse Vector Academy credentials or project).
2. Enable **Email/Password** and **Google OAuth** in Supabase Auth -> Providers using new OAuth client credentials and redirect URL `${SITE_URL}/auth/callback`.
3. Provision `.env.local` (and Vercel project env vars) with the new `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (never expose `service_role` in frontend env vars).
4. Execute `0001`–`0010` in strict numerical order, run the 3 rolled-back SQL test suites, and bootstrap the first Platform Super Admin (`UPDATE public.profiles SET is_super_admin = TRUE WHERE email = '...';` from privileged SQL console).

---

## 9. Safe Migration Execution Checklist (Phase 4B Runbook)

- [ ] **Step 1 — Verify Empty Target DB:** Confirm you are connected to the new Shikkhangon Supabase project (not Vector Academy) and that legacy root files `supabase/*.sql` are excluded.
- [ ] **Step 2 — Verify `pgcrypto` / `uuid-ossp` Schema:** Check `SELECT extname, nspname FROM pg_extension JOIN pg_namespace ON oid = extnamespace;` after running `0001`.
- [ ] **Step 3 — Apply Migrations `0001` through `0010` Strictly in Order:**
  - `0001_extensions_and_global_tables.sql`
  - `0002_membership_and_identity.sql`
  - `0003_academic_structure_and_operations.sql`
  - `0004_security_functions_triggers_and_rpc.sql`
  - `0005_rls_policies.sql`
  - `0006_storage_buckets_and_policies.sql`
  - `0007_phase2_centre_metadata.sql`
  - `0008_phase3_attendance_and_public_microsite.sql`
  - `0009_phase3_rls_rpcs_and_storage_hardening.sql`
  - `0010_phase4a_security_and_compatibility_fixes.sql`
- [ ] **Step 4 — Verify Single `register_coaching_centre` Signature:** Confirm `SELECT pg_get_function_identity_arguments(oid) FROM pg_proc WHERE proname = 'register_coaching_centre';` returns exactly **one** 12-argument row.
- [ ] **Step 5 — Execute All 3 SQL Test Suites (Rolled Back):**
  - Run `supabase/tests/rls_security_tests.sql` -> verify `ALL PHASE 1 SECURITY TESTS (A-H) PASSED` notice.
  - Run `supabase/tests/phase3_rls_tests.sql` -> verify `ALL PHASE 3 SECURITY TESTS PASSED` notice.
  - Run `supabase/tests/phase4a_rls_and_storage_tests.sql` -> verify `ALL PHASE 4A SECURITY, STORAGE, AND COMPATIBILITY CHECKS PASSED` notice.
- [ ] **Step 6 — Verify Storage Buckets:** Confirm all 5 buckets exist in Supabase Storage (`centre-assets` public; the other 4 private).
- [ ] **Step 7 — Bootstrap Initial Super Admin & Smoke Test:** Sign up the platform owner account, set `is_super_admin = TRUE` via privileged SQL editor, then verify `/register-centre`, `/onboarding`, `/super-admin/approvals`, `/c/:slug`, and `/c/:slug/admin|teacher|student`.
