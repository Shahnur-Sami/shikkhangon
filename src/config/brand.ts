/**
 * Official Shikkhangon (শিক্ষাঙ্গন) Brand Configuration.
 * Centralized brand identity prepared for all platform surfaces,
 * portals, metadata, and email templates.
 */

export const BRAND = {
  nameEn: import.meta.env.VITE_APP_NAME || 'Shikkhangon',
  nameBn: import.meta.env.VITE_APP_NAME_BN || 'শিক্ষাঙ্গন',
  displayName: 'Shikkhangon · শিক্ষাঙ্গন',
  taglineEn: 'Smart Coaching Centre Management Platform',
  taglineBn: 'স্মার্ট কোচিং সেন্টার ম্যানেজমেন্ট প্ল্যাটফর্ম',
  currencySymbol: '৳',
  currencyCode: 'BDT',
  country: 'Bangladesh',
  faviconPath: '/favicon.svg',

  /** Format browser tab title consistently across portals. */
  formatPageTitle: (pageTitle?: string, centreName?: string) => {
    const parts = [pageTitle, centreName, 'Shikkhangon (শিক্ষাঙ্গন)'].filter(Boolean)
    return parts.join(' | ')
  },

  /** Surface-specific branding labels (prepared for Phase 2–4 UI integration). */
  surfaces: {
    landing: {
      titleEn: 'Shikkhangon — Multi-Tenant Coaching Management SaaS',
      titleBn: 'শিক্ষাঙ্গন — আধুনিক কোচিং সেন্টার ম্যানেজমেন্ট প্ল্যাটফর্ম',
      subtitleEn: 'Run admissions, batches, materials, attendance, exams, and fees from one platform.',
      subtitleBn: 'ভর্তি, ব্যাচ, স্টাডি ম্যাটেরিয়াল, উপস্থিতি, পরীক্ষা ও বেতন — সবকিছু এক প্ল্যাটফর্মে।',
    },
    auth: {
      loginTitleEn: 'Sign in to Shikkhangon',
      loginTitleBn: 'শিক্ষাঙ্গন-এ লগইন করুন',
      registerTitleEn: 'Create your Shikkhangon account',
      registerTitleBn: 'শিক্ষাঙ্গন অ্যাকাউন্ট তৈরি করুন',
      registerCentreTitleEn: 'Register your coaching centre on Shikkhangon',
      registerCentreTitleBn: 'শিক্ষাঙ্গন-এ আপনার কোচিং সেন্টার নিবন্ধন করুন',
    },
    superAdmin: {
      labelEn: 'Shikkhangon Super Admin',
      labelBn: 'শিক্ষাঙ্গন সুপার অ্যাডমিন',
      badge: 'Platform Owner',
    },
    centreAdmin: {
      labelEn: 'Centre Admin Portal',
      labelBn: 'সেন্টার অ্যাডমিন পোর্টাল',
      poweredByEn: 'Powered by Shikkhangon',
      poweredByBn: 'পরিচালনায় শিক্ষাঙ্গন',
    },
    teacher: {
      labelEn: 'Teacher Portal',
      labelBn: 'শিক্ষক পোর্টাল',
      poweredByEn: 'Powered by Shikkhangon',
      poweredByBn: 'পরিচালনায় শিক্ষাঙ্গন',
    },
    student: {
      labelEn: 'Student Portal',
      labelBn: 'শিক্ষার্থী পোর্টাল',
      poweredByEn: 'Powered by Shikkhangon',
      poweredByBn: 'পরিচালনায় শিক্ষাঙ্গন',
    },
  },

  /** Email metadata & subject prefixes for transactional & auth templates. */
  email: {
    senderNameEn: 'Shikkhangon',
    senderNameBn: 'শিক্ষাঙ্গন',
    subjectPrefix: '[Shikkhangon | শিক্ষাঙ্গন]',
    footerEn: 'Sent by Shikkhangon — Coaching Centre Management Platform for Bangladesh.',
    footerBn: 'প্রেরিত: শিক্ষাঙ্গন — বাংলাদেশের কোচিং সেন্টার ম্যানেজমেন্ট প্ল্যাটফর্ম।',
    templates: {
      welcome: {
        subjectEn: 'Welcome to Shikkhangon (শিক্ষাঙ্গন)',
        subjectBn: 'শিক্ষাঙ্গন-এ স্বাগতম',
      },
      centreApproved: {
        subjectEn: 'Your coaching centre is approved on Shikkhangon',
        subjectBn: 'শিক্ষাঙ্গন-এ আপনার কোচিং সেন্টার অনুমোদিত হয়েছে',
      },
      invitation: {
        subjectEn: 'You are invited to join a coaching centre on Shikkhangon',
        subjectBn: 'শিক্ষাঙ্গন-এ একটি কোচিং সেন্টারে যোগদানের আমন্ত্রণ',
      },
      subscriptionReminder: {
        subjectEn: 'Shikkhangon subscription renewal reminder',
        subjectBn: 'শিক্ষাঙ্গন সাবস্ক্রিপশন নবায়নের অনুস্মারক',
      },
    },
  },
} as const

export type BrandConfig = typeof BRAND
