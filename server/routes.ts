import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { db } from './db.ts';
import {
  authenticate,
  clearSessionCookie,
  hashPassword,
  loadAuthUser,
  parseCookies,
  requireRole,
  setSessionCookie,
  signSessionToken,
  teacherHasAssignment,
  teacherHasStudentAccess,
  verifyPassword,
  verifySessionToken,
  writeAuditLog,
} from './security.ts';
import {
  calculateAttendancePercentage,
  computeGrade,
  predictAttendance,
} from './calculations.ts';
import {
  getCurrentAcademicSession,
  getInstitutionalAlerts,
  getInstitutionConfig,
  getStudentDetail,
  getStudentMetricsList,
} from './services.ts';

export const apiRouter = express.Router();

// ---------------------------------------------------------------------------
// 1. AUTHENTICATION
// ---------------------------------------------------------------------------
apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const userRow = db
    .prepare('SELECT id, email, password_hash, full_name, role, is_active FROM users WHERE LOWER(email) = LOWER(?)')
    .get(email.trim()) as
    | { id: string; email: string; password_hash: string; full_name: string; role: string; is_active: number }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid institutional email or password.' });
    return;
  }
  if (userRow.is_active !== 1) {
    res.status(403).json({ error: 'Account is currently deactivated. Contact administration.' });
    return;
  }

  const token = signSessionToken(userRow.id, userRow.role);
  setSessionCookie(res, token, req);

  const authUser = loadAuthUser(userRow.id);
  const config = getInstitutionConfig();
  const currentSession = getCurrentAcademicSession();

  res.json({
    user: authUser,
    config,
    currentSession,
  });
});

apiRouter.post('/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.get('/auth/me', (req: Request, res: Response) => {
  const cookies = parseCookies(req.headers.cookie);
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  const token = cookies.edutrack_session || bearer;
  if (!token) {
    res.json({ authenticated: false, user: null });
    return;
  }
  const payload = verifySessionToken(token);
  const user = payload ? loadAuthUser(payload.uid) : null;
  if (!user) {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({
    authenticated: true,
    user,
    config: getInstitutionConfig(),
    currentSession: getCurrentAcademicSession(),
  });
});

// ---------------------------------------------------------------------------
// 2. METADATA & FILTERS
// ---------------------------------------------------------------------------
apiRouter.get('/meta/filters', authenticate, (req: Request, res: Response) => {
  const sessions = db.prepare('SELECT * FROM academic_sessions ORDER BY start_date DESC').all();
  const departments = db.prepare('SELECT * FROM departments ORDER BY code ASC').all();
  const courses = db.prepare('SELECT * FROM courses ORDER BY code ASC').all();
  const semesters = db.prepare('SELECT * FROM semesters ORDER BY semester_number ASC').all();
  const sections = db
    .prepare(
      `SELECT sec.*, sem.semester_number, sem.course_id, sem.academic_session_id
       FROM sections sec
       JOIN semesters sem ON sem.id = sec.semester_id
       ORDER BY sec.name ASC`
    )
    .all();

  let subjects: unknown[];
  let assignedSectionSubjects: Array<{ subject_id: string; section_id: string }> = [];

  if (req.user?.role === 'teacher' && req.user.teacherId && !req.user.canAccessAllClasses) {
    assignedSectionSubjects = db
      .prepare('SELECT subject_id, section_id FROM faculty_assignments WHERE teacher_id = ?')
      .all(req.user.teacherId) as Array<{ subject_id: string; section_id: string }>;
    subjects = db
      .prepare(
        `SELECT DISTINCT sb.* FROM subjects sb
         JOIN faculty_assignments fa ON fa.subject_id = sb.id
         WHERE fa.teacher_id = ?
         ORDER BY sb.code ASC`
      )
      .all(req.user.teacherId);
  } else {
    subjects = db.prepare('SELECT * FROM subjects ORDER BY code ASC').all();
  }

  res.json({
    sessions,
    departments,
    courses,
    semesters,
    sections,
    subjects,
    assignedSectionSubjects,
    config: getInstitutionConfig(),
  });
});

// ---------------------------------------------------------------------------
// 3. GLOBAL SEARCH (ROLE-SCOPED)
// ---------------------------------------------------------------------------
apiRouter.get('/search', authenticate, (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (q.length < 2) {
    res.json({ students: [], faculty: [], subjects: [], courses: [], departments: [] });
    return;
  }
  const like = `%${q}%`;

  let students: unknown[] = [];
  if (req.user?.role === 'admin') {
    students = db
      .prepare(
        `SELECT s.id, u.full_name, s.roll_number, sec.name AS section_name, d.code AS department_code
         FROM students s
         JOIN users u ON u.id = s.user_id
         JOIN sections sec ON sec.id = s.section_id
         JOIN departments d ON d.id = s.department_id
         WHERE LOWER(u.full_name) LIKE ? OR LOWER(s.roll_number) LIKE ? OR LOWER(s.enrollment_number) LIKE ?
         LIMIT 6`
      )
      .all(like, like, like);
  } else if (req.user?.role === 'teacher' && req.user.teacherId) {
    if (req.user.canAccessAllClasses) {
      students = db
        .prepare(
          `SELECT s.id, u.full_name, s.roll_number, sec.name AS section_name, d.code AS department_code
           FROM students s
           JOIN users u ON u.id = s.user_id
           JOIN sections sec ON sec.id = s.section_id
           JOIN departments d ON d.id = s.department_id
           WHERE LOWER(u.full_name) LIKE ? OR LOWER(s.roll_number) LIKE ?
           LIMIT 6`
        )
        .all(like, like);
    } else {
      students = db
        .prepare(
          `SELECT DISTINCT s.id, u.full_name, s.roll_number, sec.name AS section_name, d.code AS department_code
           FROM students s
           JOIN users u ON u.id = s.user_id
           JOIN sections sec ON sec.id = s.section_id
           JOIN departments d ON d.id = s.department_id
           JOIN enrollments e ON e.student_id = s.id
           JOIN faculty_assignments fa ON fa.subject_id = e.subject_id AND fa.section_id = e.section_id
           WHERE fa.teacher_id = ? AND (LOWER(u.full_name) LIKE ? OR LOWER(s.roll_number) LIKE ?)
           LIMIT 6`
        )
        .all(req.user.teacherId, like, like);
    }
  }

  const faculty = db
    .prepare(
      `SELECT t.id, u.full_name, t.faculty_code, t.designation, d.code AS department_code
       FROM teachers t
       JOIN users u ON u.id = t.user_id
       JOIN departments d ON d.id = t.department_id
       WHERE LOWER(u.full_name) LIKE ? OR LOWER(t.faculty_code) LIKE ?
       LIMIT 5`
    )
    .all(like, like);

  const subjects = db
    .prepare(
      `SELECT sb.id, sb.code, sb.name, c.code AS course_code
       FROM subjects sb
       JOIN courses c ON c.id = sb.course_id
       WHERE LOWER(sb.name) LIKE ? OR LOWER(sb.code) LIKE ?
       LIMIT 5`
    )
    .all(like, like);

  const courses = db
    .prepare('SELECT id, code, name FROM courses WHERE LOWER(name) LIKE ? OR LOWER(code) LIKE ? LIMIT 4')
    .all(like, like);

  const departments = db
    .prepare('SELECT id, code, name FROM departments WHERE LOWER(name) LIKE ? OR LOWER(code) LIKE ? LIMIT 4')
    .all(like, like);

  res.json({ students, faculty, subjects, courses, departments });
});

