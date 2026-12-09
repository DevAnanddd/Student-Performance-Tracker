import crypto from 'node:crypto';
import { db } from './db.ts';
import { hashPassword } from './security.ts';
import { DEFAULT_INSTITUTION_CONFIG } from './calculations.ts';

// Deterministic pseudo-random generator for reproducible demonstration datasets
function createRng(seed = 20261209) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Priya', 'Vikram', 'Meera', 'Siddharth', 'Kavya',
  'Aditya', 'Nandini', 'Karan', 'Ishita', 'Arjun', 'Sneha', 'Dev', 'Riya',
  'Nikhil', 'Pooja', 'Harsh', 'Tanvi', 'Pranav', 'Divya', 'Yash', 'Shruti',
  'Manav', 'Aishwarya', 'Kunal', 'Neha', 'Rahul', 'Sanya', 'Varun', 'Aditi',
  'Gaurav', 'Ritika', 'Abhishek', 'Swati', 'Tarun', 'Bhavna', 'Samar', 'Kritika',
  'Daniel', 'Hannah', 'Lucas', 'Maya', 'Ethan', 'Sophia', 'Liam', 'claire',
  'Noah', 'Grace', 'Oliver', 'Zara', 'Samuel', 'Elena', 'Benjamin', 'Nadia',
];

