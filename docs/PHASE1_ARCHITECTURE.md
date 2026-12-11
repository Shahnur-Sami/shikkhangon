# Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Architecture & Security Specification

## 1. Overview
Phase 1 establishes the multi-tenant PostgreSQL database schema, strict Row Level Security (RLS) isolation, Supabase Storage path isolation, authentication core (Google OAuth + Email/Password + Email Verification + Password Reset), and role-based frontend routing for **Shikkhangon (শিক্ষাঙ্গন)**.

> **Legacy SQL Notice:** The original single-tenant files in `supabase/` (`migration.sql`, `complete_platform_migration.sql`, `admin_fix_migration.sql`, `fix_auth_trigger.sql`) are **deprecated** and preserved solely as historical reference. Only `supabase/migrations/0001..0006` should be applied to the new Shikkhangon Supabase project.

---

## 2. Ordered SQL Migrations (`supabase/migrations/`)

| Order | File | Scope |
|---|---|---|
| `0001` | `0001_extensions_and_global_tables.sql` | `profiles`, `coaching_centres`, `subscription_plans` (Starter ৳399, Professional ৳799, Business ৳1,499), `centre_subscriptions`, `subscription_payments`, `platform_settings`, `audit_logs` |
| `0002` | `0002_membership_and_identity.sql` | `centre_memberships`, `centre_invitations`, `student_profiles`, `centre_student_counters`, `teacher_profiles` |
| `0003` | `0003_academic_structure_and_operations.sql` | `classes`, `batches`, `subjects`, `student_enrollments`, `teacher_assignments`, `study_materials`, `notices`, `notice_reads`, `assignments`, `assignment_submissions` |
| `0004` | `0004_security_functions_triggers_and_rpc.sql` | RLS helper functions, anti-escalation triggers, `handle_new_user()`, `register_coaching_centre()`, `set_coaching_centre_status()`, `accept_centre_invitation()`, `generate_centre_student_code()` |
| `0005` | `0005_rls_policies.sql` | Least-privilege SQL grants, `public_coaching_centres` view, and comprehensive RLS policies on all tables |
| `0006` | `0006_storage_buckets_and_policies.sql` | Private & public buckets with `{centre_id}/...` folder-level RLS policies |

---

## 3. Database Relationship Diagram

```mermaid
erDiagram
    profiles ||--o{ centre_memberships : "user_id"
    coaching_centres ||--o{ centre_memberships : "centre_id"
    subscription_plans ||--o{ centre_subscriptions : "plan_id"
    coaching_centres ||--o{ centre_subscriptions : "centre_id"
    centre_subscriptions ||--o{ subscription_payments : "subscription_id"
    coaching_centres ||--o{ classes : "centre_id"
    classes ||--o{ batches : "centre_id, class_id"
    classes ||--o{ subjects : "centre_id, class_id"
    centre_memberships ||--o| student_profiles : "centre_id, membership_id"
    centre_memberships ||--o| teacher_profiles : "centre_id, membership_id"
    centre_memberships ||--o{ student_enrollments : "centre_id, student_membership_id"
    batches ||--o{ student_enrollments : "centre_id, batch_id"
    centre_memberships ||--o{ teacher_assignments : "centre_id, teacher_membership_id"
    classes ||--o{ teacher_assignments : "centre_id, class_id"
    subjects ||--o{ study_materials : "centre_id, subject_id"
    classes ||--o{ assignments : "centre_id, class_id"
    assignments ||--o{ assignment_submissions : "centre_id, assignment_id"
    notices ||--o{ notice_reads : "centre_id, notice_id"
```

---

## 4. Security Architecture & Helper Functions

### Helper Functions (`SECURITY DEFINER`, fixed `search_path = public, auth`)
- `is_super_admin()`: Verifies `profiles.platform_role = 'super_admin'` for `auth.uid()`.
- `is_centre_active(p_centre_id)`: Verifies `coaching_centres.status = 'active'` and latest `centre_subscriptions.status` is in `('trial', 'active', 'past_due')` or unexpired `'grace_period'`.
- `is_centre_member(p_centre_id)`: Verifies active centre AND `centre_memberships.status = 'active'` for `auth.uid()`.
- `has_centre_role(p_centre_id, p_roles)`: Verifies active centre AND active membership matching `p_roles`.
- `is_teacher_assigned(p_centre_id, p_class_id, p_batch_id)`: Verifies teacher holds an active `teacher_assignments` mapping for the class/batch.
- `is_student_enrolled(p_centre_id, p_class_id, p_batch_id)`: Verifies student enrollment scope.
- `is_teacher_student_visible(p_centre_id, p_student_membership_id)`: Ensures teachers only view `student_profiles` of students enrolled in their assigned classes.

