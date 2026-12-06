# Vector Academy — Complete Coaching Centre Platform

**A Direction to Excellence** | নবম শ্রেণীর বিজ্ঞান বিভাগের কোচিং সেন্টার

A full-stack coaching centre website and student management platform built with React, Vite, TypeScript, Tailwind CSS, and Supabase.

---

## 🚀 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, TypeScript |
| Styling | Tailwind CSS (custom `cream/#C83B22/#151518` palette) |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth + Google OAuth |
| Storage | Supabase Storage |
| Icons | Lucide React |
| Routing | React Router v6 |
| Notifications | React Hot Toast |

---

## 📁 Project Structure

```
vector-academy/
├── src/
│   ├── App.tsx                    # Router and app entry
│   ├── main.tsx
│   ├── index.css                  # Global styles + Tailwind
│   ├── contexts/
│   │   └── AuthContext.tsx        # Auth state + Google OAuth
│   ├── lib/
│   │   └── supabase.ts            # Supabase client
│   ├── types/
│   │   └── database.ts            # TypeScript DB types
│   ├── components/
│   │   ├── Navbar.tsx
│   │   ├── Footer.tsx
│   │   ├── LoadingSpinner.tsx
│   │   ├── ProtectedRoute.tsx     # Student guard
│   │   └── AdminRoute.tsx         # Admin-only guard
│   ├── pages/
│   │   ├── HomePage.tsx           # Public hero + teachers + subjects
│   │   ├── AboutPage.tsx
│   │   ├── SubjectsPage.tsx
│   │   ├── TeachersPage.tsx
│   │   ├── AdmissionPage.tsx      # Inquiry form
│   │   ├── ContactPage.tsx
│   │   ├── LoginPage.tsx          # Google OAuth login
│   │   ├── AuthCallbackPage.tsx
│   │   ├── student/
│   │   │   ├── StudentLayout.tsx  # Sidebar layout
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Materials.tsx      # Study material library
│   │   │   ├── Notices.tsx
│   │   │   ├── Assignments.tsx    # Submit + status
│   │   │   ├── Profile.tsx
│   │   │   └── Feedback.tsx
│   │   └── admin/
│   │       ├── AdminLayout.tsx
│   │       ├── Dashboard.tsx      # Stats overview
│   │       ├── Students.tsx       # Approve/suspend
│   │       ├── Materials.tsx      # Upload + manage
│   │       ├── Notices.tsx        # Create/pin/publish
│   │       ├── Assignments.tsx    # Create + view submissions
│   │       ├── Teachers.tsx       # Teacher profiles
│   │       ├── Feedback.tsx       # Review feedback
│   │       ├── Inquiries.tsx      # Admission requests
│   │       └── Settings.tsx       # Website config
├── supabase/
│   └── migration.sql              # Full DB schema + RLS policies
├── public/
│   └── favicon.svg
├── index.html
├── .env.example
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── tsconfig.json
```

---

## ⚙️ Installation & Setup

### 1. Install dependencies

```bash
cd vector-academy
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

**Where to find these values:**
- Go to [supabase.com](https://supabase.com) → Your Project → Settings → API
- Copy **Project URL** → `VITE_SUPABASE_URL`
- Copy **anon public** key → `VITE_SUPABASE_ANON_KEY`

> ⚠️ Never use the `service_role` key in frontend code.

---

## 🗄️ Supabase Database Setup

### Step 1: Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and sign in
2. Create a new project
3. Wait for the project to initialize

### Step 2: Run the migration

1. In your Supabase dashboard, go to **SQL Editor**
2. Open the file: `supabase/migration.sql`
3. Copy the entire content and paste it into the SQL Editor
4. Click **Run**

This will create:
- All database tables with relationships
- Row Level Security (RLS) policies
- Storage buckets and storage policies
- Student ID auto-generation function
- Auto-profile creation trigger

### Step 3: Create storage buckets (if not auto-created)

Go to **Storage** in Supabase and create these buckets:

| Bucket Name | Public | Purpose |
|-------------|--------|---------|
| `study-materials` | ❌ Private | PDF notes, question banks |
| `assignment-submissions` | ❌ Private | Student submissions (admin-only access) |
| `assignments` | ❌ Private | Assignment files |
| `teachers` | ✅ Public | Teacher profile photos |

---

## 🔐 Google OAuth Setup

### Step 1: Create Google OAuth credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a new project or select existing
3. Go to **APIs & Services** → **Credentials**
4. Click **Create Credentials** → **OAuth 2.0 Client IDs**
5. Application type: **Web application**
6. Add Authorized redirect URIs:
   ```
   https://your-project-id.supabase.co/auth/v1/callback
   ```
7. Copy the **Client ID** and **Client Secret**

### Step 2: Configure in Supabase

1. Go to Supabase → **Authentication** → **Providers**
2. Find **Google** and enable it
3. Paste your Client ID and Client Secret
4. Save

### Step 3: Add site URL

1. Go to Supabase → **Authentication** → **URL Configuration**
2. Set **Site URL** to your domain (e.g., `https://vector-academy.vercel.app`)
3. Add Redirect URLs:
   ```
   http://localhost:5173/auth/callback
   https://your-domain.com/auth/callback
   ```

