export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'teacher' | 'student';
  isActive: boolean;
  canAccessAllClasses: boolean;
  studentId?: string;
  teacherId?: string;
  adminId?: string;
}

export interface GradeRule {
  grade: string;
  minPercentage: number;
  gpaPoint: number;
  label: string;
}

export interface InstitutionConfig {
  institutionName: string;
  attendanceThreshold: number;
  nearThresholdMargin: number;
  defaultPassingPercentage: number;
  gradeScale: GradeRule[];
}

export interface AcademicSession {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: number;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  head_name?: string;
}

export interface Course {
  id: string;
  department_id: string;
  code: string;
  name: string;
  duration_semesters: number;
}

export interface Section {
  id: string;
  semester_id: string;
  department_id: string;
  name: string;
  semester_number: number;
  course_id: string;
  academic_session_id: string;
}

export interface Subject {
  id: string;
  course_id: string;
  department_id: string;
  semester_number: number;
  code: string;
  name: string;
  credits: number;
  planned_classes: number;
}

export interface FilterMeta {
  sessions: AcademicSession[];
  departments: Department[];
  courses: Course[];
  semesters: Array<{ id: string; academic_session_id: string; course_id: string; semester_number: number; label: string }>;
  sections: Section[];
  subjects: Subject[];
  assignedSectionSubjects: Array<{ subject_id: string; section_id: string }>;
  config: InstitutionConfig;
}

export interface StudentMetricSummary {
  studentId: string;
  userId: string;
  fullName: string;
  email: string;
  rollNumber: string;
  enrollmentNumber: string;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  semesterId: string;
  semesterNumber: number;
  semesterLabel: string;
  sectionId: string;
  sectionName: string;
  academicSessionId: string;
  status: string;
  totalClasses: number;
  attendedClasses: number;
  absentClasses: number;
  attendancePercentage: number | null;
  attendanceStatus: string;
  academicAverage: number | null;
  grade: string;
  gpaPoint: number;
  assessmentsCount: number;
}

export async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export function getInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Mrs\.)\s+/i, '')
    .trim()
    .split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
