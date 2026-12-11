import { randomBytes, randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export interface StorageIntegrationConfig {
  supabaseUrl: string
  anonKey: string
  serviceRoleKey: string
  expectedProjectRef: string
}

export interface AuthenticatedSession {
  client: SupabaseClient
  userId: string
  email: string
}

export interface StorageObjectRef {
  bucket: string
  path: string
}

export interface RunTracker {
  objects: StorageObjectRef[]
  submissionIds: string[]
  assignmentIds: string[]
  enrollmentIds: string[]
  teacherAssignmentIds: string[]
  classIds: string[]
  membershipIds: string[]
  subscriptionIds: string[]
  centreIds: string[]
  userIds: string[]
}

export interface StorageIntegrationFixtures {
  runId: string
  config: StorageIntegrationConfig
  setupClient: SupabaseClient
  tracker: RunTracker
  centres: {
    alphaId: string
    betaId: string
    pendingId: string
    suspendedId: string
  }
  classAlphaId: string
  memberships: {
    adminAId: string
    teacherA1Id: string
    teacherA2Id: string
    studentA1Id: string
  }
  sessions: {
    adminA: AuthenticatedSession
    teacherA1: AuthenticatedSession
    teacherA2: AuthenticatedSession
    studentA1: AuthenticatedSession
    adminB: AuthenticatedSession
    adminPend: AuthenticatedSession
    adminSusp: AuthenticatedSession
  }
  seededSuspendedAssetPath: string
}

const PLACEHOLDER_FRAGMENTS = [
  'placeholder',
  'your-new-supabase-project',
  'your-new-supabase-anon-key',
  'your-service-role-key',
  'example.supabase.co',
]

export const TEN_MIB_BYTES = 10 * 1024 * 1024

export const MINIMAL_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
])

export const MINIMAL_PDF_BYTES = new TextEncoder().encode(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'
)

export const MINIMAL_SVG_BYTES = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'
)

export function createOversizedPngBytes(sizeBytes = TEN_MIB_BYTES + 1): Uint8Array {
  const buf = new Uint8Array(sizeBytes)
  buf.set(MINIMAL_PNG_BYTES, 0)
  return buf
}

function isPlaceholder(value: string): boolean {
  const lower = value.toLowerCase()
  return PLACEHOLDER_FRAGMENTS.some((fragment) => lower.includes(fragment))
}

/**
 * Validate explicit opt-in and target-project safeguards before any network call.
 * Throws without printing any secret values if any required safeguard fails.
 */
export function loadStorageIntegrationConfig(
  env: Record<string, string | undefined> = process.env
): StorageIntegrationConfig {
  if (env.RUN_STORAGE_INTEGRATION_TESTS !== '1') {
    throw new Error(
      'Refusing to run Storage integration tests: set RUN_STORAGE_INTEGRATION_TESTS=1 explicitly.'
    )
  }

  for (const keyName of Object.keys(env)) {
    if (/^VITE_.*SERVICE.*ROLE/i.test(keyName) && (env[keyName] || '').trim() !== '') {
      throw new Error(
        `Unsafe environment configuration: ${keyName} must never hold a service-role key under a VITE_ prefix.`
      )
    }
  }

  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim()
  if (!supabaseUrl || isPlaceholder(supabaseUrl)) {
    throw new Error(
      'Missing or placeholder Supabase URL: set SUPABASE_URL or VITE_SUPABASE_URL.'
    )
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(supabaseUrl)
  } catch {
    throw new Error('Invalid Supabase URL syntax in SUPABASE_URL / VITE_SUPABASE_URL.')
  }

  if (parsedUrl.protocol !== 'https:') {
    throw new Error('Supabase URL must use HTTPS for live Storage integration tests.')
  }

  const expectedProjectRef = (env.EXPECTED_SUPABASE_PROJECT_REF || '').trim()
  if (!expectedProjectRef || !/^[a-z0-9-]+$/i.test(expectedProjectRef)) {
    throw new Error(
      'Missing or invalid EXPECTED_SUPABASE_PROJECT_REF: set the dedicated Shikkhangon project ref.'
    )
  }

  const expectedHost = `${expectedProjectRef.toLowerCase()}.supabase.co`
  if (parsedUrl.hostname.toLowerCase() !== expectedHost) {
    throw new Error(
      `Project reference safety check failed: URL host "${parsedUrl.hostname}" does not match expected "${expectedHost}".`
    )
  }

  const anonKey = (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim()
  if (!anonKey || isPlaceholder(anonKey)) {
    throw new Error(
      'Missing or placeholder public anon key: set SUPABASE_ANON_KEY or VITE_SUPABASE_ANON_KEY.'
    )
  }

  const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!serviceRoleKey || isPlaceholder(serviceRoleKey)) {
    throw new Error(
      'Missing or placeholder server-side SUPABASE_SERVICE_ROLE_KEY required for isolated test fixture setup/teardown.'
    )
  }

  if (serviceRoleKey === anonKey) {
    throw new Error(
      'Invalid configuration: SUPABASE_SERVICE_ROLE_KEY must not be identical to the public anon key.'
    )
  }

  return {
    supabaseUrl: parsedUrl.origin,
    anonKey,
    serviceRoleKey,
    expectedProjectRef: expectedProjectRef.toLowerCase(),
  }
}

