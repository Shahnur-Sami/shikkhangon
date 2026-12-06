// Database types matching Supabase schema

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  role: 'student' | 'admin' | 'teacher';
  student_id: string | null;
  class_name: string | null;
  batch: string | null;
  school: string | null;
  admission_date: string | null;
  account_status: 'pending' | 'active' | 'suspended';
  created_at: string;
  updated_at: string;
}

export interface Teacher {
  id: string;
  name: string;
  name_bn?: string | null;
  university: string;
  department: string;
  short_code: string | null;
  designation?: string | null;
  qualification?: string | null;
  experience?: string | null;
  is_ex_bgcian: boolean;
  bio: string | null;
  photo_url: string | null;
  phone: string | null;
  email: string | null;
  subjects: string[];
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  name_bn: string;
  name_en: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface StudyMaterial {
  id: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  subject?: Subject;
  chapter: string | null;
  class_name: string | null;
  material_type: 'class_notes' | 'pdf_notes' | 'lecture_slides' | 'question_paper' | 'model_test' | 'question_bank' | 'other';
  file_path: string;
  file_name: string;
  file_size: number | null;
  upload_date?: string | null;
  uploaded_by: string | null;
  uploader?: Profile;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Notice {
  id: string;
  title: string;
  content: string;
  category: 'general' | 'examination' | 'class_schedule' | 'holiday' | 'admission' | 'results' | 'important';
  is_pinned: boolean;
  is_published: boolean;
  notice_date?: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  published_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Assignment {
  id: string;
  title: string;
  instructions: string | null;
  subject_id: string | null;
  subject?: Subject;
  class_name: string | null;
  batch: string | null;
  deadline: string | null;
  max_marks?: number | null;
  file_path: string | null;
  file_name: string | null;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssignmentSubmission {
  id: string;
  assignment_id: string;
  assignment?: Assignment;
  student_id: string;
  student?: Profile;
  file_path: string;
  file_name: string;
  file_size: number | null;
  submitted_at: string;
  is_late: boolean;
  is_reviewed: boolean;
  marks?: number | null;
  max_marks?: number | null;
  feedback_released?: boolean;
  reviewed_at?: string | null;
  admin_remarks: string | null;
  updated_at: string;
}

export interface StudentFeedback {
  id: string;
  student_id: string;
  student?: Profile;
  category: 'teaching_quality' | 'study_materials' | 'class_environment' | 'subject_difficulty' | 'suggestions' | 'general';
  rating: number;
  message: string;
  is_anonymous: boolean;
  is_reviewed: boolean;
  admin_response: string | null;
  is_approved_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdmissionInquiry {
  id: string;
  student_name: string;
  guardian_name: string | null;
  phone: string;
  school: string | null;
  class_name: string | null;
  subjects: string[];
  message: string | null;
  is_reviewed: boolean;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface WebsiteSetting {
  id: string;
  key: string;
  value: string | null;
  description: string | null;
  updated_at: string;
}

export interface NoticeRead {
  id: string;
  notice_id: string;
  student_id: string;
  read_at: string;
}