// ---------------------------------------------------------------------------
// 4. ADMIN DASHBOARD
// ---------------------------------------------------------------------------
apiRouter.get('/dashboard/admin', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const config = getInstitutionConfig();
  const sessionId = (req.query.sessionId as string) || getCurrentAcademicSession()?.id;
  const departmentId = (req.query.departmentId as string) || undefined;
  const courseId = (req.query.courseId as string) || undefined;
  const semesterNumber = req.query.semesterNumber ? Number(req.query.semesterNumber) : undefined;
  const startDate = (req.query.startDate as string) || '2026-09-01';
  const endDate = (req.query.endDate as string) || '2026-12-31';
  const granularity = ((req.query.granularity as string) || 'weekly') as 'daily' | 'weekly' | 'monthly';

  const students = getStudentMetricsList({
    sessionId,
    departmentId,
    courseId,
    semesterNumber,
    startDate,
    endDate,
  });

  const totalStudents = students.length;
  const totalFacultyRow = departmentId
    ? (db.prepare('SELECT COUNT(*) AS cnt FROM teachers WHERE department_id = ?').get(departmentId) as { cnt: number })
    : (db.prepare('SELECT COUNT(*) AS cnt FROM teachers').get() as { cnt: number });

  const studentsWithAtt = students.filter((s) => s.attendancePercentage !== null);
  const avgAttendance =
    studentsWithAtt.length > 0
      ? Math.round(
          (studentsWithAtt.reduce((acc, s) => acc + (s.attendancePercentage ?? 0), 0) / studentsWithAtt.length) * 10
        ) / 10
      : 0;

  const belowThresholdCount = studentsWithAtt.filter(
    (s) => (s.attendancePercentage ?? 0) < config.attendanceThreshold
  ).length;

  const studentsWithMarks = students.filter((s) => s.academicAverage !== null);
  const avgAcademicScore =
    studentsWithMarks.length > 0
      ? Math.round(
          (studentsWithMarks.reduce((acc, s) => acc + (s.academicAverage ?? 0), 0) / studentsWithMarks.length) * 10
        ) / 10
      : 0;

  const sessionWhere: string[] = ['cs.session_date >= ?', 'cs.session_date <= ?'];
  const sessionParams: Array<string | number> = [startDate, endDate];
  if (sessionId) {
    sessionWhere.push('cs.academic_session_id = ?');
    sessionParams.push(sessionId);
  }
  if (departmentId) {
    sessionWhere.push('sec.department_id = ?');
    sessionParams.push(departmentId);
  }
  if (courseId) {
    sessionWhere.push('sem.course_id = ?');
    sessionParams.push(courseId);
  }
  if (semesterNumber) {
    sessionWhere.push('sem.semester_number = ?');
    sessionParams.push(semesterNumber);
  }

  const conductedRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM class_sessions cs
       JOIN sections sec ON sec.id = cs.section_id
       JOIN semesters sem ON sem.id = sec.semester_id
       WHERE ${sessionWhere.join(' AND ')}`
    )
    .get(...sessionParams) as { cnt: number };

  const totalSubjectsRow = departmentId
    ? (db.prepare('SELECT COUNT(*) AS cnt FROM subjects WHERE department_id = ?').get(departmentId) as { cnt: number })
    : (db.prepare('SELECT COUNT(*) AS cnt FROM subjects').get() as { cnt: number });
  const activeCoursesRow = departmentId
    ? (db.prepare('SELECT COUNT(*) AS cnt FROM courses WHERE department_id = ?').get(departmentId) as { cnt: number })
    : (db.prepare('SELECT COUNT(*) AS cnt FROM courses').get() as { cnt: number });

  // Attendance trend grouped by granularity
  let groupExpr = 'cs.session_date';
  if (granularity === 'weekly') {
    groupExpr = "strftime('%Y-W%W', cs.session_date)";
  } else if (granularity === 'monthly') {
    groupExpr = "strftime('%Y-%m', cs.session_date)";
  }

  const trendRows = db
    .prepare(
      `SELECT ${groupExpr} AS period,
              COUNT(*) AS total_marks,
              SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_count,
              SUM(CASE WHEN ar.status = 'absent' THEN 1 ELSE 0 END) AS absent_count
       FROM attendance_records ar
       JOIN class_sessions cs ON cs.id = ar.class_session_id
       JOIN sections sec ON sec.id = cs.section_id
       JOIN semesters sem ON sem.id = sec.semester_id
       WHERE ${sessionWhere.join(' AND ')}
       GROUP BY period
       ORDER BY period ASC`
    )
    .all(...sessionParams) as Array<{
    period: string;
    total_marks: number;
    present_count: number;
    absent_count: number;
  }>;

  const attendanceTrend = trendRows.map((r) => ({
    period: r.period,
    attendanceRate: r.total_marks > 0 ? Math.round((r.present_count / r.total_marks) * 1000) / 10 : 0,
    present: r.present_count,
    absent: r.absent_count,
  }));

  const totalPresent = trendRows.reduce((acc, r) => acc + r.present_count, 0);
  const totalAbsent = trendRows.reduce((acc, r) => acc + r.absent_count, 0);

  // Subject-wise attendance
  const subjectAttendance = db
    .prepare(
      `SELECT sb.code, sb.name,
              COUNT(*) AS total_records,
              SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_count
       FROM attendance_records ar
       JOIN class_sessions cs ON cs.id = ar.class_session_id
       JOIN subjects sb ON sb.id = cs.subject_id
       JOIN sections sec ON sec.id = cs.section_id
       JOIN semesters sem ON sem.id = sec.semester_id
       WHERE ${sessionWhere.join(' AND ')}
       GROUP BY sb.id
       ORDER BY sb.code ASC
       LIMIT 12`
    )
    .all(...sessionParams)
    .map((r: unknown) => {
      const row = r as { code: string; name: string; total_records: number; present_count: number };
      return {
        code: row.code,
        name: row.name,
        attendanceRate: row.total_records > 0 ? Math.round((row.present_count / row.total_records) * 1000) / 10 : 0,
      };
    });

  // Class-wise (section) attendance
  const classAttendance = db
    .prepare(
      `SELECT sec.name AS section_name,
              COUNT(*) AS total_records,
              SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_count
       FROM attendance_records ar
       JOIN class_sessions cs ON cs.id = ar.class_session_id
       JOIN sections sec ON sec.id = cs.section_id
       JOIN semesters sem ON sem.id = sec.semester_id
       WHERE ${sessionWhere.join(' AND ')}
       GROUP BY sec.id
       ORDER BY sec.name ASC`
    )
    .all(...sessionParams)
    .map((r: unknown) => {
      const row = r as { section_name: string; total_records: number; present_count: number };
      return {
        section: row.section_name,
        attendanceRate: row.total_records > 0 ? Math.round((row.present_count / row.total_records) * 1000) / 10 : 0,
      };
    });

  // Attendance by department
  const deptMap = new Map<string, { code: string; name: string; attSum: number; count: number; scoreSum: number; scoreCount: number }>();
  for (const st of students) {
    const entry = deptMap.get(st.departmentCode) || {
      code: st.departmentCode,
      name: st.departmentName,
      attSum: 0,
      count: 0,
      scoreSum: 0,
      scoreCount: 0,
    };
    if (st.attendancePercentage !== null) {
      entry.attSum += st.attendancePercentage;
      entry.count++;
    }
    if (st.academicAverage !== null) {
      entry.scoreSum += st.academicAverage;
      entry.scoreCount++;
    }
    deptMap.set(st.departmentCode, entry);
  }
  const departmentSummary = Array.from(deptMap.values()).map((d) => ({
    code: d.code,
    name: d.name,
    attendanceRate: d.count > 0 ? Math.round((d.attSum / d.count) * 10) / 10 : 0,
    averageScore: d.scoreCount > 0 ? Math.round((d.scoreSum / d.scoreCount) * 10) / 10 : 0,
  }));

  // Academic Performance Overview
  const scores = studentsWithMarks.map((s) => s.academicAverage as number);
  const highestMarks = scores.length ? Math.max(...scores) : 0;
  const lowestMarks = scores.length ? Math.min(...scores) : 0;
  const passingCount = scores.filter((sc) => sc >= config.defaultPassingPercentage).length;
  const passPercentage = scores.length ? Math.round((passingCount / scores.length) * 1000) / 10 : 0;
  const failPercentage = scores.length ? Math.round(((scores.length - passingCount) / scores.length) * 1000) / 10 : 0;

  const gradeCounts = new Map<string, number>(config.gradeScale.map((g) => [g.grade, 0]));
  for (const st of studentsWithMarks) {
    gradeCounts.set(st.grade, (gradeCounts.get(st.grade) || 0) + 1);
  }
  const gradeDistribution = Array.from(gradeCounts.entries()).map(([grade, count]) => ({ grade, count }));

  // Subject-wise performance
  const subPerfConditions: string[] = [];
  const subPerfParams: Array<string | number> = [];
  if (departmentId) {
    subPerfConditions.push('sb.department_id = ?');
    subPerfParams.push(departmentId);
  }
  if (courseId) {
    subPerfConditions.push('sb.course_id = ?');
    subPerfParams.push(courseId);
  }
  if (semesterNumber) {
    subPerfConditions.push('sb.semester_number = ?');
    subPerfParams.push(semesterNumber);
  }
  const subPerfWhere = subPerfConditions.length ? `WHERE ${subPerfConditions.join(' AND ')}` : '';
  const subjectPerformance = db
    .prepare(
      `SELECT sb.code, sb.name,
              ROUND(AVG((m.marks_obtained / a.max_marks) * 100.0), 1) AS avg_score,
              ROUND(MAX((m.marks_obtained / a.max_marks) * 100.0), 1) AS high_score,
              ROUND(MIN((m.marks_obtained / a.max_marks) * 100.0), 1) AS low_score
       FROM marks m
       JOIN assessments a ON a.id = m.assessment_id
       JOIN subjects sb ON sb.id = a.subject_id
       ${subPerfWhere}
       GROUP BY sb.id
       ORDER BY sb.code ASC
       LIMIT 12`
    )
    .all(...subPerfParams);

  // Semester-wise performance
  const semMap = new Map<number, { sem: number; sum: number; count: number; attSum: number; attCount: number }>();
  for (const st of students) {
    const entry = semMap.get(st.semesterNumber) || {
      sem: st.semesterNumber,
      sum: 0,
      count: 0,
      attSum: 0,
      attCount: 0,
    };
    if (st.academicAverage !== null) {
      entry.sum += st.academicAverage;
      entry.count++;
    }
    if (st.attendancePercentage !== null) {
      entry.attSum += st.attendancePercentage;
      entry.attCount++;
    }
    semMap.set(st.semesterNumber, entry);
  }
  const semesterPerformance = Array.from(semMap.values())
    .sort((a, b) => a.sem - b.sem)
    .map((s) => ({
      semester: `Sem ${s.sem}`,
      averageScore: s.count > 0 ? Math.round((s.sum / s.count) * 10) / 10 : 0,
      attendanceRate: s.attCount > 0 ? Math.round((s.attSum / s.attCount) * 10) / 10 : 0,
    }));

  const alerts = getInstitutionalAlerts({ sessionId, departmentId, courseId, semesterNumber });

  res.json({
    kpis: {
      totalStudents,
      totalFaculty: totalFacultyRow.cnt,
      avgAttendance,
      belowThresholdCount,
      avgAcademicScore,
      totalClassesConducted: conductedRow.cnt,
      totalSubjects: totalSubjectsRow.cnt,
      activeCourses: activeCoursesRow.cnt,
    },
    attendanceOverview: {
      trend: attendanceTrend,
      distribution: [
        { name: 'Present', value: totalPresent },
        { name: 'Absent', value: totalAbsent },
      ],
      subjectAttendance,
      classAttendance,
      departmentSummary,
    },
    academicOverview: {
      classAverage: avgAcademicScore,
      highestMarks,
      lowestMarks,
      passPercentage,
      failPercentage,
      gradeDistribution,
      subjectPerformance,
      semesterPerformance,
    },
    alerts,
  });
});

// ---------------------------------------------------------------------------
// 5. TEACHER & STUDENT DASHBOARDS
// ---------------------------------------------------------------------------
apiRouter.get('/dashboard/teacher', authenticate, requireRole('teacher', 'admin'), (req: Request, res: Response) => {
  const teacherId = req.user?.teacherId;
  const config = getInstitutionConfig();

  if (!teacherId) {
    res.status(400).json({ error: 'Teacher profile not linked to this account.' });
    return;
  }

  const teacherInfo = db
    .prepare(
      `SELECT t.*, u.full_name, u.email, d.name AS department_name, d.code AS department_code
       FROM teachers t
       JOIN users u ON u.id = t.user_id
       JOIN departments d ON d.id = t.department_id
       WHERE t.id = ?`
    )
    .get(teacherId);

  const assignedClasses = db
    .prepare(
      `SELECT fa.id AS assignment_id, sb.id AS subject_id, sb.code AS subject_code, sb.name AS subject_name,
              sec.id AS section_id, sec.name AS section_name, c.name AS course_name, sem.label AS semester_label,
              (SELECT COUNT(*) FROM enrollments e WHERE e.subject_id = sb.id AND e.section_id = sec.id) AS student_count,
              (SELECT COUNT(*) FROM class_sessions cs WHERE cs.subject_id = sb.id AND cs.section_id = sec.id) AS classes_conducted
       FROM faculty_assignments fa
       JOIN subjects sb ON sb.id = fa.subject_id
       JOIN sections sec ON sec.id = fa.section_id
       JOIN semesters sem ON sem.id = sec.semester_id
       JOIN courses c ON c.id = sem.course_id
       WHERE fa.teacher_id = ?
       ORDER BY sb.code ASC, sec.name ASC`
    )
    .all(teacherId);

  const students = getStudentMetricsList({
    teacherIdRestricted: req.user?.canAccessAllClasses ? undefined : teacherId,
  });

  const lowAttendanceWatchlist = students
    .filter((s) => s.attendancePercentage !== null && s.attendancePercentage < config.attendanceThreshold)
    .sort((a, b) => (a.attendancePercentage ?? 0) - (b.attendancePercentage ?? 0))
    .slice(0, 10);

  const recentSessions = db
    .prepare(
      `SELECT cs.id, cs.session_date, cs.slot_label, cs.topic, sb.code AS subject_code, sb.name AS subject_name, sec.name AS section_name,
              SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_count,
              COUNT(ar.id) AS total_count
       FROM class_sessions cs
       JOIN subjects sb ON sb.id = cs.subject_id
       JOIN sections sec ON sec.id = cs.section_id
       LEFT JOIN attendance_records ar ON ar.class_session_id = cs.id
       WHERE cs.teacher_id = ?
       GROUP BY cs.id
       ORDER BY cs.session_date DESC, cs.created_at DESC
       LIMIT 8`
    )
    .all(teacherId);

  const upcomingEvents = db
    .prepare(
      `SELECT * FROM academic_events WHERE event_date >= '2026-12-09' ORDER BY event_date ASC LIMIT 6`
    )
    .all();

  res.json({
    teacher: teacherInfo,
    assignedClasses,
    totalStudents: students.length,
    lowAttendanceWatchlist,
    recentSessions,
    upcomingEvents,
    config,
  });
});

apiRouter.get('/dashboard/student', authenticate, requireRole('student'), (req: Request, res: Response) => {
  if (!req.user?.studentId) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  const detail = getStudentDetail(req.user.studentId);
  if (!detail) {
    res.status(404).json({ error: 'Student records not found.' });
    return;
  }

  const upcomingEvents = db
    .prepare(
      `SELECT * FROM academic_events
       WHERE (section_id = ? OR section_id IS NULL)
       ORDER BY event_date ASC`
    )
    .all(detail.student.sectionId);

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 15')
    .all(req.user.id);

  res.json({
    ...detail,
    upcomingEvents,
    notifications,
  });
});

// ---------------------------------------------------------------------------
// 6. STUDENT DIRECTORY & PROFILE
// ---------------------------------------------------------------------------
apiRouter.get('/students', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const departmentId = (req.query.departmentId as string) || undefined;
  const courseId = (req.query.courseId as string) || undefined;
  const semesterNumber = req.query.semesterNumber ? Number(req.query.semesterNumber) : undefined;
  const sectionId = (req.query.sectionId as string) || undefined;
  const attendanceStatus = (req.query.attendanceStatus as string) || undefined;
  const academicTier = (req.query.academicTier as string) || undefined;
  const quickFilter = (req.query.quickFilter as string) || undefined;
  const sortBy = (req.query.sortBy as string) || 'rollNumber';
  const sortDir = ((req.query.sortDir as string) || 'asc').toLowerCase() === 'desc' ? -1 : 1;
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(500, Math.max(5, Number(req.query.pageSize || 15)));

  const teacherRestriction =
    req.user?.role === 'teacher' && !req.user.canAccessAllClasses ? req.user.teacherId : undefined;

  let list = getStudentMetricsList({
    departmentId,
    courseId,
    semesterNumber,
    sectionId,
    teacherIdRestricted: teacherRestriction,
  });

  if (search) {
    list = list.filter(
      (s) =>
        s.fullName.toLowerCase().includes(search) ||
        s.rollNumber.toLowerCase().includes(search) ||
        s.enrollmentNumber.toLowerCase().includes(search) ||
        s.email.toLowerCase().includes(search)
    );
  }

  if (attendanceStatus) {
    list = list.filter((s) => s.attendanceStatus === attendanceStatus);
  }

  if (academicTier) {
    list = list.filter((s) => {
      const avg = s.academicAverage ?? 0;
      if (academicTier === 'distinction') return avg >= 80;
      if (academicTier === 'good') return avg >= 60 && avg < 80;
      if (academicTier === 'needs_support') return avg < 60;
      return true;
    });
  }

  if (quickFilter) {
    list = list.filter((s) => {
      const avg = s.academicAverage ?? 0;
      const att = s.attendancePercentage ?? 0;
      if (quickFilter === 'top_performers') return avg > 85;
      if (quickFilter === 'low_attendance') return s.attendancePercentage !== null && att < 75;
      if (quickFilter === 'needs_attention') return (s.attendancePercentage !== null && att < 75) || (s.academicAverage !== null && avg < 60);
      return true;
    });
  }

  list.sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'attendance') {
      cmp = (a.attendancePercentage ?? -1) - (b.attendancePercentage ?? -1);
    } else if (sortBy === 'score') {
      cmp = (a.academicAverage ?? -1) - (b.academicAverage ?? -1);
    } else if (sortBy === 'name') {
      cmp = a.fullName.localeCompare(b.fullName);
    } else {
      cmp = a.rollNumber.localeCompare(b.rollNumber);
    }
    return cmp * sortDir;
  });

  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const items = list.slice((safePage - 1) * pageSize, safePage * pageSize);

  res.json({
    items,
    total,
    page: safePage,
    pageSize,
    totalPages,
  });
});

apiRouter.get('/students/:id', authenticate, (req: Request, res: Response) => {
  const id = String(req.params.id);

  if (req.user?.role === 'student') {
    if (req.user.studentId !== id) {
      res.status(403).json({ error: 'Students may only access their own academic profile.' });
      return;
    }
  } else if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses) {
    if (!req.user.teacherId || !teacherHasStudentAccess(req.user.teacherId, id)) {
      res.status(403).json({ error: 'You do not have access to students outside your assigned classes.' });
      return;
    }
  }

  const detail = getStudentDetail(id);
  if (!detail) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  res.json(detail);
});

apiRouter.post('/students', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { fullName, email, password, rollNumber, enrollmentNumber, sectionId } = req.body || {};
  if (!fullName || !email || !rollNumber || !sectionId) {
    res.status(400).json({ error: 'Full name, email, roll number, and section are required.' });
    return;
  }

  const sec = db
    .prepare(
      `SELECT sec.id, sec.department_id, sem.id AS semester_id, sem.course_id, sem.semester_number, sem.academic_session_id
       FROM sections sec JOIN semesters sem ON sem.id = sec.semester_id WHERE sec.id = ?`
    )
    .get(sectionId) as
    | {
        id: string;
        department_id: string;
        semester_id: string;
        course_id: string;
        semester_number: number;
        academic_session_id: string;
      }
    | undefined;

  if (!sec) {
    res.status(404).json({ error: 'Selected section does not exist.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID()}`;
  const studentId = `stu-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const pwHash = hashPassword(password || 'EduTrack#Student26');
  const enrollNo = enrollmentNumber || `ENR-2026-${Math.floor(10000 + Math.random() * 89999)}`;

  try {
    db.exec('BEGIN;');
    db.prepare(
      'INSERT INTO users (id, email, password_hash, full_name, role, is_active, can_access_all_classes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)'
    ).run(userId, String(email).trim(), pwHash, String(fullName).trim(), 'student', now, now);

    db.prepare(
      `INSERT INTO students (id, user_id, roll_number, enrollment_number, department_id, course_id, semester_id, section_id, academic_session_id, admission_year, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 2026, 'active')`
    ).run(
      studentId,
      userId,
      String(rollNumber).trim(),
      enrollNo,
      sec.department_id,
      sec.course_id,
      sec.semester_id,
      sec.id,
      sec.academic_session_id
    );

    const subjects = db
      .prepare('SELECT id FROM subjects WHERE course_id = ? AND semester_number = ?')
      .all(sec.course_id, sec.semester_number) as Array<{ id: string }>;

    for (const sb of subjects) {
      db.prepare(
        'INSERT INTO enrollments (id, student_id, subject_id, section_id, academic_session_id, enrolled_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(crypto.randomUUID(), studentId, sb.id, sec.id, sec.academic_session_id, now);
    }

    writeAuditLog({
      actorUserId: req.user!.id,
      action: 'CREATE_STUDENT',
      entityType: 'student',
      entityId: studentId,
      newValue: { fullName, email, rollNumber, sectionId },
    });

    db.exec('COMMIT;');
    res.status(201).json({ id: studentId, userId });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(409).json({ error: (err as Error).message || 'Duplicate email or roll number.' });
  }
});

// ---------------------------------------------------------------------------
// 7. ATTENDANCE MANAGEMENT SYSTEM
// ---------------------------------------------------------------------------
apiRouter.get('/attendance/session-roster', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const subjectId = String(req.query.subjectId || '');
  const sectionId = String(req.query.sectionId || '');
  const date = String(req.query.date || '');
  const slotLabel = String(req.query.slotLabel || '09:30 AM');

  if (!subjectId || !sectionId || !date) {
    res.status(400).json({ error: 'subjectId, sectionId, and date are required.' });
    return;
  }

  if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses) {
    if (!req.user.teacherId || !teacherHasAssignment(req.user.teacherId, subjectId, sectionId)) {
      res.status(403).json({ error: 'You are not assigned to this subject and section.' });
      return;
    }
  }

  const existingSession = db
    .prepare(
      `SELECT cs.*, u.full_name AS created_by_name
       FROM class_sessions cs
       JOIN users u ON u.id = cs.created_by
       WHERE cs.subject_id = ? AND cs.section_id = ? AND cs.session_date = ? AND cs.slot_label = ?`
    )
    .get(subjectId, sectionId, date, slotLabel) as
    | { id: string; topic: string | null; created_by_name: string; created_at: string }
    | undefined;

  const roster = db
    .prepare(
      `SELECT st.id AS student_id, st.roll_number, u.full_name, u.email
       FROM enrollments e
       JOIN students st ON st.id = e.student_id
       JOIN users u ON u.id = st.user_id
       WHERE e.subject_id = ? AND e.section_id = ?
       ORDER BY st.roll_number ASC`
    )
    .all(subjectId, sectionId) as Array<{
    student_id: string;
    roll_number: string;
    full_name: string;
    email: string;
  }>;

  if (existingSession) {
    const records = db
      .prepare(
        `SELECT ar.id AS record_id, ar.student_id, ar.status, ar.modification_reason, ar.modified_at
         FROM attendance_records ar
         WHERE ar.class_session_id = ?`
      )
      .all(existingSession.id) as Array<{
      record_id: string;
      student_id: string;
      status: 'present' | 'absent';
      modification_reason: string | null;
      modified_at: string | null;
    }>;
    const recMap = new Map(records.map((r) => [r.student_id, r]));
    res.json({
      alreadyRecorded: true,
      session: existingSession,
      roster: roster.map((st) => ({
        ...st,
        recordId: recMap.get(st.student_id)?.record_id || null,
        status: recMap.get(st.student_id)?.status || 'present',
        modificationReason: recMap.get(st.student_id)?.modification_reason || null,
        modifiedAt: recMap.get(st.student_id)?.modified_at || null,
      })),
    });
    return;
  }

  res.json({
    alreadyRecorded: false,
    session: null,
    roster: roster.map((st) => ({
      ...st,
      recordId: null,
      status: 'present' as const,
      modificationReason: null,
      modifiedAt: null,
    })),
  });
});

apiRouter.post('/attendance/sessions', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const { subjectId, sectionId, sessionDate, slotLabel, topic, records } = req.body || {};
  if (!subjectId || !sectionId || !sessionDate || !Array.isArray(records) || records.length === 0) {
    res.status(400).json({ error: 'subjectId, sectionId, sessionDate, and student records are required.' });
    return;
  }
  const slot = String(slotLabel || '09:30 AM');

  if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses) {
    if (!req.user.teacherId || !teacherHasAssignment(req.user.teacherId, subjectId, sectionId)) {
      res.status(403).json({ error: 'Forbidden: you are not assigned to teach this class.' });
      return;
    }
  }

  // Prevent accidental duplicates
  const dup = db
    .prepare(
      'SELECT id FROM class_sessions WHERE subject_id = ? AND section_id = ? AND session_date = ? AND slot_label = ?'
    )
    .get(subjectId, sectionId, sessionDate, slot);

  if (dup) {
    res.status(409).json({
      error: 'Attendance has already been recorded for this subject, section, date, and slot. Use authorized record correction instead.',
    });
    return;
  }

  // Determine teacher_id
  let teacherId = req.user?.teacherId;
  if (!teacherId) {
    const fa = db
      .prepare('SELECT teacher_id FROM faculty_assignments WHERE subject_id = ? AND section_id = ? LIMIT 1')
      .get(subjectId, sectionId) as { teacher_id: string } | undefined;
    teacherId = fa?.teacher_id;
  }
  if (!teacherId) {
    const fallback = db.prepare('SELECT id FROM teachers LIMIT 1').get() as { id: string } | undefined;
    teacherId = fallback?.id;
  }
  if (!teacherId) {
    res.status(400).json({ error: 'No faculty record available to anchor class session.' });
    return;
  }

  const currentSession = getCurrentAcademicSession();
  const classSessionId = `cs-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const config = getInstitutionConfig();

  try {
    db.exec('BEGIN;');
    db.prepare(
      `INSERT INTO class_sessions (id, subject_id, section_id, teacher_id, academic_session_id, session_date, slot_label, topic, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      classSessionId,
      subjectId,
      sectionId,
      teacherId,
      currentSession.id,
      sessionDate,
      slot,
      topic || null,
      req.user!.id,
      now
    );

    const insertRec = db.prepare(
      `INSERT INTO attendance_records (id, class_session_id, student_id, status, recorded_by, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const r of records) {
      if (r.status !== 'present' && r.status !== 'absent') {
        throw new Error(`Invalid attendance status for student ${r.studentId}`);
      }
      insertRec.run(crypto.randomUUID(), classSessionId, r.studentId, r.status, req.user!.id, now);
    }

    writeAuditLog({
      actorUserId: req.user!.id,
      action: 'SUBMIT_CLASS_ATTENDANCE',
      entityType: 'class_session',
      entityId: classSessionId,
      newValue: {
        subjectId,
        sectionId,
        sessionDate,
        slotLabel: slot,
        presentCount: records.filter((r: { status: string }) => r.status === 'present').length,
        absentCount: records.filter((r: { status: string }) => r.status === 'absent').length,
      },
    });

    // Notify any absent students whose overall attendance drops below threshold
    const subjectRow = db.prepare('SELECT code, name FROM subjects WHERE id = ?').get(subjectId) as
      | { code: string; name: string }
      | undefined;
    for (const r of records) {
      if (r.status === 'absent') {
        const stats = db
          .prepare(
            `SELECT st.user_id,
                    COUNT(*) AS total,
                    SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS attended
             FROM attendance_records ar
             JOIN students st ON st.id = ar.student_id
             WHERE ar.student_id = ?`
          )
          .get(r.studentId) as { user_id: string; total: number; attended: number } | undefined;
        if (stats && stats.total > 0) {
          const pct = calculateAttendancePercentage(stats.attended, stats.total) ?? 100;
          if (pct < config.attendanceThreshold) {
            // Avoid duplicate unread attendance_warning today
            const existingNtf = db
              .prepare(
                `SELECT 1 FROM notifications WHERE user_id = ? AND category = 'attendance_warning' AND is_read = 0 AND created_at >= ? LIMIT 1`
              )
              .get(stats.user_id, `${sessionDate}T00:00:00.000Z`);
            if (!existingNtf) {
              db.prepare(
                `INSERT INTO notifications (id, user_id, category, severity, title, message, is_read, related_entity_type, related_entity_id, created_at)
                 VALUES (?, ?, 'attendance_warning', 'warning', ?, ?, 0, 'student', ?, ?)`
              ).run(
                crypto.randomUUID(),
                stats.user_id,
                `Attendance Alert (${pct}%)`,
                `Following absence on ${sessionDate} in ${subjectRow?.code || 'class'}, your overall attendance is ${pct}%, below the ${config.attendanceThreshold}% requirement.`,
                r.studentId,
                now
              );
            }
          }
        }
      }
    }

    db.exec('COMMIT;');
    res.status(201).json({ classSessionId });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.patch('/attendance/records/:id', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const recordId = String(req.params.id);
  const { status, reason } = req.body || {};

  if (status !== 'present' && status !== 'absent') {
    res.status(400).json({ error: 'Status must be present or absent.' });
    return;
  }
  if (typeof reason !== 'string' || reason.trim().length < 4) {
    res.status(400).json({ error: 'A clear audit reason (minimum 4 characters) is required when modifying submitted attendance.' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT ar.*, cs.subject_id, cs.section_id, cs.session_date, st.user_id AS student_user_id, sb.code AS subject_code
       FROM attendance_records ar
       JOIN class_sessions cs ON cs.id = ar.class_session_id
       JOIN students st ON st.id = ar.student_id
       JOIN subjects sb ON sb.id = cs.subject_id
       WHERE ar.id = ?`
    )
    .get(recordId) as
    | {
        id: string;
        student_id: string;
        status: string;
        subject_id: string;
        section_id: string;
        session_date: string;
        student_user_id: string;
        subject_code: string;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }

  if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses) {
    if (!req.user.teacherId || !teacherHasAssignment(req.user.teacherId, existing.subject_id, existing.section_id)) {
      res.status(403).json({ error: 'You are not authorized to modify attendance for this class.' });
      return;
    }
  }

  const now = new Date().toISOString();
  db.exec('BEGIN;');
  try {
    db.prepare(
      `UPDATE attendance_records
       SET status = ?, modified_by = ?, modification_reason = ?, modified_at = ?
       WHERE id = ?`
    ).run(status, req.user!.id, reason.trim(), now, recordId);

    writeAuditLog({
      actorUserId: req.user!.id,
      action: 'CORRECT_ATTENDANCE_RECORD',
      entityType: 'attendance_record',
      entityId: recordId,
      oldValue: { status: existing.status, sessionDate: existing.session_date },
      newValue: { status, sessionDate: existing.session_date },
      reason: reason.trim(),
    });

    db.prepare(
      `INSERT INTO notifications (id, user_id, category, severity, title, message, is_read, related_entity_type, related_entity_id, created_at)
       VALUES (?, ?, 'attendance_updated', 'info', ?, ?, 0, 'attendance_record', ?, ?)`
    ).run(
      crypto.randomUUID(),
      existing.student_user_id,
      `Attendance Record Updated (${existing.subject_code})`,
      `Your attendance on ${existing.session_date} for ${existing.subject_code} was corrected from ${existing.status} to ${status}. Reason: ${reason.trim()}`,
      recordId,
      now
    );

    db.exec('COMMIT;');
    res.json({ ok: true, id: recordId, status, modifiedAt: now });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.get('/attendance/records', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const subjectId = (req.query.subjectId as string) || undefined;
  const sectionId = (req.query.sectionId as string) || undefined;
  const status = (req.query.status as string) || undefined;
  const search = String(req.query.search || '').trim().toLowerCase();
  const startDate = (req.query.startDate as string) || undefined;
  const endDate = (req.query.endDate as string) || undefined;
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize || 20)));

  const where: string[] = [];
  const params: Array<string> = [];

  if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses && req.user.teacherId) {
    where.push(
      `EXISTS (SELECT 1 FROM faculty_assignments fa WHERE fa.teacher_id = ? AND fa.subject_id = cs.subject_id AND fa.section_id = cs.section_id)`
    );
    params.push(req.user.teacherId);
  }
  if (subjectId) {
    where.push('cs.subject_id = ?');
    params.push(subjectId);
  }
  if (sectionId) {
    where.push('cs.section_id = ?');
    params.push(sectionId);
  }
  if (status === 'present' || status === 'absent') {
    where.push('ar.status = ?');
    params.push(status);
  }
  if (startDate) {
    where.push('cs.session_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('cs.session_date <= ?');
    params.push(endDate);
  }
  if (search) {
    where.push('(LOWER(stu_u.full_name) LIKE ? OR LOWER(st.roll_number) LIKE ? OR LOWER(sb.code) LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM attendance_records ar
       JOIN class_sessions cs ON cs.id = ar.class_session_id
       JOIN students st ON st.id = ar.student_id
       JOIN users stu_u ON stu_u.id = st.user_id
       JOIN subjects sb ON sb.id = cs.subject_id
       ${whereSql}`
    )
    .get(...params) as { cnt: number };

  const offset = (page - 1) * pageSize;
  const items = db
    .prepare(
      `SELECT ar.id, ar.status, ar.recorded_at, ar.modified_at, ar.modification_reason,
              cs.session_date, cs.slot_label, cs.topic,
              st.id AS student_id, st.roll_number, stu_u.full_name AS student_name,
              sb.code AS subject_code, sb.name AS subject_name,
              sec.name AS section_name,
              rec_u.full_name AS recorded_by_name,
              mod_u.full_name AS modified_by_name
       FROM attendance_records ar
       JOIN class_sessions cs ON cs.id = ar.class_session_id
       JOIN students st ON st.id = ar.student_id
       JOIN users stu_u ON stu_u.id = st.user_id
       JOIN subjects sb ON sb.id = cs.subject_id
       JOIN sections sec ON sec.id = cs.section_id
       JOIN users rec_u ON rec_u.id = ar.recorded_by
       LEFT JOIN users mod_u ON mod_u.id = ar.modified_by
       ${whereSql}
       ORDER BY cs.session_date DESC, st.roll_number ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  res.json({
    items,
    total: countRow.cnt,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(countRow.cnt / pageSize)),
  });
});

apiRouter.post('/attendance/predict', authenticate, (req: Request, res: Response) => {
  const { attended, conducted, threshold } = req.body || {};
  const config = getInstitutionConfig();
  const att = Number(attended);
  const cond = Number(conducted);
  const thr = threshold !== undefined ? Number(threshold) : config.attendanceThreshold;
  if (!Number.isFinite(att) || !Number.isFinite(cond) || att < 0 || cond < 0 || att > cond) {
    res.status(400).json({ error: 'Valid non-negative attended and conducted counts (attended <= conducted) are required.' });
    return;
  }
  res.json(predictAttendance(att, cond, thr, config.nearThresholdMargin));
});

// ---------------------------------------------------------------------------
// 8. ACADEMIC PERFORMANCE & MARKS MANAGEMENT
// ---------------------------------------------------------------------------
apiRouter.get('/academics/assessments', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const subjectId = (req.query.subjectId as string) || undefined;
  const sectionId = (req.query.sectionId as string) || undefined;
  const assessmentType = (req.query.assessmentType as string) || undefined;

  const where: string[] = [];
  const params: Array<string> = [];

  if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses && req.user.teacherId) {
    where.push(
      `EXISTS (SELECT 1 FROM faculty_assignments fa WHERE fa.teacher_id = ? AND fa.subject_id = a.subject_id AND fa.section_id = a.section_id)`
    );
    params.push(req.user.teacherId);
  }
  if (subjectId) {
    where.push('a.subject_id = ?');
    params.push(subjectId);
  }
  if (sectionId) {
    where.push('a.section_id = ?');
    params.push(sectionId);
  }
  if (assessmentType) {
    where.push('a.assessment_type = ?');
    params.push(assessmentType);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const items = db
    .prepare(
      `SELECT a.*, sb.code AS subject_code, sb.name AS subject_name, sec.name AS section_name,
              COUNT(m.id) AS graded_count,
              ROUND(AVG(m.marks_obtained), 1) AS avg_marks,
              MAX(m.marks_obtained) AS highest_marks,
              MIN(m.marks_obtained) AS lowest_marks,
              SUM(CASE WHEN m.marks_obtained >= a.passing_marks THEN 1 ELSE 0 END) AS pass_count
       FROM assessments a
       JOIN subjects sb ON sb.id = a.subject_id
       JOIN sections sec ON sec.id = a.section_id
       LEFT JOIN marks m ON m.assessment_id = a.id
       ${whereSql}
       GROUP BY a.id
       ORDER BY a.due_date DESC, sb.code ASC`
    )
    .all(...params);

  res.json({ items, config: getInstitutionConfig() });
});

apiRouter.post('/academics/assessments', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const { subjectId, sectionId, title, assessmentType, maxMarks, passingMarks, weightage, dueDate } = req.body || {};
  if (!subjectId || !sectionId || !title || !assessmentType || !maxMarks) {
    res.status(400).json({ error: 'subjectId, sectionId, title, assessmentType, and maxMarks are required.' });
    return;
  }

  if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses) {
    if (!req.user.teacherId || !teacherHasAssignment(req.user.teacherId, subjectId, sectionId)) {
      res.status(403).json({ error: 'Forbidden: you are not assigned to this subject and section.' });
      return;
    }
  }

  const max = Number(maxMarks);
  const pass = passingMarks !== undefined ? Number(passingMarks) : Math.round(max * 0.4);
  const wt = weightage !== undefined ? Number(weightage) : 10;
  if (!Number.isFinite(max) || max <= 0 || pass < 0 || pass > max) {
    res.status(400).json({ error: 'Invalid maxMarks or passingMarks configuration.' });
    return;
  }

  const id = `ass-${crypto.randomUUID()}`;
  const session = getCurrentAcademicSession();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO assessments (id, subject_id, section_id, academic_session_id, title, assessment_type, max_marks, passing_marks, weightage, due_date, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    subjectId,
    sectionId,
    session.id,
    String(title).trim(),
    assessmentType,
    max,
    pass,
    wt,
    dueDate || now.slice(0, 10),
    req.user!.id,
    now
  );

  writeAuditLog({
    actorUserId: req.user!.id,
    action: 'CREATE_ASSESSMENT',
    entityType: 'assessment',
    entityId: id,
    newValue: { subjectId, sectionId, title, assessmentType, maxMarks: max, passingMarks: pass },
  });

  res.status(201).json({ id });
});

apiRouter.get('/academics/assessments/:id/marks', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const assessmentId = String(req.params.id);
  const assessment = db
    .prepare(
      `SELECT a.*, sb.code AS subject_code, sb.name AS subject_name, sec.name AS section_name
       FROM assessments a
       JOIN subjects sb ON sb.id = a.subject_id
       JOIN sections sec ON sec.id = a.section_id
       WHERE a.id = ?`
    )
    .get(assessmentId) as
    | {
        id: string;
        subject_id: string;
        section_id: string;
        title: string;
        assessment_type: string;
        max_marks: number;
        passing_marks: number;
        weightage: number;
        due_date: string;
        subject_code: string;
        subject_name: string;
        section_name: string;
      }
    | undefined;

  if (!assessment) {
    res.status(404).json({ error: 'Assessment not found.' });
    return;
  }

  if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses) {
    if (!req.user.teacherId || !teacherHasAssignment(req.user.teacherId, assessment.subject_id, assessment.section_id)) {
      res.status(403).json({ error: 'Forbidden: you do not have access to this assessment.' });
      return;
    }
  }

  const config = getInstitutionConfig();
  const rows = db
    .prepare(
      `SELECT st.id AS student_id, st.roll_number, u.full_name, u.email,
              m.id AS mark_id, m.marks_obtained, m.remarks, m.updated_at
       FROM enrollments e
       JOIN students st ON st.id = e.student_id
       JOIN users u ON u.id = st.user_id
       LEFT JOIN marks m ON m.student_id = st.id AND m.assessment_id = ?
       WHERE e.subject_id = ? AND e.section_id = ?
       ORDER BY st.roll_number ASC`
    )
    .all(assessmentId, assessment.subject_id, assessment.section_id) as Array<{
    student_id: string;
    roll_number: string;
    full_name: string;
    email: string;
    mark_id: string | null;
    marks_obtained: number | null;
    remarks: string | null;
    updated_at: string | null;
  }>;

  const roster = rows.map((r) => {
    const pct =
      r.marks_obtained !== null ? Math.round((r.marks_obtained / assessment.max_marks) * 1000) / 10 : null;
    const grade = computeGrade(pct, config.gradeScale);
    return {
      studentId: r.student_id,
      rollNumber: r.roll_number,
      fullName: r.full_name,
      email: r.email,
      markId: r.mark_id,
      marksObtained: r.marks_obtained,
      percentage: pct,
      grade: grade.grade,
      passed: r.marks_obtained !== null ? r.marks_obtained >= assessment.passing_marks : null,
      remarks: r.remarks,
      updatedAt: r.updated_at,
    };
  });

  const graded = roster.filter((r) => r.marksObtained !== null);
  const scores = graded.map((r) => r.marksObtained as number);
  const passCount = graded.filter((r) => r.passed).length;

  const gradeCounts = new Map<string, number>(config.gradeScale.map((g) => [g.grade, 0]));
  for (const r of graded) {
    gradeCounts.set(r.grade, (gradeCounts.get(r.grade) || 0) + 1);
  }

  res.json({
    assessment,
    roster,
    stats: {
      totalStudents: roster.length,
      gradedCount: graded.length,
      averageMarks: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0,
      highestMarks: scores.length ? Math.max(...scores) : 0,
      lowestMarks: scores.length ? Math.min(...scores) : 0,
      passPercentage: graded.length ? Math.round((passCount / graded.length) * 1000) / 10 : 0,
      failPercentage: graded.length ? Math.round(((graded.length - passCount) / graded.length) * 1000) / 10 : 0,
      gradeDistribution: Array.from(gradeCounts.entries()).map(([grade, count]) => ({ grade, count })),
    },
  });
});

apiRouter.put('/academics/assessments/:id/marks', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const assessmentId = String(req.params.id);
  const { entries } = req.body || {};

  if (!Array.isArray(entries) || entries.length === 0) {
    res.status(400).json({ error: 'entries array is required.' });
    return;
  }

  const assessment = db
    .prepare(
      `SELECT a.*, sb.code AS subject_code
       FROM assessments a JOIN subjects sb ON sb.id = a.subject_id WHERE a.id = ?`
    )
    .get(assessmentId) as
    | { id: string; subject_id: string; section_id: string; max_marks: number; title: string; subject_code: string }
    | undefined;

  if (!assessment) {
    res.status(404).json({ error: 'Assessment not found.' });
    return;
  }

  if (req.user?.role === 'teacher' && !req.user.canAccessAllClasses) {
    if (!req.user.teacherId || !teacherHasAssignment(req.user.teacherId, assessment.subject_id, assessment.section_id)) {
      res.status(403).json({ error: 'Forbidden: you cannot upload marks for an unassigned class.' });
      return;
    }
  }

  const now = new Date().toISOString();
  let updatedCount = 0;

  try {
    db.exec('BEGIN;');
    for (const item of entries) {
      let studentId = item.studentId as string | undefined;
      if (!studentId && item.rollNumber) {
        const st = db
          .prepare('SELECT id FROM students WHERE LOWER(roll_number) = LOWER(?)')
          .get(String(item.rollNumber).trim()) as { id: string } | undefined;
        studentId = st?.id;
      }
      if (!studentId) {
        throw new Error(`Student not found for entry (${item.rollNumber || 'unknown'}).`);
      }

      const val = Number(item.marksObtained);
      if (!Number.isFinite(val) || val < 0 || val > assessment.max_marks) {
        throw new Error(
          `Marks (${item.marksObtained}) must be between 0 and ${assessment.max_marks} for student ${studentId}.`
        );
      }

      const existing = db
        .prepare('SELECT id, marks_obtained FROM marks WHERE assessment_id = ? AND student_id = ?')
        .get(assessmentId, studentId) as { id: string; marks_obtained: number } | undefined;

      if (existing) {
        if (existing.marks_obtained !== val) {
          db.prepare(
            'UPDATE marks SET marks_obtained = ?, remarks = ?, modified_by = ?, updated_at = ? WHERE id = ?'
          ).run(val, item.remarks || null, req.user!.id, now, existing.id);

          writeAuditLog({
            actorUserId: req.user!.id,
            action: 'UPDATE_STUDENT_MARKS',
            entityType: 'mark',
            entityId: existing.id,
            oldValue: { marksObtained: existing.marks_obtained, assessmentId },
            newValue: { marksObtained: val, assessmentId },
            reason: item.reason || 'Faculty marks update',
          });
        }
      } else {
        db.prepare(
          'INSERT INTO marks (id, assessment_id, student_id, marks_obtained, remarks, entered_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(crypto.randomUUID(), assessmentId, studentId, val, item.remarks || null, req.user!.id, now);
      }

      const stuUser = db.prepare('SELECT user_id FROM students WHERE id = ?').get(studentId) as
        | { user_id: string }
        | undefined;
      if (stuUser) {
        db.prepare(
          `INSERT INTO notifications (id, user_id, category, severity, title, message, is_read, related_entity_type, related_entity_id, created_at)
           VALUES (?, ?, 'marks_published', 'info', ?, ?, 0, 'assessment', ?, ?)`
        ).run(
          crypto.randomUUID(),
          stuUser.user_id,
          `Marks Updated: ${assessment.subject_code}`,
          `${assessment.title}: recorded ${val} / ${assessment.max_marks}.`,
          assessmentId,
          now
        );
      }
      updatedCount++;
    }
    db.exec('COMMIT;');
    res.json({ ok: true, updatedCount });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(400).json({ error: (err as Error).message });
  }
});

// ---------------------------------------------------------------------------
// 9. ADVANCED ANALYTICS
// ---------------------------------------------------------------------------
apiRouter.get('/analytics', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const departmentId = (req.query.departmentId as string) || undefined;
  const semesterNumber = req.query.semesterNumber ? Number(req.query.semesterNumber) : undefined;
  const sectionId = (req.query.sectionId as string) || undefined;
  const subjectId = (req.query.subjectId as string) || undefined;
  const config = getInstitutionConfig();

  const teacherRestriction =
    req.user?.role === 'teacher' && !req.user.canAccessAllClasses ? req.user.teacherId : undefined;

  const students = getStudentMetricsList({
    departmentId,
    semesterNumber,
    sectionId,
    subjectId,
    teacherIdRestricted: teacherRestriction,
  });

  // Scatter data: Attendance % vs Academic Score
  const scatterData = students
    .filter((s) => s.attendancePercentage !== null && s.academicAverage !== null)
    .map((s) => ({
      studentId: s.studentId,
      name: s.fullName,
      rollNumber: s.rollNumber,
      department: s.departmentCode,
      section: s.sectionName,
      attendance: s.attendancePercentage as number,
      academicScore: s.academicAverage as number,
      grade: s.grade,
    }));

  // Groupings
  const groupStats = <K extends string>(keyFn: (s: (typeof students)[0]) => K) => {
    const map = new Map<K, { label: K; count: number; attSum: number; attCnt: number; scoreSum: number; scoreCnt: number; below75: number }>();
    for (const s of students) {
      const k = keyFn(s);
      const entry = map.get(k) || { label: k, count: 0, attSum: 0, attCnt: 0, scoreSum: 0, scoreCnt: 0, below75: 0 };
      entry.count++;
      if (s.attendancePercentage !== null) {
        entry.attSum += s.attendancePercentage;
        entry.attCnt++;
        if (s.attendancePercentage < config.attendanceThreshold) entry.below75++;
      }
      if (s.academicAverage !== null) {
        entry.scoreSum += s.academicAverage;
        entry.scoreCnt++;
      }
      map.set(k, entry);
    }
    return Array.from(map.values()).map((e) => ({
      label: e.label,
      students: e.count,
      attendanceRate: e.attCnt > 0 ? Math.round((e.attSum / e.attCnt) * 10) / 10 : 0,
      academicAverage: e.scoreCnt > 0 ? Math.round((e.scoreSum / e.scoreCnt) * 10) / 10 : 0,
      belowThreshold: e.below75,
    }));
  };

  const byDepartment = groupStats((s) => s.departmentCode);
  const bySemester = groupStats((s) => `Sem ${s.semesterNumber}`).sort((a, b) => a.label.localeCompare(b.label));
  const bySection = groupStats((s) => s.sectionName).sort((a, b) => a.label.localeCompare(b.label));

  // Monthly attendance pattern (scoped for restricted teachers)
  const monthlyRows = db
    .prepare(
      `SELECT strftime('%Y-%m', cs.session_date) AS month,
              COUNT(*) AS total,
              SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_count
       FROM attendance_records ar
       JOIN class_sessions cs ON cs.id = ar.class_session_id
       JOIN students st ON st.id = ar.student_id
       JOIN semesters sem ON sem.id = st.semester_id
       WHERE (? IS NULL OR st.department_id = ?)
         AND (? IS NULL OR sem.semester_number = ?)
         AND (? IS NULL OR st.section_id = ?)
         AND (? IS NULL OR cs.subject_id = ?)
         AND (? IS NULL OR EXISTS (
           SELECT 1 FROM faculty_assignments fa
           WHERE fa.teacher_id = ? AND fa.subject_id = cs.subject_id AND fa.section_id = cs.section_id
         ))
       GROUP BY month
       ORDER BY month ASC`
    )
    .all(
      departmentId || null,
      departmentId || null,
      semesterNumber || null,
      semesterNumber || null,
      sectionId || null,
      sectionId || null,
      subjectId || null,
      subjectId || null,
      teacherRestriction || null,
      teacherRestriction || null
    ) as Array<{ month: string; total: number; present_count: number }>;

  const monthlyPattern = monthlyRows.map((r) => ({
    month: r.month,
    attendanceRate: r.total > 0 ? Math.round((r.present_count / r.total) * 1000) / 10 : 0,
  }));

  // Subject analytics (scoped for restricted teachers)
  const subjectAnalytics = db
    .prepare(
      `SELECT sb.code, sb.name,
              ROUND((SELECT AVG(CASE WHEN ar.status = 'present' THEN 100.0 ELSE 0.0 END)
                     FROM attendance_records ar
                     JOIN class_sessions cs ON cs.id = ar.class_session_id
                     WHERE cs.subject_id = sb.id), 1) AS attendance_rate,
              ROUND((SELECT AVG((m.marks_obtained / a.max_marks) * 100.0)
                     FROM marks m
                     JOIN assessments a ON a.id = m.assessment_id
                     WHERE a.subject_id = sb.id), 1) AS academic_average
       FROM subjects sb
       WHERE (? IS NULL OR sb.department_id = ?)
         AND (? IS NULL OR sb.semester_number = ?)
         AND (? IS NULL OR EXISTS (
           SELECT 1 FROM faculty_assignments fa
           WHERE fa.teacher_id = ? AND fa.subject_id = sb.id
         ))
       ORDER BY sb.code ASC`
    )
    .all(
      departmentId || null,
      departmentId || null,
      semesterNumber || null,
      semesterNumber || null,
      teacherRestriction || null,
      teacherRestriction || null
    );

  const gradeCounts = new Map<string, number>(config.gradeScale.map((g) => [g.grade, 0]));
  for (const s of students.filter((x) => x.academicAverage !== null)) {
    gradeCounts.set(s.grade, (gradeCounts.get(s.grade) || 0) + 1);
  }

  const topPerformers = [...students]
    .filter((s) => s.academicAverage !== null)
    .sort((a, b) => (b.academicAverage ?? 0) - (a.academicAverage ?? 0))
    .slice(0, 8);

  const academicSupportStudents = [...students]
    .filter(
      (s) =>
        (s.academicAverage !== null && s.academicAverage < 58) ||
        (s.attendancePercentage !== null && s.attendancePercentage < config.attendanceThreshold)
    )
    .sort((a, b) => (a.academicAverage ?? 0) - (b.academicAverage ?? 0))
    .slice(0, 12);

  res.json({
    scatterData,
    byDepartment,
    bySemester,
    bySection,
    monthlyPattern,
    subjectAnalytics,
    gradeDistribution: Array.from(gradeCounts.entries()).map(([grade, count]) => ({ grade, count })),
    topPerformers,
    academicSupportStudents,
    totalEvaluated: students.length,
    passPercentage:
      students.filter((s) => s.academicAverage !== null).length > 0
        ? Math.round(
            (students.filter((s) => (s.academicAverage ?? 0) >= config.defaultPassingPercentage).length /
              students.filter((s) => s.academicAverage !== null).length) *
              1000
          ) / 10
        : 0,
  });
});

// ---------------------------------------------------------------------------
// 10. FACULTY MANAGEMENT
// ---------------------------------------------------------------------------
apiRouter.get('/faculty', authenticate, requireRole('admin', 'teacher'), (_req: Request, res: Response) => {
  const faculty = db
    .prepare(
      `SELECT t.id, t.user_id, t.faculty_code, t.department_id, t.designation, t.specialization,
              u.full_name, u.email, u.is_active, u.can_access_all_classes,
              d.code AS department_code, d.name AS department_name,
              (SELECT COUNT(*) FROM class_sessions cs WHERE cs.teacher_id = t.id) AS classes_conducted
       FROM teachers t
       JOIN users u ON u.id = t.user_id
       JOIN departments d ON d.id = t.department_id
       ORDER BY t.faculty_code ASC`
    )
    .all() as Array<{
    id: string;
    user_id: string;
    faculty_code: string;
    department_id: string;
    designation: string;
    specialization: string;
    full_name: string;
    email: string;
    is_active: number;
    can_access_all_classes: number;
    department_code: string;
    department_name: string;
    classes_conducted: number;
  }>;

  const assignments = db
    .prepare(
      `SELECT fa.id, fa.teacher_id, fa.subject_id, fa.section_id,
              sb.code AS subject_code, sb.name AS subject_name, sec.name AS section_name
       FROM faculty_assignments fa
       JOIN subjects sb ON sb.id = fa.subject_id
       JOIN sections sec ON sec.id = fa.section_id`
    )
    .all() as Array<{
    id: string;
    teacher_id: string;
    subject_id: string;
    section_id: string;
    subject_code: string;
    subject_name: string;
    section_name: string;
  }>;

  const items = faculty.map((f) => ({
    ...f,
    isActive: f.is_active === 1,
    canAccessAllClasses: f.can_access_all_classes === 1,
    assignments: assignments.filter((a) => a.teacher_id === f.id),
  }));

  res.json({ items });
});

apiRouter.get('/faculty/:id', authenticate, requireRole('admin', 'teacher'), (req: Request, res: Response) => {
  const id = String(req.params.id);
  const teacher = db
    .prepare(
      `SELECT t.*, u.full_name, u.email, u.is_active, u.can_access_all_classes,
              d.code AS department_code, d.name AS department_name
       FROM teachers t
       JOIN users u ON u.id = t.user_id
       JOIN departments d ON d.id = t.department_id
       WHERE t.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!teacher) {
    res.status(404).json({ error: 'Faculty member not found.' });
    return;
  }

  const assignedClasses = db
    .prepare(
      `SELECT fa.id AS assignment_id, sb.id AS subject_id, sb.code AS subject_code, sb.name AS subject_name, sb.credits,
              sec.id AS section_id, sec.name AS section_name, c.name AS course_name, sem.label AS semester_label,
              (SELECT COUNT(*) FROM class_sessions cs WHERE cs.teacher_id = fa.teacher_id AND cs.subject_id = fa.subject_id AND cs.section_id = fa.section_id) AS classes_conducted,
              (SELECT ROUND(AVG(CASE WHEN ar.status = 'present' THEN 100.0 ELSE 0.0 END), 1)
               FROM attendance_records ar JOIN class_sessions cs ON cs.id = ar.class_session_id
               WHERE cs.subject_id = fa.subject_id AND cs.section_id = fa.section_id) AS avg_attendance,
              (SELECT ROUND(AVG((m.marks_obtained / a.max_marks) * 100.0), 1)
               FROM marks m JOIN assessments a ON a.id = m.assessment_id
               WHERE a.subject_id = fa.subject_id AND a.section_id = fa.section_id) AS avg_score
       FROM faculty_assignments fa
       JOIN subjects sb ON sb.id = fa.subject_id
       JOIN sections sec ON sec.id = fa.section_id
       JOIN semesters sem ON sem.id = sec.semester_id
       JOIN courses c ON c.id = sem.course_id
       WHERE fa.teacher_id = ?`
    )
    .all(id);

  const recentActivity = db
    .prepare(
      `SELECT cs.id, cs.session_date, cs.slot_label, cs.topic, sb.code AS subject_code, sec.name AS section_name,
              SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_count,
              COUNT(ar.id) AS total_count
       FROM class_sessions cs
       JOIN subjects sb ON sb.id = cs.subject_id
       JOIN sections sec ON sec.id = cs.section_id
       LEFT JOIN attendance_records ar ON ar.class_session_id = cs.id
       WHERE cs.teacher_id = ?
       GROUP BY cs.id
       ORDER BY cs.session_date DESC
       LIMIT 12`
    )
    .all(id);

  res.json({ teacher, assignedClasses, recentActivity });
});

apiRouter.post('/faculty', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { fullName, email, facultyCode, departmentId, designation, specialization, password } = req.body || {};
  if (!fullName || !email || !facultyCode || !departmentId || !designation) {
    res.status(400).json({ error: 'All faculty profile fields are required.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID()}`;
  const teacherId = `fac-${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  try {
    db.exec('BEGIN;');
    db.prepare(
      'INSERT INTO users (id, email, password_hash, full_name, role, is_active, can_access_all_classes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)'
    ).run(userId, String(email).trim(), hashPassword(password || 'EduTrack#Faculty26'), String(fullName).trim(), 'teacher', now, now);

    db.prepare(
      'INSERT INTO teachers (id, user_id, faculty_code, department_id, designation, specialization) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(teacherId, userId, String(facultyCode).trim(), departmentId, String(designation).trim(), specialization || null);

    writeAuditLog({
      actorUserId: req.user!.id,
      action: 'CREATE_FACULTY',
      entityType: 'teacher',
      entityId: teacherId,
      newValue: { fullName, email, facultyCode, departmentId, designation },
    });

    db.exec('COMMIT;');
    res.status(201).json({ id: teacherId, userId });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(409).json({ error: (err as Error).message });
  }
});

apiRouter.post('/faculty/assignments', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { teacherId, subjectId, sectionId } = req.body || {};
  if (!teacherId || !subjectId || !sectionId) {
    res.status(400).json({ error: 'teacherId, subjectId, and sectionId are required.' });
    return;
  }
  const session = getCurrentAcademicSession();
  const id = `fa-${crypto.randomUUID()}`;
  try {
    db.prepare(
      'INSERT INTO faculty_assignments (id, teacher_id, subject_id, section_id, academic_session_id) VALUES (?, ?, ?, ?, ?)'
    ).run(id, teacherId, subjectId, sectionId, session.id);

    writeAuditLog({
      actorUserId: req.user!.id,
      action: 'ASSIGN_FACULTY',
      entityType: 'faculty_assignment',
      entityId: id,
      newValue: { teacherId, subjectId, sectionId },
    });
    res.status(201).json({ id });
  } catch (err) {
    res.status(409).json({ error: (err as Error).message || 'Assignment already exists.' });
  }
});

apiRouter.delete('/faculty/assignments/:id', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM faculty_assignments WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }
  db.prepare('DELETE FROM faculty_assignments WHERE id = ?').run(id);
  writeAuditLog({
    actorUserId: req.user!.id,
    action: 'REMOVE_FACULTY_ASSIGNMENT',
    entityType: 'faculty_assignment',
    entityId: id,
    oldValue: existing,
  });
  res.json({ ok: true });
});

apiRouter.patch('/users/:id/permissions', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const userId = String(req.params.id);
  const { isActive, canAccessAllClasses } = req.body || {};
  const existing = db
    .prepare('SELECT id, is_active, can_access_all_classes FROM users WHERE id = ?')
    .get(userId) as { id: string; is_active: number; can_access_all_classes: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : existing.is_active;
  const nextAllClasses =
    canAccessAllClasses !== undefined ? (canAccessAllClasses ? 1 : 0) : existing.can_access_all_classes;

  db.prepare('UPDATE users SET is_active = ?, can_access_all_classes = ?, updated_at = ? WHERE id = ?').run(
    nextActive,
    nextAllClasses,
    new Date().toISOString(),
    userId
  );

  writeAuditLog({
    actorUserId: req.user!.id,
    action: 'UPDATE_USER_PERMISSIONS',
    entityType: 'user',
    entityId: userId,
    oldValue: { isActive: existing.is_active === 1, canAccessAllClasses: existing.can_access_all_classes === 1 },
    newValue: { isActive: nextActive === 1, canAccessAllClasses: nextAllClasses === 1 },
  });

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 11. CLASS, SUBJECT & INSTITUTION STRUCTURE MANAGEMENT
// ---------------------------------------------------------------------------
apiRouter.get('/academics/structure', authenticate, requireRole('admin', 'teacher'), (_req: Request, res: Response) => {
  const departments = db
    .prepare(
      `SELECT d.*,
              (SELECT COUNT(*) FROM courses c WHERE c.department_id = d.id) AS course_count,
              (SELECT COUNT(*) FROM students s WHERE s.department_id = d.id) AS student_count,
              (SELECT COUNT(*) FROM teachers t WHERE t.department_id = d.id) AS faculty_count
       FROM departments d ORDER BY d.code ASC`
    )
    .all();

  const courses = db
    .prepare(
      `SELECT c.*, d.code AS department_code, d.name AS department_name,
              (SELECT COUNT(*) FROM subjects sb WHERE sb.course_id = c.id) AS subject_count,
              (SELECT COUNT(*) FROM students s WHERE s.course_id = c.id) AS student_count
       FROM courses c JOIN departments d ON d.id = c.department_id ORDER BY c.code ASC`
    )
    .all();

  const subjects = db
    .prepare(
      `SELECT sb.*, c.code AS course_code, c.name AS course_name, d.code AS department_code,
              (SELECT GROUP_CONCAT(DISTINCT u.full_name)
               FROM faculty_assignments fa
               JOIN teachers t ON t.id = fa.teacher_id
               JOIN users u ON u.id = t.user_id
               WHERE fa.subject_id = sb.id) AS assigned_faculty,
              (SELECT COUNT(*) FROM class_sessions cs WHERE cs.subject_id = sb.id) AS conducted_classes
       FROM subjects sb
       JOIN courses c ON c.id = sb.course_id
       JOIN departments d ON d.id = sb.department_id
       ORDER BY sb.code ASC`
    )
    .all();

  const sections = db
    .prepare(
      `SELECT sec.*, sem.semester_number, sem.label AS semester_label, c.code AS course_code, c.name AS course_name, d.code AS department_code,
              (SELECT COUNT(*) FROM students st WHERE st.section_id = sec.id) AS enrolled_students
       FROM sections sec
       JOIN semesters sem ON sem.id = sec.semester_id
       JOIN courses c ON c.id = sem.course_id
       JOIN departments d ON d.id = sec.department_id
       ORDER BY sec.name ASC`
    )
    .all();

  const sessions = db.prepare('SELECT * FROM academic_sessions ORDER BY start_date DESC').all();
  const semesters = db
    .prepare(
      `SELECT sem.*, c.code AS course_code, s.name AS session_name
       FROM semesters sem
       JOIN courses c ON c.id = sem.course_id
       JOIN academic_sessions s ON s.id = sem.academic_session_id
       ORDER BY c.code ASC, sem.semester_number ASC`
    )
    .all();

  res.json({
    departments,
    courses,
    subjects,
    sections,
    semesters,
    sessions,
    config: getInstitutionConfig(),
  });
});

apiRouter.post('/academics/departments', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { code, name, headName } = req.body || {};
  if (!code || !name) {
    res.status(400).json({ error: 'Department code and name are required.' });
    return;
  }
  const id = `dept-${crypto.randomUUID()}`;
  try {
    db.prepare('INSERT INTO departments (id, code, name, head_name, created_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      String(code).trim().toUpperCase(),
      String(name).trim(),
      headName || null,
      new Date().toISOString()
    );
    writeAuditLog({
      actorUserId: req.user!.id,
      action: 'CREATE_DEPARTMENT',
      entityType: 'department',
      entityId: id,
      newValue: { code, name },
    });
    res.status(201).json({ id });
  } catch (err) {
    res.status(409).json({ error: (err as Error).message });
  }
});

apiRouter.post('/academics/courses', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { departmentId, code, name, durationSemesters } = req.body || {};
  if (!departmentId || !code || !name) {
    res.status(400).json({ error: 'departmentId, code, and name are required.' });
    return;
  }
  const id = `crs-${crypto.randomUUID()}`;
  try {
    db.prepare(
      'INSERT INTO courses (id, department_id, code, name, duration_semesters, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, departmentId, String(code).trim().toUpperCase(), String(name).trim(), Number(durationSemesters || 8), new Date().toISOString());
    writeAuditLog({
      actorUserId: req.user!.id,
      action: 'CREATE_COURSE',
      entityType: 'course',
      entityId: id,
      newValue: { departmentId, code, name },
    });
    res.status(201).json({ id });
  } catch (err) {
    res.status(409).json({ error: (err as Error).message });
  }
});

apiRouter.post('/academics/subjects', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { courseId, departmentId, semesterNumber, code, name, credits, plannedClasses } = req.body || {};
  if (!courseId || !departmentId || !semesterNumber || !code || !name) {
    res.status(400).json({ error: 'All subject fields are required.' });
    return;
  }
  const id = `sub-${crypto.randomUUID()}`;
  const defaultStruct = JSON.stringify({ assignment: 10, quiz: 10, internal: 15, mid_semester: 25, practical: 15, end_semester: 25 });
  try {
    db.prepare(
      'INSERT INTO subjects (id, course_id, department_id, semester_number, code, name, credits, planned_classes, assessment_structure) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      courseId,
      departmentId,
      Number(semesterNumber),
      String(code).trim().toUpperCase(),
      String(name).trim(),
      Number(credits || 4),
      Number(plannedClasses || 40),
      defaultStruct
    );
    writeAuditLog({
      actorUserId: req.user!.id,
      action: 'CREATE_SUBJECT',
      entityType: 'subject',
      entityId: id,
      newValue: { code, name, courseId, semesterNumber },
    });
    res.status(201).json({ id });
  } catch (err) {
    res.status(409).json({ error: (err as Error).message });
  }
});

apiRouter.post('/academics/sections', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { semesterId, departmentId, name, capacity } = req.body || {};
  if (!semesterId || !departmentId || !name) {
    res.status(400).json({ error: 'semesterId, departmentId, and name are required.' });
    return;
  }
  const id = `sec-${crypto.randomUUID()}`;
  try {
    db.prepare('INSERT INTO sections (id, semester_id, department_id, name, capacity) VALUES (?, ?, ?, ?, ?)').run(
      id,
      semesterId,
      departmentId,
      String(name).trim().toUpperCase(),
      Number(capacity || 60)
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(409).json({ error: (err as Error).message });
  }
});

apiRouter.post('/academics/sessions', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { name, startDate, endDate, isCurrent } = req.body || {};
  if (!name || !startDate || !endDate) {
    res.status(400).json({ error: 'Session name, startDate, and endDate are required.' });
    return;
  }
  const id = `sess-${crypto.randomUUID()}`;
  try {
    db.exec('BEGIN;');
    if (isCurrent) {
      db.prepare('UPDATE academic_sessions SET is_current = 0').run();
    }
    db.prepare(
      'INSERT INTO academic_sessions (id, name, start_date, end_date, is_current, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, String(name).trim(), startDate, endDate, isCurrent ? 1 : 0, new Date().toISOString());
    db.exec('COMMIT;');
    res.status(201).json({ id });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(409).json({ error: (err as Error).message });
  }
});

apiRouter.put('/settings', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const current = getInstitutionConfig();
  const next = { ...current, ...(req.body || {}) };
  if (typeof next.attendanceThreshold !== 'number' || next.attendanceThreshold < 1 || next.attendanceThreshold > 100) {
    res.status(400).json({ error: 'Attendance threshold must be between 1 and 100.' });
    return;
  }
  db.prepare(
    "INSERT INTO institution_settings (key, value, updated_at) VALUES ('config', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  ).run(JSON.stringify(next), new Date().toISOString());

  writeAuditLog({
    actorUserId: req.user!.id,
    action: 'UPDATE_INSTITUTION_SETTINGS',
    entityType: 'institution_settings',
    entityId: 'config',
    oldValue: current,
    newValue: next,
  });

  res.json({ config: next });
});

// ---------------------------------------------------------------------------
// 12. NOTIFICATIONS & AUDIT LOGS
// ---------------------------------------------------------------------------
apiRouter.get('/notifications', authenticate, (req: Request, res: Response) => {
  const items = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(req.user!.id);
  const unreadRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(req.user!.id) as { cnt: number };
  res.json({ items, unreadCount: unreadRow.cnt });
});

apiRouter.patch('/notifications/:id/read', authenticate, (req: Request, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

apiRouter.post('/notifications/read-all', authenticate, (req: Request, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

apiRouter.get('/audit-logs', authenticate, requireRole('admin'), (_req: Request, res: Response) => {
  const items = db
    .prepare(
      `SELECT al.*, u.full_name AS actor_name, u.role AS actor_role
       FROM audit_logs al
       JOIN users u ON u.id = al.actor_user_id
       ORDER BY al.created_at DESC
       LIMIT 100`
    )
    .all();
  res.json({ items });
});

// ---------------------------------------------------------------------------
// 13. REPORT GENERATION DATA ENDPOINT
// ---------------------------------------------------------------------------
apiRouter.get('/reports/generate', authenticate, (req: Request, res: Response) => {
  const reportType = String(req.query.reportType || 'class_attendance');
  const studentId = (req.query.studentId as string) || undefined;
  const departmentId = (req.query.departmentId as string) || undefined;
  const sectionId = (req.query.sectionId as string) || undefined;
  const subjectId = (req.query.subjectId as string) || undefined;
  const semesterNumber = req.query.semesterNumber ? Number(req.query.semesterNumber) : undefined;

  const config = getInstitutionConfig();
  const session = getCurrentAcademicSession();

  // RBAC: students can only generate their own report
  if (req.user?.role === 'student') {
    const targetId = req.user.studentId;
    if (!targetId || (studentId && studentId !== targetId)) {
      res.status(403).json({ error: 'Students may only generate their own academic reports.' });
      return;
    }
    const detail = getStudentDetail(targetId);
    if (!detail) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    res.json({
      metadata: {
        institutionName: config.institutionName,
        reportTitle: `Individual Student Attendance & Performance Report - ${detail.student.fullName}`,
        academicSession: session.name,
        course: detail.student.courseName,
        semester: detail.student.semesterLabel,
        generatedAt: new Date().toISOString(),
        generatedBy: req.user.fullName,
      },
      summary: {
        'Roll Number': detail.student.rollNumber,
        'Section': detail.student.sectionName,
        'Overall Attendance': `${detail.student.attendancePercentage ?? 0}%`,
        'Academic Average': `${detail.student.academicAverage ?? 0}%`,
        'Grade / GPA': `${detail.student.grade} (${detail.student.gpa ?? 'N/A'})`,
      },
      columns: ['Subject Code', 'Subject Name', 'Classes Conducted', 'Attended', 'Attendance %', 'Academic %', 'Grade'],
      rows: detail.subjectAttendance.map((sa) => {
        const perf = detail.subjectPerformance.find((p) => p.subjectId === sa.subjectId);
        return [
          sa.subjectCode,
          sa.subjectName,
          sa.totalClasses,
          sa.attendedClasses,
          `${sa.attendancePercentage ?? 0}%`,
          perf?.percentage !== null && perf?.percentage !== undefined ? `${perf.percentage}%` : 'N/A',
          perf?.grade || 'N/A',
        ];
      }),
    });
    return;
  }

  const teacherRestriction =
    req.user?.role === 'teacher' && !req.user.canAccessAllClasses ? req.user.teacherId : undefined;

  if (reportType === 'student_attendance' && studentId) {
    if (teacherRestriction && !teacherHasStudentAccess(teacherRestriction, studentId)) {
      res.status(403).json({ error: 'Forbidden: student outside assigned classes.' });
      return;
    }
    const detail = getStudentDetail(studentId);
    if (!detail) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    res.json({
      metadata: {
        institutionName: config.institutionName,
        reportTitle: `Student Attendance & Academic Report - ${detail.student.fullName} (${detail.student.rollNumber})`,
        academicSession: session.name,
        course: detail.student.courseName,
        semester: detail.student.semesterLabel,
        generatedAt: new Date().toISOString(),
        generatedBy: req.user!.fullName,
      },
      summary: {
        'Roll Number': detail.student.rollNumber,
        'Department': detail.student.departmentName,
        'Overall Attendance': `${detail.student.attendancePercentage ?? 0}%`,
        'Eligibility': detail.student.overallPrediction.status,
        'Academic Average': `${detail.student.academicAverage ?? 0}% (${detail.student.grade})`,
      },
      columns: ['Subject Code', 'Subject Name', 'Conducted', 'Attended', 'Absent', 'Attendance %', 'Score %', 'Grade'],
      rows: detail.subjectAttendance.map((sa) => {
        const perf = detail.subjectPerformance.find((p) => p.subjectId === sa.subjectId);
        return [
          sa.subjectCode,
          sa.subjectName,
          sa.totalClasses,
          sa.attendedClasses,
          sa.absentClasses,
          `${sa.attendancePercentage ?? 0}%`,
          perf?.percentage ?? 'N/A',
          perf?.grade || 'N/A',
        ];
      }),
    });
    return;
  }

  if (reportType === 'faculty_report') {
    const faculty = db
      .prepare(
        `SELECT t.faculty_code, u.full_name, d.code AS dept, t.designation,
                (SELECT COUNT(*) FROM faculty_assignments fa WHERE fa.teacher_id = t.id) AS assigned_classes,
                (SELECT COUNT(*) FROM class_sessions cs WHERE cs.teacher_id = t.id) AS sessions_conducted
         FROM teachers t
         JOIN users u ON u.id = t.user_id
         JOIN departments d ON d.id = t.department_id
         ORDER BY t.faculty_code ASC`
      )
      .all() as Array<{
      faculty_code: string;
      full_name: string;
      dept: string;
      designation: string;
      assigned_classes: number;
      sessions_conducted: number;
    }>;

    res.json({
      metadata: {
        institutionName: config.institutionName,
        reportTitle: 'Institutional Faculty Activity Report',
        academicSession: session.name,
        course: 'All Courses',
        semester: 'All Semesters',
        generatedAt: new Date().toISOString(),
        generatedBy: req.user!.fullName,
      },
      summary: {
        'Total Faculty': faculty.length,
        'Total Sessions Conducted': faculty.reduce((a, b) => a + b.sessions_conducted, 0),
      },
      columns: ['Faculty ID', 'Name', 'Department', 'Designation', 'Assigned Classes', 'Sessions Conducted'],
      rows: faculty.map((f) => [
        f.faculty_code,
        f.full_name,
        f.dept,
        f.designation,
        f.assigned_classes,
        f.sessions_conducted,
      ]),
    });
    return;
  }

  const students = getStudentMetricsList({
    departmentId,
    sectionId,
    subjectId,
    semesterNumber,
    teacherIdRestricted: teacherRestriction,
  });

  const avgAtt =
    students.length > 0
      ? Math.round((students.reduce((a, b) => a + (b.attendancePercentage ?? 0), 0) / students.length) * 10) / 10
      : 0;
  const avgScore =
    students.length > 0
      ? Math.round((students.reduce((a, b) => a + (b.academicAverage ?? 0), 0) / students.length) * 10) / 10
      : 0;
  const belowCount = students.filter((s) => (s.attendancePercentage ?? 0) < config.attendanceThreshold).length;

  const titles: Record<string, string> = {
    class_attendance: 'Class Attendance Summary Report',
    subject_attendance: 'Subject-Wise Attendance Report',
    academic_performance: 'Academic Performance & Grade Report',
    department_report: 'Departmental Analytics Report',
    semester_report: 'Semester Cohort Progress Report',
  };

  res.json({
    metadata: {
      institutionName: config.institutionName,
      reportTitle: titles[reportType] || 'Institutional Academic Report',
      academicSession: session.name,
      course: departmentId ? `Department Filter Applied` : 'All Programs',
      semester: semesterNumber ? `Semester ${semesterNumber}` : 'All Semesters',
      generatedAt: new Date().toISOString(),
      generatedBy: req.user!.fullName,
    },
    summary: {
      'Students Included': students.length,
      'Average Attendance': `${avgAtt}%`,
      'Below Threshold (<75%)': belowCount,
      'Average Academic Score': `${avgScore}%`,
    },
    columns: [
      'Roll Number',
      'Student Name',
      'Department',
      'Section',
      'Conducted',
      'Attended',
      'Attendance %',
      'Status',
      'Academic %',
      'Grade',
    ],
    rows: students.map((s) => [
      s.rollNumber,
      s.fullName,
      s.departmentCode,
      s.sectionName,
      s.totalClasses,
      s.attendedClasses,
      s.attendancePercentage !== null ? `${s.attendancePercentage}%` : 'N/A',
      s.attendanceStatus,
      s.academicAverage !== null ? `${s.academicAverage}%` : 'N/A',
      s.grade,
    ]),
  });
});