export function createEphemeralClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

export function createEmptyTracker(): RunTracker {
  return {
    objects: [],
    submissionIds: [],
    assignmentIds: [],
    enrollmentIds: [],
    teacherAssignmentIds: [],
    classIds: [],
    membershipIds: [],
    subscriptionIds: [],
    centreIds: [],
    userIds: [],
  }
}

export function trackObject(tracker: RunTracker, bucket: string, path: string): void {
  const alreadyTracked = tracker.objects.some(
    (entry) => entry.bucket === bucket && entry.path === path
  )
  if (!alreadyTracked) {
    tracker.objects.push({ bucket, path })
  }
}

async function createAndSignInTestUser(
  setupClient: SupabaseClient,
  config: StorageIntegrationConfig,
  tracker: RunTracker,
  runId: string,
  label: string
): Promise<AuthenticatedSession> {
  const email = `itest+${label}-${runId}@shikkhangon.test`
  const password = `${randomBytes(18).toString('hex')}!A1a`

  const { data: created, error: createErr } = await setupClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: `Storage Test ${label}` },
  })
  if (createErr || !created.user) {
    throw new Error(`Failed to create test auth user (${label}): ${createErr?.message || 'unknown error'}`)
  }
  tracker.userIds.push(created.user.id)

  const client = createEphemeralClient(config.supabaseUrl, config.anonKey)
  const { data: signedIn, error: signInErr } = await client.auth.signInWithPassword({
    email,
    password,
  })
  if (signInErr || !signedIn.user || !signedIn.session) {
    throw new Error(`Failed to sign in test user (${label}): ${signInErr?.message || 'missing session'}`)
  }

  return {
    client,
    userId: signedIn.user.id,
    email,
  }
}

/**
 * Create isolated test users, centres, memberships, academic records, and
 * authenticated anon-key sessions. All created IDs and objects are recorded in
 * the returned RunTracker for exact teardown.
 */
