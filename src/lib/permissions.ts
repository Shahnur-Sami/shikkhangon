import type {
  CentreMembership,
  StudyMaterial,
  TeacherAssignment,
  StudentEnrollment,
  AssignmentSubmission,
} from '../types/database'

/**
 * Pure frontend permission helpers mirroring PostgreSQL RLS rules.
 * Used for UI affordances & unit tests; database RLS remains the authoritative boundary.
 */

export function canTeacherEditOrDeleteMaterial(params: {
  membership: Pick<CentreMembership, 'centre_id' | 'user_id' | 'role' | 'status'> | null
  material: Pick<StudyMaterial, 'centre_id' | 'uploaded_by'>
}): boolean {
  const { membership, material } = params
  if (!membership || membership.status !== 'active') return false
  if (membership.centre_id !== material.centre_id) return false
  if (membership.role === 'centre_admin') return true
  if (membership.role === 'teacher') {
    return Boolean(material.uploaded_by && material.uploaded_by === membership.user_id)
  }
  return false
}

export function canTeacherAccessClass(params: {
  membership: Pick<CentreMembership, 'id' | 'centre_id' | 'role' | 'status'> | null
  assignments: Array<Pick<TeacherAssignment, 'centre_id' | 'teacher_membership_id' | 'class_id' | 'batch_id' | 'is_active'>>
  classId: string
  batchId?: string | null
}): boolean {
  const { membership, assignments, classId, batchId } = params
  if (!membership || membership.status !== 'active') return false
  if (membership.role === 'centre_admin') return true
  if (membership.role !== 'teacher') return false

  return assignments.some(
    (a) =>
      a.is_active &&
      a.centre_id === membership.centre_id &&
      a.teacher_membership_id === membership.id &&
      a.class_id === classId &&
      (!a.batch_id || !batchId || a.batch_id === batchId)
  )
}

export function canStudentAccessClassResource(params: {
  membership: Pick<CentreMembership, 'id' | 'centre_id' | 'role' | 'status'> | null
  enrollments: Array<Pick<StudentEnrollment, 'centre_id' | 'student_membership_id' | 'class_id' | 'batch_id' | 'status'>>
  resourceCentreId: string
  resourceClassId: string | null | undefined
  resourceBatchId?: string | null
}): boolean {
  const { membership, enrollments, resourceCentreId, resourceClassId, resourceBatchId } = params
  if (!membership || membership.status !== 'active' || membership.role !== 'student') return false
  if (membership.centre_id !== resourceCentreId) return false
  if (!resourceClassId) return true

  return enrollments.some(
    (e) =>
      e.status === 'active' &&
      e.centre_id === membership.centre_id &&
      e.student_membership_id === membership.id &&
      e.class_id === resourceClassId &&
      (!resourceBatchId || !e.batch_id || e.batch_id === resourceBatchId)
  )
}

export function canStudentViewSubmission(params: {
  userId: string
  centreId: string
  submission: Pick<AssignmentSubmission, 'centre_id' | 'student_id'>
}): boolean {
  return params.submission.centre_id === params.centreId && params.submission.student_id === params.userId
}