### Anti-Escalation Triggers
- `trg_protect_profile_security` (`BEFORE INSERT OR UPDATE` on `profiles`): Prevents non-Super-Admins from assigning or changing `platform_role` or `email`.
- `trg_protect_membership_security` (`BEFORE INSERT OR UPDATE` on `centre_memberships`): Prevents non-admins from creating memberships, prevents changing `centre_id`/`user_id`, and prevents **any** user (including admins) from altering their own `role` or `status` directly.
- `trg_protect_centre_security` (`BEFORE INSERT OR UPDATE` on `coaching_centres`): Forces centre creation through `register_coaching_centre()` (`pending_approval`) and restricts status/approval changes to Super Admins via `set_coaching_centre_status()`.
- `trg_protect_submission_review_fields` (`BEFORE UPDATE` on `assignment_submissions`): Prevents students from modifying `marks`, `is_reviewed`, `reviewed_by`, `admin_remarks`, or ownership columns.

### Storage Isolation (`0006_storage_buckets_and_policies.sql`)
- Private buckets: `study-materials`, `assignments`, `assignment-submissions`, `payment-proofs`.
- Public bucket: `centre-assets` (logos & public teacher photos; write/delete restricted to `centre_admin` of `{centre_id}`).
- Object key convention enforced by RLS using `try_parse_uuid((storage.foldername(name))[1])`:
  - `{centre_id}/materials/{uploader_id}/{ts}-{filename}`
  - `{centre_id}/assignments/{ts}-{filename}`
  - `{centre_id}/submissions/{student_user_id}/{assignment_id}/{ts}-{filename}`
  - `{centre_id}/payment-proofs/{ts}-{filename}`

---

## 5. Authentication & Role-Based Routing

| Role / State | Destination | Guard |
|---|---|---|
| Platform Super Admin (`platform_role = 'super_admin'`) | `/super-admin/dashboard` | `SuperAdminRoute` |
| Centre Admin (`role = 'centre_admin'`) | `/c/:slug/admin` | `CentreAdminRoute` |
| Teacher (`role = 'teacher'`) | `/c/:slug/teacher` | `TeacherRoute` |
| Student (`role = 'student'`) | `/c/:slug/student` | `StudentRoute` |
| 0 memberships | `/onboarding` | `ProtectedRoute` |
| Multiple memberships | `/select-centre` | `ProtectedRoute` |

### Reusable Frontend Auth Modules
- `src/contexts/AuthContext.tsx` — Google OAuth, Email/Password sign-in & sign-up, email verification resend, password reset, multi-centre membership loading, and active centre switching.
- `src/lib/authRouting.ts` — Pure post-login route resolution & role checks.
- `src/components/auth/` — `ProtectedRoute`, `SuperAdminRoute`, `CentreRoleRoute`, `CentreAdminRoute`, `TeacherRoute`, `StudentRoute`, `CentreSwitcher`, `RoleBasedNavigation`.

### Deprecated Legacy Modules (Preserved for Phase 3 Migration)
- `src/components/ProtectedRoute.tsx` & `src/components/AdminRoute.tsx` (used only by legacy `/student/*` and `/admin/*` routes)
- `src/pages/admin/*` and `src/pages/student/*` (single-tenant pages to be ported to `/c/:slug/admin`, `/c/:slug/teacher`, and `/c/:slug/student` in Phase 3)
- `supabase/*.sql` (root legacy single-tenant scripts)

---

## 6. Security Test Plan (`supabase/tests/rls_security_tests.sql`)
Transactional SQL test suite covering:
- **TEST A:** Centre A cannot read Centre B's student records (`student_profiles`).
- **TEST B:** Centre A cannot modify Centre B's materials (`study_materials`).
- **TEST C:** A teacher cannot delete another teacher's materials.
- **TEST D:** A student cannot access another student's submissions (`assignment_submissions`).
- **TEST E:** A normal user cannot become a Super Admin (`profiles.platform_role`).
- **TEST F:** A suspended centre cannot access protected resources.
- **TEST G:** A teacher cannot access unassigned classes (`classes`).
- **TEST H:** A user cannot change their centre membership role (`centre_memberships.role`).