const LAST_NAMES = [
  'Kulkarni', 'Sharma', 'Patel', 'Nair', 'Deshmukh', 'Verma', 'Iyer', 'Gupta',
  'Menon', 'Joshi', 'Reddy', 'Kapoor', 'Bhatia', 'Chauhan', 'Rao', 'Mehta',
  'Malhotra', 'Banerjee', 'Kamble', 'Trivedi', 'Saxena', 'Agarwal', 'Tiwari', 'Srinivasan',
  'Sen', 'Chatterjee', 'Bose', 'Kaur', 'Gill', 'Mishra', 'Pandey', 'Rastogi',
  'Bennett', 'Hayes', 'Brooks', 'Foster', 'Morgan', 'Reed', 'Cole', 'Ward',
];

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function seedDatabase(): void {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const rng = createRng(20261209);
  const now = '2026-12-09T08:00:00.000Z';

  // Hash demo passwords once per role to keep seeding fast while using real scrypt hashes
  const adminPasswordHash = hashPassword('EduTrack#Admin26');
  const teacherPasswordHash = hashPassword('EduTrack#Faculty26');
  const studentPasswordHash = hashPassword('EduTrack#Student26');

  db.exec('BEGIN;');
  try {
    // 0. Institution Settings
    db.prepare('INSERT INTO institution_settings (key, value, updated_at) VALUES (?, ?, ?)').run(
      'config',
      JSON.stringify(DEFAULT_INSTITUTION_CONFIG),
      now
    );

    // 1. Academic Sessions
    const sessions = [
      { id: 'sess-2025', name: '2025-26', start: '2025-08-01', end: '2026-05-30', current: 0 },
      { id: 'sess-2026', name: '2026-27 (Odd)', start: '2026-08-01', end: '2026-12-31', current: 1 },
    ];
    for (const s of sessions) {
      db.prepare(
        'INSERT INTO academic_sessions (id, name, start_date, end_date, is_current, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(s.id, s.name, s.start, s.end, s.current, now);
    }

    // 2. Departments (5)
    const departments = [
      { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', head: 'Dr. Rajeev Narayanan' },
      { id: 'dept-it', code: 'IT', name: 'Information Technology', head: 'Dr. Sunita Krishnan' },
      { id: 'dept-ece', code: 'ECE', name: 'Electronics & Communication', head: 'Dr. Arvind Bhardwaj' },
      { id: 'dept-me', code: 'ME', name: 'Mechanical Engineering', head: 'Dr. Prakash Kulkarni' },
      { id: 'dept-ce', code: 'CE', name: 'Civil & Structural Engineering', head: 'Dr. Madhuri Gokhale' },
    ];
    for (const d of departments) {
      db.prepare(
        'INSERT INTO departments (id, code, name, head_name, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(d.id, d.code, d.name, d.head, now);
    }

    // 3. Courses (4)
    const courses = [
      { id: 'crs-btech-cse', dept: 'dept-cse', code: 'BTECH-CSE', name: 'B.Tech Computer Science', dur: 8 },
      { id: 'crs-btech-it', dept: 'dept-it', code: 'BTECH-IT', name: 'B.Tech Information Tech', dur: 8 },
      { id: 'crs-btech-ece', dept: 'dept-ece', code: 'BTECH-ECE', name: 'B.Tech Electronics', dur: 8 },
      { id: 'crs-btech-me', dept: 'dept-me', code: 'BTECH-ME', name: 'B.Tech Mechanical', dur: 8 },
      { id: 'crs-btech-ce', dept: 'dept-ce', code: 'BTECH-CE', name: 'B.Tech Civil', dur: 8 },
      { id: 'crs-bca', dept: 'dept-it', code: 'BCA', name: 'BCA Applied Computing', dur: 6 },
      { id: 'crs-mca', dept: 'dept-cse', code: 'MCA', name: 'MCA Systems & Cloud', dur: 4 },
      { id: 'crs-mba', dept: 'dept-it', code: 'MBA', name: 'MBA Tech Management', dur: 4 },
    ];
    for (const c of courses) {
      db.prepare(
        'INSERT INTO courses (id, department_id, code, name, duration_semesters, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(c.id, c.dept, c.code, c.name, c.dur, now);
    }

    // 4. Semesters
    const semesters = [
      { id: 'sem-cse-3', sess: 'sess-2026', crs: 'crs-btech-cse', num: 3, label: 'Semester 3' },
      { id: 'sem-cse-5', sess: 'sess-2026', crs: 'crs-btech-cse', num: 5, label: 'Semester 5' },
      { id: 'sem-it-3', sess: 'sess-2026', crs: 'crs-btech-it', num: 3, label: 'Semester 3' },
      { id: 'sem-ece-3', sess: 'sess-2026', crs: 'crs-btech-ece', num: 3, label: 'Semester 3' },
      { id: 'sem-me-3', sess: 'sess-2026', crs: 'crs-btech-me', num: 3, label: 'Semester 3' },
      { id: 'sem-ce-3', sess: 'sess-2026', crs: 'crs-btech-ce', num: 3, label: 'Semester 3' },
      { id: 'sem-bca-3', sess: 'sess-2026', crs: 'crs-bca', num: 3, label: 'Semester 3' },
      { id: 'sem-mca-1', sess: 'sess-2026', crs: 'crs-mca', num: 1, label: 'Semester 1' },
      { id: 'sem-mba-1', sess: 'sess-2026', crs: 'crs-mba', num: 1, label: 'Semester 1' },
    ];
    for (const sm of semesters) {
      db.prepare(
        'INSERT INTO semesters (id, academic_session_id, course_id, semester_number, label) VALUES (?, ?, ?, ?, ?)'
      ).run(sm.id, sm.sess, sm.crs, sm.num, sm.label);
    }

    // 5. Sections (12 sections, ~10 students per section = 120 students)
    const sections = [
      { id: 'sec-cse-3a', sem: 'sem-cse-3', dept: 'dept-cse', crs: 'crs-btech-cse', num: 3, name: 'CSE 3A', count: 14 },
      { id: 'sec-cse-3b', sem: 'sem-cse-3', dept: 'dept-cse', crs: 'crs-btech-cse', num: 3, name: 'CSE 3B', count: 12 },
      { id: 'sec-cse-5a', sem: 'sem-cse-5', dept: 'dept-cse', crs: 'crs-btech-cse', num: 5, name: 'CSE 5A', count: 12 },
      { id: 'sec-it-3a', sem: 'sem-it-3', dept: 'dept-it', crs: 'crs-btech-it', num: 3, name: 'IT 3A', count: 12 },
      { id: 'sec-ece-3a', sem: 'sem-ece-3', dept: 'dept-ece', crs: 'crs-btech-ece', num: 3, name: 'ECE 3A', count: 12 },
      { id: 'sec-me-3a', sem: 'sem-me-3', dept: 'dept-me', crs: 'crs-btech-me', num: 3, name: 'ME 3A', count: 12 },
      { id: 'sec-ce-3a', sem: 'sem-ce-3', dept: 'dept-ce', crs: 'crs-btech-ce', num: 3, name: 'CE 3A', count: 10 },
      { id: 'sec-bca-3a', sem: 'sem-bca-3', dept: 'dept-it', crs: 'crs-bca', num: 3, name: 'BCA 3A', count: 12 },
      { id: 'sec-mca-1a', sem: 'sem-mca-1', dept: 'dept-cse', crs: 'crs-mca', num: 1, name: 'MCA 1A', count: 12 },
      { id: 'sec-mba-1a', sem: 'sem-mba-1', dept: 'dept-it', crs: 'crs-mba', num: 1, name: 'MBA 1A', count: 12 },
    ];
    for (const sc of sections) {
      db.prepare(
        'INSERT INTO sections (id, semester_id, department_id, name, capacity) VALUES (?, ?, ?, ?, ?)'
      ).run(sc.id, sc.sem, sc.dept, sc.name, 60);
    }

    // 6. Subjects (18 subjects)
    const defaultStruct = JSON.stringify({
      assignment: 10,
      quiz: 10,
      internal: 15,
      mid_semester: 25,
      practical: 15,
      end_semester: 25,
    });
    const subjects = [
      // CSE Sem 3 (4 subjects)
      { id: 'sub-cs301', crs: 'crs-btech-cse', dept: 'dept-cse', sem: 3, code: 'CS301', name: 'Data Structures & Algorithms', credits: 4, planned: 42 },
      { id: 'sub-cs302', crs: 'crs-btech-cse', dept: 'dept-cse', sem: 3, code: 'CS302', name: 'Discrete Mathematics', credits: 4, planned: 38 },
      { id: 'sub-cs303', crs: 'crs-btech-cse', dept: 'dept-cse', sem: 3, code: 'CS303', name: 'Digital Logic & Architecture', credits: 3, planned: 36 },
      { id: 'sub-cs304', crs: 'crs-btech-cse', dept: 'dept-cse', sem: 3, code: 'CS304', name: 'Object-Oriented Systems', credits: 4, planned: 40 },
      // CSE Sem 5 (3 subjects)
      { id: 'sub-cs501', crs: 'crs-btech-cse', dept: 'dept-cse', sem: 5, code: 'CS501', name: 'Database Management Systems', credits: 4, planned: 40 },
      { id: 'sub-cs502', crs: 'crs-btech-cse', dept: 'dept-cse', sem: 5, code: 'CS502', name: 'Operating Systems', credits: 4, planned: 40 },
      { id: 'sub-cs503', crs: 'crs-btech-cse', dept: 'dept-cse', sem: 5, code: 'CS503', name: 'Computer Networks', credits: 3, planned: 36 },
      // IT Sem 3 (2 subjects)
      { id: 'sub-it301', crs: 'crs-btech-it', dept: 'dept-it', sem: 3, code: 'IT301', name: 'Web Application Engineering', credits: 4, planned: 38 },
      { id: 'sub-it302', crs: 'crs-btech-it', dept: 'dept-it', sem: 3, code: 'IT302', name: 'Applied Probability & Stats', credits: 4, planned: 36 },
      // ECE Sem 3 (2 subjects)
      { id: 'sub-ec301', crs: 'crs-btech-ece', dept: 'dept-ece', sem: 3, code: 'EC301', name: 'Signals & Linear Systems', credits: 4, planned: 40 },
      { id: 'sub-ec302', crs: 'crs-btech-ece', dept: 'dept-ece', sem: 3, code: 'EC302', name: 'Analog Electronic Circuits', credits: 4, planned: 38 },
      // ME Sem 3 (2 subjects)
      { id: 'sub-me301', crs: 'crs-btech-me', dept: 'dept-me', sem: 3, code: 'ME301', name: 'Engineering Thermodynamics', credits: 4, planned: 40 },
      { id: 'sub-me302', crs: 'crs-btech-me', dept: 'dept-me', sem: 3, code: 'ME302', name: 'Fluid Mechanics & Machinery', credits: 4, planned: 38 },
      // CE Sem 3 (2 subjects)
      { id: 'sub-ce301', crs: 'crs-btech-ce', dept: 'dept-ce', sem: 3, code: 'CE301', name: 'Structural Analysis I', credits: 4, planned: 40 },
      { id: 'sub-ce302', crs: 'crs-btech-ce', dept: 'dept-ce', sem: 3, code: 'CE302', name: 'Geotechnical Engineering', credits: 3, planned: 36 },
      // BCA / MCA / MBA (3 subjects)
      { id: 'sub-bc301', crs: 'crs-bca', dept: 'dept-it', sem: 3, code: 'BC301', name: 'Python & Data Analytics', credits: 4, planned: 38 },
      { id: 'sub-mc101', crs: 'crs-mca', dept: 'dept-cse', sem: 1, code: 'MC101', name: 'Distributed Cloud Systems', credits: 4, planned: 38 },
      { id: 'sub-mb101', crs: 'crs-mba', dept: 'dept-it', sem: 1, code: 'MB101', name: 'Quantitative Business Methods', credits: 4, planned: 36 },
    ];
    for (const sb of subjects) {
      db.prepare(
        'INSERT INTO subjects (id, course_id, department_id, semester_number, code, name, credits, planned_classes, assessment_structure) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(sb.id, sb.crs, sb.dept, sb.sem, sb.code, sb.name, sb.credits, sb.planned, defaultStruct);
    }

    // 7. Administrator Account
    db.prepare(
      'INSERT INTO users (id, email, password_hash, full_name, role, is_active, can_access_all_classes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)'
    ).run('usr-admin-1', 'admin@edutrack.edu', adminPasswordHash, 'Dr. Eleanor Vance', 'admin', now, now);
    db.prepare('INSERT INTO administrators (id, user_id, admin_code, title) VALUES (?, ?, ?, ?)').run(
      'adm-1',
      'usr-admin-1',
      'ADM-001',
      'Dean of Academic Analytics'
    );

    // 8. Faculty Accounts (10 faculty members)
    const facultySeed = [
      { uid: 'usr-fac-1', tid: 'fac-1', email: 'faculty@edutrack.edu', name: 'Prof. Vikramaditya Rao', code: 'FAC-101', dept: 'dept-cse', desig: 'Associate Professor', spec: 'Algorithms & Systems' },
      { uid: 'usr-fac-2', tid: 'fac-2', email: 'm.desai@edutrack.edu', name: 'Dr.Meera Desai', code: 'FAC-102', dept: 'dept-cse', desig: 'Professor', spec: 'Discrete Math & Theory' },
      { uid: 'usr-fac-3', tid: 'fac-3', email: 'r.iyer@edutrack.edu', name: 'Prof. Ramesh Iyer', code: 'FAC-103', dept: 'dept-cse', desig: 'Assistant Professor', spec: 'Computer Architecture' },
      { uid: 'usr-fac-4', tid: 'fac-4', email: 's.krishnan@edutrack.edu', name: 'Dr. Sunita Krishnan', code: 'FAC-104', dept: 'dept-it', desig: 'Professor & HOD', spec: 'Web & Distributed Systems' },
      { uid: 'usr-fac-5', tid: 'fac-5', email: 'a.bhardwaj@edutrack.edu', name: 'Dr. Arvind Bhardwaj', code: 'FAC-105', dept: 'dept-ece', desig: 'Professor & HOD', spec: 'Signal Processing' },
      { uid: 'usr-fac-6', tid: 'fac-6', email: 'k.menon@edutrack.edu', name: 'Prof. Karthik Menon', code: 'FAC-106', dept: 'dept-ece', desig: 'Associate Professor', spec: 'Analog VLSI' },
      { uid: 'usr-fac-7', tid: 'fac-7', email: 'p.kulkarni@edutrack.edu', name: 'Dr. Prakash Kulkarni', code: 'FAC-107', dept: 'dept-me', desig: 'Professor & HOD', spec: 'Thermal Engineering' },
      { uid: 'usr-fac-8', tid: 'fac-8', email: 'm.gokhale@edutrack.edu', name: 'Dr. Madhuri Gokhale', code: 'FAC-108', dept: 'dept-ce', desig: 'Professor & HOD', spec: 'Structural Mechanics' },
      { uid: 'usr-fac-9', tid: 'fac-9', email: 'n.kapoor@edutrack.edu', name: 'Prof. Nisha Kapoor', code: 'FAC-109', dept: 'dept-cse', desig: 'Assistant Professor', spec: 'Database Engineering' },
      { uid: 'usr-fac-10', tid: 'fac-10', email: 'd.sharma@edutrack.edu', name: 'Prof. Deepak Sharma', code: 'FAC-110', dept: 'dept-it', desig: 'Associate Professor', spec: 'Applied Quantitative Methods' },
    ];
    // Fix minor typo in Dr.Meera Desai -> Dr. Meera Desai
    facultySeed[1].name = 'Dr. Meera Desai';

    for (const f of facultySeed) {
      db.prepare(
        'INSERT INTO users (id, email, password_hash, full_name, role, is_active, can_access_all_classes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)'
      ).run(f.uid, f.email, teacherPasswordHash, f.name, 'teacher', now, now);
      db.prepare(
        'INSERT INTO teachers (id, user_id, faculty_code, department_id, designation, specialization) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(f.tid, f.uid, f.code, f.dept, f.desig, f.spec);
    }

    // 9. Faculty Assignments (mapping subject + section -> teacher)
    const assignments: Array<{ id: string; teacherId: string; subjectId: string; sectionId: string }> = [
      { id: 'fa-1', teacherId: 'fac-1', subjectId: 'sub-cs301', sectionId: 'sec-cse-3a' },
      { id: 'fa-2', teacherId: 'fac-1', subjectId: 'sub-cs301', sectionId: 'sec-cse-3b' },
      { id: 'fa-3', teacherId: 'fac-1', subjectId: 'sub-cs304', sectionId: 'sec-cse-3a' },
      { id: 'fa-4', teacherId: 'fac-2', subjectId: 'sub-cs302', sectionId: 'sec-cse-3a' },
      { id: 'fa-5', teacherId: 'fac-2', subjectId: 'sub-cs302', sectionId: 'sec-cse-3b' },
      { id: 'fa-6', teacherId: 'fac-3', subjectId: 'sub-cs303', sectionId: 'sec-cse-3a' },
      { id: 'fa-7', teacherId: 'fac-3', subjectId: 'sub-cs303', sectionId: 'sec-cse-3b' },
      { id: 'fa-8', teacherId: 'fac-3', subjectId: 'sub-cs304', sectionId: 'sec-cse-3b' },
      { id: 'fa-9', teacherId: 'fac-9', subjectId: 'sub-cs501', sectionId: 'sec-cse-5a' },
      { id: 'fa-10', teacherId: 'fac-9', subjectId: 'sub-cs502', sectionId: 'sec-cse-5a' },
      { id: 'fa-11', teacherId: 'fac-1', subjectId: 'sub-cs503', sectionId: 'sec-cse-5a' },
      { id: 'fa-12', teacherId: 'fac-4', subjectId: 'sub-it301', sectionId: 'sec-it-3a' },
      { id: 'fa-13', teacherId: 'fac-10', subjectId: 'sub-it302', sectionId: 'sec-it-3a' },
      { id: 'fa-14', teacherId: 'fac-5', subjectId: 'sub-ec301', sectionId: 'sec-ece-3a' },
      { id: 'fa-15', teacherId: 'fac-6', subjectId: 'sub-ec302', sectionId: 'sec-ece-3a' },
      { id: 'fa-16', teacherId: 'fac-7', subjectId: 'sub-me301', sectionId: 'sec-me-3a' },
      { id: 'fa-17', teacherId: 'fac-7', subjectId: 'sub-me302', sectionId: 'sec-me-3a' },
      { id: 'fa-18', teacherId: 'fac-8', subjectId: 'sub-ce301', sectionId: 'sec-ce-3a' },
      { id: 'fa-19', teacherId: 'fac-8', subjectId: 'sub-ce302', sectionId: 'sec-ce-3a' },
      { id: 'fa-20', teacherId: 'fac-4', subjectId: 'sub-bc301', sectionId: 'sec-bca-3a' },
      { id: 'fa-21', teacherId: 'fac-9', subjectId: 'sub-mc101', sectionId: 'sec-mca-1a' },
      { id: 'fa-22', teacherId: 'fac-10', subjectId: 'sub-mb101', sectionId: 'sec-mba-1a' },
    ];
    for (const a of assignments) {
      db.prepare(
        'INSERT INTO faculty_assignments (id, teacher_id, subject_id, section_id, academic_session_id) VALUES (?, ?, ?, ?, ?)'
      ).run(a.id, a.teacherId, a.subjectId, a.sectionId, 'sess-2026');
    }

    // 10. Create 120 Students across all 10 sections
    interface SeedStudent {
      id: string;
      userId: string;
      name: string;
      email: string;
      roll: string;
      sectionId: string;
      courseId: string;
      deptId: string;
      semesterId: string;
      semNum: number;
      attendanceProfile: number; // baseline attendance propensity
      academicProfile: number; // baseline academic score
      recentDrop: boolean;
      consecutiveMisses: boolean;
    }

    const seededStudents: SeedStudent[] = [];
    let studentCounter = 0;

    for (const sec of sections) {
      for (let i = 0; i < sec.count; i++) {
        studentCounter++;
        const isDemoStudent = studentCounter === 1;
        const firstName = isDemoStudent
          ? 'Aarav'
          : capitalize(FIRST_NAMES[(studentCounter * 7 + i * 3) % FIRST_NAMES.length]);
        const lastName = isDemoStudent
          ? 'Kulkarni'
          : capitalize(LAST_NAMES[(studentCounter * 5 + i * 11) % LAST_NAMES.length]);
        const fullName = `${firstName} ${lastName}`;
        const email = isDemoStudent
          ? 'student@edutrack.edu'
          : `${firstName.toLowerCase()}.${lastName.toLowerCase()}.${studentCounter}@student.edutrack.edu`;
        const roll = `ET26-${sec.name.replace(/\s+/g, '')}-${String(i + 1).padStart(3, '0')}`;
        const enroll = `ENR-2026-${String(1000 + studentCounter)}`;
        const userId = `usr-stu-${studentCounter}`;
        const studentId = `stu-${studentCounter}`;

        // Assign intentional variation in attendance & academic profiles so analytics & alerts are meaningful
        const tierRoll = rng();
        let attProp = 0.86;
        let acadBase = 76;
        let recentDrop = false;
        let consecutiveMisses = false;

        if (isDemoStudent) {
          attProp = 0.78;
          acadBase = 81;
        } else if (tierRoll < 0.18) {
          // Low attendance cohort (<75%)
          attProp = 0.56 + rng() * 0.15;
          acadBase = 48 + rng() * 20;
          if (rng() < 0.55) consecutiveMisses = true;
        } else if (tierRoll < 0.30) {
          // Near requirement (70% - 75%)
          attProp = 0.71 + rng() * 0.04;
          acadBase = 62 + rng() * 14;
          if (rng() < 0.35) recentDrop = true;
        } else if (tierRoll < 0.75) {
          // Healthy steady cohort
          attProp = 0.80 + rng() * 0.12;
          acadBase = 68 + rng() * 16;
          if (rng() < 0.12) recentDrop = true;
        } else {
          // Top performers
          attProp = 0.90 + rng() * 0.08;
          acadBase = 84 + rng() * 12;
        }

        const status = attProp < 0.65 && acadBase < 52 ? 'probation' : 'active';

        db.prepare(
          'INSERT INTO users (id, email, password_hash, full_name, role, is_active, can_access_all_classes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)'
        ).run(userId, email, studentPasswordHash, fullName, 'student', now, now);

        db.prepare(
          `INSERT INTO students (id, user_id, roll_number, enrollment_number, department_id, course_id, semester_id, section_id, academic_session_id, admission_year, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          studentId,
          userId,
          roll,
          enroll,
          sec.dept,
          sec.crs,
          sec.sem,
          sec.id,
          'sess-2026',
          2025,
          status
        );

        seededStudents.push({
          id: studentId,
          userId,
          name: fullName,
          email,
          roll,
          sectionId: sec.id,
          courseId: sec.crs,
          deptId: sec.dept,
          semesterId: sec.sem,
          semNum: sec.num,
          attendanceProfile: attProp,
          academicProfile: acadBase,
          recentDrop,
          consecutiveMisses,
        });
      }
    }

    // 11. Enrollments (enroll each student in every subject matching their course + semester)
    const enrollmentsBySectionSubject = new Map<string, SeedStudent[]>();
    for (const st of seededStudents) {
      const matchingSubjects = subjects.filter(
        (sb) => sb.crs === st.courseId && sb.sem === st.semNum
      );
      for (const sb of matchingSubjects) {
        db.prepare(
          'INSERT INTO enrollments (id, student_id, subject_id, section_id, academic_session_id, enrolled_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(crypto.randomUUID(), st.id, sb.id, st.sectionId, 'sess-2026', now);

        const key = `${st.sectionId}::${sb.id}`;
        const arr = enrollmentsBySectionSubject.get(key) || [];
        arr.push(st);
        enrollmentsBySectionSubject.set(key, arr);
      }
    }

    // 12. Class Sessions & Attendance Records (14 sessions per assignment spanning Sep–Dec 2026)
    const sessionDates = [
      '2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28',
      '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26',
      '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23',
      '2026-11-30', '2026-12-03', '2026-12-07', '2026-12-08',
    ];
    const topics = [
      'Foundations & Problem Formulation',
      'Core Theoretical Models',
      'Applied Design Patterns',
      'Complexity & Efficiency Analysis',
      'Case Study & Lab Walkthrough',
      'System Architecture Review',
      'Mid-Term Revision Seminar',
      'Laboratory Implementation I',
      'Laboratory Implementation II',
      'Optimization & Tradeoffs',
      'Advanced Problem Solving',
      'Error Analysis & Edge Cases',
      'Project Milestone Review',
      'Synthesis & Integration',
      'Pre-Exam Practice Clinic',
      'Comprehensive Concept Review',
    ];

    const insertSession = db.prepare(
      `INSERT INTO class_sessions (id, subject_id, section_id, teacher_id, academic_session_id, session_date, slot_label, topic, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertAttendance = db.prepare(
      `INSERT INTO attendance_records (id, class_session_id, student_id, status, recorded_by, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    const teacherUserByTeacherId = new Map(facultySeed.map((f) => [f.tid, f.uid]));

    for (const a of assignments) {
      const enrolled = enrollmentsBySectionSubject.get(`${a.sectionId}::${a.subjectId}`) || [];
      const actorUid = teacherUserByTeacherId.get(a.teacherId) || 'usr-admin-1';

      // Create 15 sessions for each subject-section pair (leaving 2026-12-09 open for live marking!)
      for (let idx = 0; idx < sessionDates.length; idx++) {
        // Introduce slight realistic variation per subject (e.g., CS302 discrete math slightly tougher attendance)
        const subjectOffset = a.subjectId === 'sub-cs302' ? -0.07 : a.subjectId === 'sub-me301' ? -0.04 : 0;
        const csId = `cs-${a.id}-${idx + 1}`;
        const slot = idx % 2 === 0 ? '09:30 AM' : '11:30 AM';
        insertSession.run(
          csId,
          a.subjectId,
          a.sectionId,
          a.teacherId,
          'sess-2026',
          sessionDates[idx],
          slot,
          topics[idx % topics.length],
          actorUid,
          `${sessionDates[idx]}T12:00:00.000Z`
        );

        for (const st of enrolled) {
          let prob = Math.min(0.98, Math.max(0.35, st.attendanceProfile + subjectOffset));
          // Make demo student have ~68.75% in CS302 so they see a real attendance warning + predictor!
          if (st.id === 'stu-1' && a.subjectId === 'sub-cs302') {
            prob = 0.68;
          }
          // Recent consecutive misses for flagged students in last 4 sessions
          let isPresent = rng() < prob;
          if (st.consecutiveMisses && idx >= sessionDates.length - 4) {
            isPresent = false;
          }
          if (st.id === 'stu-1' && a.subjectId === 'sub-cs302' && idx >= sessionDates.length - 3) {
            isPresent = false;
          }

          insertAttendance.run(
            crypto.randomUUID(),
            csId,
            st.id,
            isPresent ? 'present' : 'absent',
            actorUid,
            `${sessionDates[idx]}T12:05:00.000Z`
          );
        }
      }
    }

    // 13. Assessments & Marks (5 assessments per assigned subject-section across different assessment types)
    const assessmentTemplates = [
      { key: 'a1', title: 'Assignment 1: Foundations', type: 'assignment', max: 20, pass: 8, weight: 10, date: '2026-09-20' },
      { key: 'q1', title: 'Quiz 1: Core Concepts', type: 'quiz', max: 20, pass: 8, weight: 10, date: '2026-10-03' },
      { key: 'int1', title: 'Internal Evaluation I', type: 'internal', max: 30, pass: 12, weight: 15, date: '2026-10-18' },
      { key: 'mid', title: 'Mid-Semester Examination', type: 'mid_semester', max: 50, pass: 20, weight: 30, date: '2026-11-04' },
      { key: 'prac', title: 'Laboratory & Practical', type: 'practical', max: 25, pass: 10, weight: 15, date: '2026-11-24' },
      { key: 'proj', title: 'Applied Mini-Project', type: 'project', max: 25, pass: 10, weight: 20, date: '2026-12-02' },
    ];

    const insertAssessment = db.prepare(
      `INSERT INTO assessments (id, subject_id, section_id, academic_session_id, title, assessment_type, max_marks, passing_marks, weightage, due_date, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertMark = db.prepare(
      `INSERT INTO marks (id, assessment_id, student_id, marks_obtained, remarks, entered_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (const a of assignments) {
      const enrolled = enrollmentsBySectionSubject.get(`${a.sectionId}::${a.subjectId}`) || [];
      const actorUid = teacherUserByTeacherId.get(a.teacherId) || 'usr-admin-1';
      const subjectDifficulty = a.subjectId === 'sub-cs302' || a.subjectId === 'sub-ec301' ? -6 : 0;

      for (let tIdx = 0; tIdx < assessmentTemplates.length; tIdx++) {
        const tmpl = assessmentTemplates[tIdx];
        const assId = `ass-${a.id}-${tmpl.key}`;
        insertAssessment.run(
          assId,
          a.subjectId,
          a.sectionId,
          'sess-2026',
          tmpl.title,
          tmpl.type,
          tmpl.max,
          tmpl.pass,
          tmpl.weight,
          tmpl.date,
          actorUid,
          `${tmpl.date}T10:00:00.000Z`
        );

        for (const st of enrolled) {
          let pct = st.academicProfile + subjectDifficulty + (rng() - 0.5) * 14;
          // Model declining trend for recentDrop students in later assessments
          if (st.recentDrop && tIdx >= 3) {
            pct -= 16;
          }
          // Model improvement for demo student in CS301 and slight dip in CS302
          if (st.id === 'stu-1' && a.subjectId === 'sub-cs301') {
            pct = 74 + tIdx * 3.5;
          }
          if (st.id === 'stu-1' && a.subjectId === 'sub-cs302') {
            pct = 72 - tIdx * 3;
          }
          pct = Math.max(22, Math.min(98, pct));
          const obtained = Math.round((pct / 100) * tmpl.max * 2) / 2;
          const remark = obtained >= tmpl.max * 0.85 ? 'Strong mastery' : obtained < tmpl.pass ? 'Requires remedial review' : null;
          insertMark.run(
            crypto.randomUUID(),
            assId,
            st.id,
            obtained,
            remark,
            actorUid,
            `${tmpl.date}T16:00:00.000Z`
          );
        }
      }
    }

    // 14. Academic Calendar Events (Upcoming Exams, Deadlines, Scheduled Classes)
    const events = [
      { id: 'evt-1', dept: 'dept-cse', sub: 'sub-cs301', sec: 'sec-cse-3a', type: 'examination', title: 'End-Semester Exam: Data Structures & Algorithms', date: '2026-12-16', time: '09:30 - 12:30', loc: 'Hall A-204', desc: 'Closed-book institutional examination covering trees, graphs, and dynamic programming.' },
      { id: 'evt-2', dept: 'dept-cse', sub: 'sub-cs302', sec: 'sec-cse-3a', type: 'examination', title: 'End-Semester Exam: Discrete Mathematics', date: '2026-12-18', time: '09:30 - 12:30', loc: 'Hall A-206', desc: 'Proofs, combinatorics, and algebraic structures final.' },
      { id: 'evt-3', dept: 'dept-cse', sub: 'sub-cs303', sec: 'sec-cse-3a', type: 'examination', title: 'End-Semester Exam: Digital Logic & Architecture', date: '2026-12-21', time: '14:00 - 17:00', loc: 'Hall B-101', desc: 'Sequential circuits, pipelining, and memory hierarchy.' },
      { id: 'evt-4', dept: 'dept-cse', sub: 'sub-cs304', sec: 'sec-cse-3a', type: 'assignment_deadline', title: 'Final Project Submission: Object-Oriented Systems', date: '2026-12-12', time: '23:59', loc: 'EduTrack Portal', desc: 'Submit source repository and architecture report.' },
      { id: 'evt-5', dept: 'dept-it', sub: 'sub-it301', sec: 'sec-it-3a', type: 'examination', title: 'End-Semester Exam: Web Application Engineering', date: '2026-12-17', time: '09:30 - 12:30', loc: 'Lab C-302', desc: 'Practical + written assessment.' },
      { id: 'evt-6', dept: 'dept-ece', sub: 'sub-ec301', sec: 'sec-ece-3a', type: 'examination', title: 'End-Semester Exam: Signals & Linear Systems', date: '2026-12-19', time: '09:30 - 12:30', loc: 'Hall D-105', desc: 'Fourier, Laplace, and Z-transform evaluation.' },
      { id: 'evt-7', dept: null, sub: null, sec: null, type: 'academic_milestone', title: 'Attendance Eligibility Freeze Date', date: '2026-12-14', time: '17:00', loc: 'Office of Academic Affairs', desc: 'Minimum 75% attendance cutoff verified prior to hall ticket issuance.' },
      { id: 'evt-8', dept: 'dept-cse', sub: 'sub-cs301', sec: 'sec-cse-3a', type: 'scheduled_class', title: 'Revision Clinic: Graph Shortest Paths', date: '2026-12-10', time: '09:30 - 10:30', loc: 'Room 304', desc: 'Optional problem-solving review session.' },
    ];
    for (const ev of events) {
      db.prepare(
        `INSERT INTO academic_events (id, academic_session_id, department_id, subject_id, section_id, event_type, title, event_date, time_range, location, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(ev.id, 'sess-2026', ev.dept, ev.sub, ev.sec, ev.type, ev.title, ev.date, ev.time, ev.loc, ev.desc);
    }

    // 15. Initial Notifications for Admin, Demo Faculty, and Demo Student
    const notifs = [
      { id: 'ntf-1', uid: 'usr-admin-1', cat: 'attendance_warning', sev: 'critical', title: 'Institutional Attendance Alert', msg: 'Multiple students across CSE, ECE, and ME currently fall below the 75% institutional attendance requirement ahead of the Dec 14 freeze date.', read: 0 },
      { id: 'ntf-2', uid: 'usr-admin-1', cat: 'exam_scheduled', sev: 'info', title: 'End-Semester Examination Schedule Published', msg: 'Final examination slots for 2026-27 Odd Semester are finalized starting Dec 16, 2026.', read: 0 },
      { id: 'ntf-3', uid: 'usr-fac-1', cat: 'attendance_warning', sev: 'warning', title: 'Low Attendance in CSE 3A & CSE 3B', msg: 'Several students in CS301 Data Structures have missed consecutive sessions. Review the Attendance Watchlist.', read: 0 },
      { id: 'ntf-4', uid: 'usr-fac-1', cat: 'marks_published', sev: 'info', title: 'Applied Mini-Project Marks Recorded', msg: 'All marks for CS301 Applied Mini-Project have been compiled and reflected in grade distributions.', read: 1 },
      { id: 'ntf-5', uid: 'usr-stu-1', cat: 'attendance_warning', sev: 'warning', title: 'Attendance Warning: CS302 Discrete Mathematics', msg: 'Your attendance in Discrete Mathematics is below the 75% requirement. Use the Attendance Predictor to plan upcoming sessions.', read: 0 },
      { id: 'ntf-6', uid: 'usr-stu-1', cat: 'exam_scheduled', sev: 'info', title: 'Upcoming Exam: Data Structures & Algorithms', msg: 'Scheduled for December 16, 2026 at 09:30 AM in Hall A-204.', read: 0 },
      { id: 'ntf-7', uid: 'usr-stu-1', cat: 'marks_published', sev: 'info', title: 'Mini-Project Scores Published', msg: 'Your scores for CS301 and CS304 Applied Mini-Project are now available under My Performance.', read: 0 },
    ];
    for (const n of notifs) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, category, severity, title, message, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(n.id, n.uid, n.cat, n.sev, n.title, n.msg, n.read, now);
    }

    // 16. Initial Audit Log entries
    db.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, old_value, new_value, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'aud-1',
      'usr-admin-1',
      'UPDATE_INSTITUTION_THRESHOLD',
      'institution_settings',
      'config',
      JSON.stringify({ attendanceThreshold: 75 }),
      JSON.stringify({ attendanceThreshold: 75, nearThresholdMargin: 5 }),
      'Confirmed 2026-27 Odd Semester institutional threshold policy.',
      now
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
