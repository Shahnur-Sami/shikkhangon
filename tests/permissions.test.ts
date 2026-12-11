import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canStudentAccessClassResource,
  canStudentViewSubmission,
  canTeacherAccessClass,
  canTeacherEditOrDeleteMaterial,
} from '../src/lib/permissions.ts'

test('Centre isolation & Teacher material ownership permissions', () => {
  const teacherA = {
    centre_id: 'centre-a',
    user_id: 'user-t1',
    role: 'teacher' as const,
    status: 'active' as const,
  }
  const adminA = {
    centre_id: 'centre-a',
    user_id: 'user-admin',
    role: 'centre_admin' as const,
    status: 'active' as const,
  }

  // Own material in same centre -> allowed
  assert.equal(
    canTeacherEditOrDeleteMaterial({
      membership: teacherA,
      material: { centre_id: 'centre-a', uploaded_by: 'user-t1' },
    }),
    true
  )

  // Another teacher's material in same centre -> denied
  assert.equal(
    canTeacherEditOrDeleteMaterial({
      membership: teacherA,
      material: { centre_id: 'centre-a', uploaded_by: 'user-t2' },
    }),
    false
  )

  // Material in another centre -> denied even for admin of centre-a
  assert.equal(
    canTeacherEditOrDeleteMaterial({
      membership: adminA,
      material: { centre_id: 'centre-b', uploaded_by: 'user-admin' },
    }),
    false
  )

  // Centre Admin can modify any material in their own centre
  assert.equal(
    canTeacherEditOrDeleteMaterial({
      membership: adminA,
      material: { centre_id: 'centre-a', uploaded_by: 'user-t2' },
    }),
    true
  )
})

test('Teacher assignment permissions enforce class & batch boundaries', () => {
  const teacherMembership = {
    id: 'mem-t1',
    centre_id: 'centre-a',
    role: 'teacher' as const,
    status: 'active' as const,
  }
  const assignments = [
    {
      centre_id: 'centre-a',
      teacher_membership_id: 'mem-t1',
      class_id: 'class-9',
      batch_id: 'batch-morning',
      is_active: true,
    },
  ]

  assert.equal(
    canTeacherAccessClass({
      membership: teacherMembership,
      assignments,
      classId: 'class-9',
      batchId: 'batch-morning',
    }),
    true
  )
  assert.equal(
    canTeacherAccessClass({
      membership: teacherMembership,
      assignments,
      classId: 'class-9',
      batchId: 'batch-evening',
    }),
    false
  )
  assert.equal(
    canTeacherAccessClass({
      membership: teacherMembership,
      assignments,
      classId: 'class-10',
    }),
    false
  )
})

test('Student enrollment restrictions & submission ownership', () => {
  const studentMembership = {
    id: 'mem-s1',
    centre_id: 'centre-a',
    role: 'student' as const,
    status: 'active' as const,
  }
  const enrollments = [
    {
      centre_id: 'centre-a',
      student_membership_id: 'mem-s1',
      class_id: 'class-9',
      batch_id: null,
      status: 'active' as const,
    },
  ]

  assert.equal(
    canStudentAccessClassResource({
      membership: studentMembership,
      enrollments,
      resourceCentreId: 'centre-a',
      resourceClassId: 'class-9',
    }),
    true
  )
  assert.equal(
    canStudentAccessClassResource({
      membership: studentMembership,
      enrollments,
      resourceCentreId: 'centre-a',
      resourceClassId: 'class-10',
    }),
    false
  )
  assert.equal(
    canStudentAccessClassResource({
      membership: studentMembership,
      enrollments,
      resourceCentreId: 'centre-b',
      resourceClassId: null,
    }),
    false
  )

  assert.equal(
    canStudentViewSubmission({
      userId: 'user-s1',
      centreId: 'centre-a',
      submission: { centre_id: 'centre-a', student_id: 'user-s1' },
    }),
    true
  )
  assert.equal(
    canStudentViewSubmission({
      userId: 'user-s1',
      centreId: 'centre-a',
      submission: { centre_id: 'centre-a', student_id: 'user-s2' },
    }),
    false
  )
})
