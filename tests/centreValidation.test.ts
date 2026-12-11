import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeCentreOnboardingChecklist,
  formatCentreStatusLabel,
  generateSlugFromName,
  validateBangladeshPhone,
  validateEmail,
  validateOptionalUrl,
  validateRegistrationStep1,
  validateRegistrationStep2,
  validateRegistrationStep3,
  validateSlug,
  type CentreRegistrationFormData,
} from '../src/lib/centreValidation.ts'

function makeValidForm(): CentreRegistrationFormData {
  return {
    name: 'Future Science Academy',
    name_bn: 'ফিউচার সায়েন্স একাডেমি',
    slug: 'future-science-academy',
    centre_type: 'academic',
    expected_student_count: '200',
    owner_name: 'Tariqul Islam',
    email: 'owner@futurescience.bd',
    phone: '01712345678',
    address: 'House 12, Road 4, Dhanmondi',
    district: 'Dhaka',
    website: 'https://futurescience.bd',
    plan_code: 'professional',
    accepted_terms: true,
  }
}

test('generateSlugFromName creates valid URL slugs', () => {
  assert.equal(generateSlugFromName('  Alpha Science Coaching! '), 'alpha-science-coaching')
  assert.equal(generateSlugFromName('ABC___123'), 'abc-123')
})

test('validateSlug rejects reserved, short, or malformed slugs', () => {
  assert.ok(validateSlug('ab'))
  assert.ok(validateSlug('super-admin'))
  assert.ok(validateSlug('register-centre'))
  assert.ok(validateSlug('Invalid_Slug'))
  assert.equal(validateSlug('future-academy-bd'), null)
})

test('validateBangladeshPhone accepts standard 01X numbers and rejects invalid ones', () => {
  assert.equal(validateBangladeshPhone('01712345678'), null)
  assert.equal(validateBangladeshPhone('+8801812-345678'), null)
  assert.ok(validateBangladeshPhone('01112345678')) // 011 is invalid prefix
  assert.ok(validateBangladeshPhone('12345'))
})

test('validateEmail and validateOptionalUrl enforce format rules', () => {
  assert.equal(validateEmail('director@coaching.com'), null)
  assert.ok(validateEmail('not-an-email'))
  assert.equal(validateOptionalUrl(''), null)
  assert.equal(validateOptionalUrl('https://shikkhangon.com'), null)
  assert.ok(validateOptionalUrl('ftp://invalid-scheme.com'))
})

test('multi-step validation passes on valid data and catches missing fields', () => {
  const valid = makeValidForm()
  assert.deepEqual(validateRegistrationStep1(valid), {})
  assert.deepEqual(validateRegistrationStep2(valid), {})
  assert.deepEqual(validateRegistrationStep3(valid), {})

  const invalid = {
    ...valid,
    name: 'A',
    slug: 'admin',
    expected_student_count: '-5',
    phone: '0000',
    accepted_terms: false,
  }
  const s1 = validateRegistrationStep1(invalid)
  const s2 = validateRegistrationStep2(invalid)
  const s3 = validateRegistrationStep3(invalid)
  assert.ok(s1.name && s1.slug && s1.expected_student_count)
  assert.ok(s2.phone)
  assert.ok(s3.accepted_terms)
})

test('computeCentreOnboardingChecklist tracks setup progress accurately', () => {
  const pendingResult = computeCentreOnboardingChecklist({
    status: 'pending_approval',
    name: 'Future Academy',
    phone_1: '01712345678',
    address_bn: 'Dhaka',
    address_en: null,
    district: 'Dhaka',
    tagline: null,
    brand_color: '#C83B22',
    student_id_prefix: 'STU',
    onboarding_completed: false,
  })
  assert.equal(pendingResult.completedCount, 2)
  assert.equal(pendingResult.percent, 50)

  const activeResult = computeCentreOnboardingChecklist({
    status: 'active',
    name: 'Future Academy',
    phone_1: '01712345678',
    address_bn: 'Dhaka',
    address_en: null,
    district: 'Dhaka',
    tagline: 'Learn Better',
    brand_color: '#C83B22',
    student_id_prefix: 'FSA',
    onboarding_completed: true,
  })
  assert.equal(activeResult.completedCount, 4)
  assert.equal(activeResult.percent, 100)
  assert.equal(formatCentreStatusLabel('pending_approval').tone, 'amber')
})
