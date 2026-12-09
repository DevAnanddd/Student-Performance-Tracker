import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.EDUTRACK_DB_PATH || path.join(DATA_DIR, 'edutrack.sqlite');

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
      is_active INTEGER NOT NULL DEFAULT 1,
      can_access_all_classes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academic_sessions (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_current INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      head_name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      duration_semesters INTEGER NOT NULL DEFAULT 8,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS semesters (
      id TEXT PRIMARY KEY,
      academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      semester_number INTEGER NOT NULL CHECK (semester_number BETWEEN 1 AND 12),
      label TEXT NOT NULL,
      UNIQUE (academic_session_id, course_id, semester_number)
    );

    CREATE TABLE IF NOT EXISTS sections (
      id TEXT PRIMARY KEY,
      semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 60,
      UNIQUE (semester_id, name)
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      semester_number INTEGER NOT NULL,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      credits INTEGER NOT NULL DEFAULT 4,
      planned_classes INTEGER NOT NULL DEFAULT 45,
      assessment_structure TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      roll_number TEXT UNIQUE NOT NULL,
      enrollment_number TEXT UNIQUE NOT NULL,
      department_id TEXT NOT NULL REFERENCES departments(id),
      course_id TEXT NOT NULL REFERENCES courses(id),
      semester_id TEXT NOT NULL REFERENCES semesters(id),
      section_id TEXT NOT NULL REFERENCES sections(id),
      academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id),
      admission_year INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'probation', 'graduated', 'inactive'))
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      faculty_code TEXT UNIQUE NOT NULL,
      department_id TEXT NOT NULL REFERENCES departments(id),
      designation TEXT NOT NULL,
      specialization TEXT
    );

    CREATE TABLE IF NOT EXISTS administrators (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      admin_code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
      academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      enrolled_at TEXT NOT NULL,
      UNIQUE (student_id, subject_id, academic_session_id)
    );

    CREATE TABLE IF NOT EXISTS faculty_assignments (
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
      academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      UNIQUE (teacher_id, subject_id, section_id, academic_session_id)
    );

    CREATE TABLE IF NOT EXISTS class_sessions (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
      teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE RESTRICT,
      academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      session_date TEXT NOT NULL,
      slot_label TEXT NOT NULL DEFAULT 'Morning',
      topic TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      UNIQUE (subject_id, section_id, session_date, slot_label)
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      class_session_id TEXT NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
      recorded_by TEXT NOT NULL REFERENCES users(id),
      modified_by TEXT REFERENCES users(id),
      modification_reason TEXT,
      recorded_at TEXT NOT NULL,
      modified_at TEXT,
      UNIQUE (class_session_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
      academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      assessment_type TEXT NOT NULL CHECK (assessment_type IN ('assignment', 'quiz', 'internal', 'mid_semester', 'practical', 'project', 'end_semester')),
      max_marks REAL NOT NULL CHECK (max_marks > 0),
      passing_marks REAL NOT NULL CHECK (passing_marks >= 0),
      weightage REAL NOT NULL DEFAULT 100,
      due_date TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS marks (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      marks_obtained REAL NOT NULL CHECK (marks_obtained >= 0),
      remarks TEXT,
      entered_by TEXT NOT NULL REFERENCES users(id),
      modified_by TEXT REFERENCES users(id),
      updated_at TEXT NOT NULL,
      UNIQUE (assessment_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('attendance_warning', 'marks_published', 'exam_scheduled', 'deadline', 'attendance_updated', 'academic_alert')),
      severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      related_entity_type TEXT,
      related_entity_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT NOT NULL REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      reason TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academic_events (
      id TEXT PRIMARY KEY,
      academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      department_id TEXT REFERENCES departments(id),
      subject_id TEXT REFERENCES subjects(id),
      section_id TEXT REFERENCES sections(id),
      event_type TEXT NOT NULL CHECK (event_type IN ('examination', 'assignment_deadline', 'academic_milestone', 'scheduled_class')),
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      time_range TEXT,
      location TEXT,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS institution_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance_records(student_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_session ON attendance_records(class_session_id);
    CREATE INDEX IF NOT EXISTS idx_class_sessions_lookup ON class_sessions(section_id, subject_id, session_date);
    CREATE INDEX IF NOT EXISTS idx_marks_student ON marks(student_id);
    CREATE INDEX IF NOT EXISTS idx_marks_assessment ON marks(assessment_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);
}