export async function setupStorageIntegrationFixtures(): Promise<StorageIntegrationFixtures> {
  const config = loadStorageIntegrationConfig()
  const setupClient = createEphemeralClient(config.supabaseUrl, config.serviceRoleKey)
  const tracker = createEmptyTracker()
  const runId = `itest-${Date.now()}-${randomUUID().slice(0, 8)}`

  try {
    const { data: starterPlan, error: planErr } = await setupClient
      .from('subscription_plans')
      .select('id')
      .eq('code', 'starter')
      .limit(1)
      .single()

    if (planErr || !starterPlan?.id) {
      throw new Error(`Starter subscription plan missing: ${planErr?.message || 'not found'}`)
    }

    const adminA = await createAndSignInTestUser(setupClient, config, tracker, runId, 'adma')
    const teacherA1 = await createAndSignInTestUser(setupClient, config, tracker, runId, 't1')
    const teacherA2 = await createAndSignInTestUser(setupClient, config, tracker, runId, 't2')
    const studentA1 = await createAndSignInTestUser(setupClient, config, tracker, runId, 's1')
    const adminB = await createAndSignInTestUser(setupClient, config, tracker, runId, 'admb')
    const adminPend = await createAndSignInTestUser(setupClient, config, tracker, runId, 'pend')
    const adminSusp = await createAndSignInTestUser(setupClient, config, tracker, runId, 'susp')

    const insertCentre = async (
      slugSuffix: string,
      name: string,
      status: 'active' | 'pending_approval' | 'suspended',
      createdBy: string
    ): Promise<string> => {
      const slug = `itest-storage-${slugSuffix}-${runId}`.toLowerCase()
      if (!slug.startsWith('itest-storage-')) {
        throw new Error('Test centre slug invariant violated')
      }
      const { data, error } = await setupClient
        .from('coaching_centres')
        .insert({
          name,
          slug,
          centre_type: 'academic',
          status,
          onboarding_completed: status === 'active',
          suspended_reason: status === 'suspended' ? 'Storage integration test fixture' : null,
          created_by: createdBy,
        })
        .select('id')
        .single()

      if (error || !data?.id) {
        throw new Error(`Failed to create test centre (${slugSuffix}): ${error?.message || 'unknown error'}`)
      }
      tracker.centreIds.push(data.id)
      return data.id
    }

    const alphaId = await insertCentre('alpha', 'ITest Storage Alpha', 'active', adminA.userId)
    const betaId = await insertCentre('beta', 'ITest Storage Beta', 'active', adminB.userId)
    const pendingId = await insertCentre('pending', 'ITest Storage Pending', 'pending_approval', adminPend.userId)
    const suspendedId = await insertCentre('suspended', 'ITest Storage Suspended', 'suspended', adminSusp.userId)

    const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    for (const [centreId, subStatus] of [
      [alphaId, 'active'],
      [betaId, 'active'],
      [pendingId, 'trial'],
      [suspendedId, 'active'],
    ] as const) {
      const { data: sub, error: subErr } = await setupClient
        .from('centre_subscriptions')
        .insert({
          centre_id: centreId,
          plan_id: starterPlan.id,
          billing_cycle: 'monthly',
          status: subStatus,
          current_period_end: periodEnd,
        })
        .select('id')
        .single()
      if (subErr || !sub?.id) {
        throw new Error(`Failed to create subscription for ${centreId}: ${subErr?.message || 'unknown error'}`)
      }
      tracker.subscriptionIds.push(sub.id)
    }

    const insertMembership = async (
      centreId: string,
      userId: string,
      role: 'centre_admin' | 'teacher' | 'student'
    ): Promise<string> => {
      const { data, error } = await setupClient
        .from('centre_memberships')
        .insert({
          centre_id: centreId,
          user_id: userId,
          role,
          status: 'active',
          approved_by: userId,
          approved_at: new Date().toISOString(),
        })
        .select('id')
        .single()
      if (error || !data?.id) {
        throw new Error(`Failed to create ${role} membership: ${error?.message || 'unknown error'}`)
      }
      tracker.membershipIds.push(data.id)
      return data.id
    }

    const adminAId = await insertMembership(alphaId, adminA.userId, 'centre_admin')
    const teacherA1Id = await insertMembership(alphaId, teacherA1.userId, 'teacher')
    const teacherA2Id = await insertMembership(alphaId, teacherA2.userId, 'teacher')
    const studentA1Id = await insertMembership(alphaId, studentA1.userId, 'student')
    await insertMembership(betaId, adminB.userId, 'centre_admin')
    await insertMembership(pendingId, adminPend.userId, 'centre_admin')
    await insertMembership(suspendedId, adminSusp.userId, 'centre_admin')

    const { data: classRow, error: classErr } = await setupClient
      .from('classes')
      .insert({
        centre_id: alphaId,
        name: `Storage Integration Physics ${runId}`,
        level: 'Academic',
        is_active: true,
      })
      .select('id')
      .single()
    if (classErr || !classRow?.id) {
      throw new Error(`Failed to create test class: ${classErr?.message || 'unknown error'}`)
    }
    tracker.classIds.push(classRow.id)

    for (const teacherMembershipId of [teacherA1Id, teacherA2Id]) {
      const { data: ta, error: taErr } = await setupClient
        .from('teacher_assignments')
        .insert({
          centre_id: alphaId,
          teacher_membership_id: teacherMembershipId,
          class_id: classRow.id,
          is_active: true,
        })
        .select('id')
        .single()
      if (taErr || !ta?.id) {
        throw new Error(`Failed to create teacher assignment: ${taErr?.message || 'unknown error'}`)
      }
      tracker.teacherAssignmentIds.push(ta.id)
    }

    const { data: enrollment, error: enrErr } = await setupClient
      .from('student_enrollments')
      .insert({
        centre_id: alphaId,
        student_membership_id: studentA1Id,
        class_id: classRow.id,
        status: 'active',
      })
      .select('id')
      .single()
    if (enrErr || !enrollment?.id) {
      throw new Error(`Failed to create student enrollment: ${enrErr?.message || 'unknown error'}`)
    }
    tracker.enrollmentIds.push(enrollment.id)

    // Seed an asset in the suspended centre via setup client so tests can assert
    // that the suspended centre admin can neither update nor delete existing assets.
    const seededSuspendedAssetPath = `${suspendedId}/assets/${runId}-susp-seeded.png`
    const { error: suspUploadErr } = await setupClient.storage
      .from('centre-assets')
      .upload(seededSuspendedAssetPath, MINIMAL_PNG_BYTES, {
        contentType: 'image/png',
        upsert: false,
      })
    if (suspUploadErr) {
      throw new Error(`Failed to seed suspended centre asset: ${suspUploadErr.message}`)
    }
    trackObject(tracker, 'centre-assets', seededSuspendedAssetPath)

    return {
      runId,
      config,
      setupClient,
      tracker,
      centres: { alphaId, betaId, pendingId, suspendedId },
      classAlphaId: classRow.id,
      memberships: { adminAId, teacherA1Id, teacherA2Id, studentA1Id },
      sessions: { adminA, teacherA1, teacherA2, studentA1, adminB, adminPend, adminSusp },
      seededSuspendedAssetPath,
    }
  } catch (err) {
    await teardownStorageIntegrationFixtures(setupClient, tracker)
    throw err
  }
}