---

## 👑 Set Up Your Admin Account

After deploying and signing in with Google:

1. Go to Supabase → **SQL Editor**
2. Run this query (replace with your Gmail):

```sql
UPDATE public.profiles
SET role = 'admin', account_status = 'active'
WHERE email = 'your-email@gmail.com';
```

Now go to `/admin/dashboard` to access the admin panel.

---

## 🏃 Development

```bash
npm run dev
```

The app will be available at `http://localhost:5173`

---

## 🏗️ Build

```bash
npm run build
```

---

## 🌐 Deployment on Vercel

### Option 1: Vercel CLI

```bash
npm install -g vercel
vercel --prod
```

### Option 2: Vercel Dashboard

1. Push your code to GitHub
2. Go to [vercel.com](https://vercel.com)
3. Import your repository
4. Add environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Deploy

### Option 3: Netlify

Same process — add env vars and deploy. Build command: `npm run build`, output: `dist/`.

---

## 🔒 Security Architecture

### Row Level Security (RLS)

All database tables use Supabase RLS:

| Feature | Student | Admin |
|---------|---------|-------|
| View own profile | ✅ | ✅ All |
| View study materials | ✅ (active only) | ✅ |
| View notices | ✅ (published) | ✅ All |
| Submit assignments | ✅ Own only | ✅ |
| View submissions | ❌ Own status only | ✅ All |
| Download submitted files | ❌ | ✅ |
| Manage students | ❌ | ✅ |
| Upload materials | ❌ | ✅ |

### Assignment Submission Privacy

The most critical security rule: **students CANNOT view each other's assignment submissions**.

Enforced at three layers:
1. **Database RLS** — `SELECT` policy only allows `student_id = auth.uid()`
2. **Storage policy** — Only admins can download from `assignment-submissions` bucket
3. **Frontend** — Submissions list is only shown in the admin panel

### Role Protection

- Roles are stored in the database, not in JWT tokens or localStorage
- Students cannot update their own `role` column (RLS enforces this)
- Admin checks use a database function `is_admin()` that queries the `profiles` table

---

## 📋 Features Checklist

### Public Website
- [x] Hero section matching banner design
- [x] Subject cards (পদার্থবিজ্ঞান, রসায়ন, উচ্চতর গণিত, সাধারণ গণিত)
- [x] Teacher profiles (Mohammad Fahad, Shahnur Alam, Wasif Rohan, Bijoy Das)
- [x] Admission inquiry form
- [x] Contact page with clickable phone numbers
- [x] Bengali and English content
- [x] Cream/Red/Dark branding matching the poster
- [x] Fully responsive (mobile-first)
- [x] Google Fonts: Hind Siliguri

### Authentication
- [x] Google OAuth via Supabase
- [x] Auto-profile creation on first login
- [x] Auto-generated Student ID (VA-YEAR-XXXX)
- [x] Protected student routes
- [x] Protected admin routes
- [x] Account status check

### Student Dashboard
- [x] Welcome with name and Student ID
- [x] Latest notices widget
- [x] Recent study materials
- [x] Active assignments
- [x] Mobile-responsive sidebar

### Study Materials
- [x] Search and filter by subject/type
- [x] Secure signed URL download
- [x] 7 material types

### Notices
- [x] 7 categories
- [x] Pinned notices
- [x] Published/draft states

### Assignments
- [x] File upload submission
- [x] Status: Not Submitted / Submitted / Late / Deadline Passed
- [x] Admin-only submission viewing
- [x] Submission review with remarks

### Admin Panel
- [x] Dashboard stats
- [x] Student approve/suspend
- [x] CSV export
- [x] Material upload
- [x] Notice create/publish/pin
- [x] Assignment create + submissions
- [x] Teacher profiles (add/edit/photo)
- [x] Feedback review + response
- [x] Admission inquiry management
- [x] Website settings panel

---

## 📞 Contact Information

- **Phone 1:** 01979-615751
- **Phone 2:** 01894-344685
- **Location:** বিজিসির দক্ষিণ গেইটের বিপরীত পাশে (Opposite the South Gate of BGC)

---

## 🛠️ Future Modules (Architecture Ready)

The database schema is designed to support:
- Class routine management
- Attendance tracking
- Examination calendar
- Online MCQ tests
- Student results and grades
- Performance reports
- Teacher dashboard

---

*Built with ❤️ for Vector Academy — A Direction to Excellence*