/**
 * Clean up strictly the exact Storage objects and database records tracked for this run.
 * Never performs broad bucket or prefix deletion.
 */
export async function teardownStorageIntegrationFixtures(
  setupClient: SupabaseClient,
  tracker: RunTracker
): Promise<void> {
  const errors: string[] = []

  const runStep = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn()
    } catch (err) {
      errors.push(`${label}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  for (const obj of [...tracker.objects].reverse()) {
    await runStep(`storage.remove(${obj.bucket}/${obj.path})`, async () => {
      const { error } = await setupClient.storage.from(obj.bucket).remove([obj.path])
      if (error && !/not found/i.test(error.message)) {
        throw error
      }
    })
  }

  const deleteByIds = async (table: string, ids: string[]) => {
    if (ids.length === 0) return
    await runStep(`delete ${table}`, async () => {
      const { error } = await setupClient.from(table).delete().in('id', ids)
      if (error) throw error
    })
  }

  await deleteByIds('assignment_submissions', tracker.submissionIds)
  await deleteByIds('assignments', tracker.assignmentIds)
  await deleteByIds('student_enrollments', tracker.enrollmentIds)
  await deleteByIds('teacher_assignments', tracker.teacherAssignmentIds)
  await deleteByIds('classes', tracker.classIds)
  await deleteByIds('centre_memberships', tracker.membershipIds)
  await deleteByIds('centre_subscriptions', tracker.subscriptionIds)
  await deleteByIds('coaching_centres', tracker.centreIds)

  for (const userId of [...tracker.userIds].reverse()) {
    await runStep(`auth.admin.deleteUser(${userId})`, async () => {
      const { error } = await setupClient.auth.admin.deleteUser(userId)
      if (error && !/not found/i.test(error.message)) {
        throw error
      }
    })
  }

  if (errors.length > 0) {
    throw new Error(`Storage integration teardown encountered errors:\n- ${errors.join('\n- ')}`)
  }
}
