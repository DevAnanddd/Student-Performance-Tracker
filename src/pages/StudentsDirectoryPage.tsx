import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, getInitials, type StudentMetricSummary } from '../lib/api';
import { StatusBadge, toneForAttendanceStatus, toneForGrade } from '../components/StatusBadge';
import { ModalDialog } from '../components/ModalDialog';
import { DownloadIcon } from '../components/Icons';

type QuickFilter = '' | 'top_performers' | 'low_attendance' | 'needs_attention';

const QUICK_FILTER_STORAGE = 'acadpulse_students_quick_filter_v1';

export const StudentsDirectoryPage: React.FC = () => {
  const { user, meta } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [departmentId, setDepartmentId] = useState(searchParams.get('departmentId') || '');
  const [courseId, setCourseId] = useState(searchParams.get('courseId') || '');
  const [semesterNumber, setSemesterNumber] = useState(searchParams.get('semesterNumber') || '');
  const [sectionId, setSectionId] = useState(searchParams.get('sectionId') || '');
  const [attendanceStatus, setAttendanceStatus] = useState(searchParams.get('attendanceStatus') || '');
  const [academicTier, setAcademicTier] = useState(searchParams.get('academicTier') || '');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>(() => {
    const param = searchParams.get('quickFilter') as QuickFilter | null;
    if (param !== null) return param;
    try {
      return (localStorage.getItem(QUICK_FILTER_STORAGE) as QuickFilter) || '';
    } catch {
      return '';
    }
  });
  const [sortBy, setSortBy] = useState(searchParams.get('sortBy') || 'rollNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>((searchParams.get('sortDir') as 'asc' | 'desc') || 'asc');
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));

  const [data, setData] = useState<{
    items: StudentMetricSummary[];
    total: number;
    page: number;
    totalPages: number;
  }>({ items: [], total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState('');

  // Add Student Modal state (Admin)
  const [addOpen, setAddOpen] = useState(false);
  const [newStudent, setNewStudent] = useState({
    fullName: '',
    email: '',
    rollNumber: '',
    enrollmentNumber: '',
    sectionId: '',
  });
  const [createMsg, setCreateMsg] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(QUICK_FILTER_STORAGE, quickFilter);
    } catch {
      // ignore
    }
  }, [quickFilter]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    if (departmentId) next.set('departmentId', departmentId);
    if (courseId) next.set('courseId', courseId);
    if (semesterNumber) next.set('semesterNumber', semesterNumber);
    if (sectionId) next.set('sectionId', sectionId);
    if (attendanceStatus) next.set('attendanceStatus', attendanceStatus);
    if (academicTier) next.set('academicTier', academicTier);
    if (quickFilter) next.set('quickFilter', quickFilter);
    if (sortBy !== 'rollNumber') next.set('sortBy', sortBy);
    if (sortDir !== 'asc') next.set('sortDir', sortDir);
    if (page > 1) next.set('page', String(page));
    setSearchParams(next, { replace: true });
  }, [
    search,
    departmentId,
    courseId,
    semesterNumber,
    sectionId,
    attendanceStatus,
    academicTier,
    quickFilter,
    sortBy,
    sortDir,
    page,
    setSearchParams,
  ]);

  const buildQueryString = (overridePage?: number, overridePageSize?: number) => {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    if (departmentId) qs.set('departmentId', departmentId);
    if (courseId) qs.set('courseId', courseId);
    if (semesterNumber) qs.set('semesterNumber', semesterNumber);
    if (sectionId) qs.set('sectionId', sectionId);
    if (attendanceStatus) qs.set('attendanceStatus', attendanceStatus);
    if (academicTier) qs.set('academicTier', academicTier);
    if (quickFilter) qs.set('quickFilter', quickFilter);
    qs.set('sortBy', sortBy);
    qs.set('sortDir', sortDir);
    qs.set('page', String(overridePage ?? page));
    qs.set('pageSize', String(overridePageSize ?? 15));
    return qs.toString();
  };

  const loadStudents = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        items: StudentMetricSummary[];
        total: number;
        page: number;
        totalPages: number;
      }>(`/api/students?${buildQueryString()}`);
      setData(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, departmentId, courseId, semesterNumber, sectionId, attendanceStatus, academicTier, quickFilter, sortBy, sortDir, page]);

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const res = await apiFetch<{ items: StudentMetricSummary[] }>(
        `/api/students?${buildQueryString(1, 500)}`
      );
      const escape = (val: string | number | null) => {
        const s = String(val ?? '');
        return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const headers = [
        'Roll Number',
        'Enrollment Number',
        'Full Name',
        'Email',
        'Department',
        'Course',
        'Semester',
        'Section',
        'Classes Attended',
        'Total Classes',
        'Attendance %',
        'Attendance Status',
        'Academic Score %',
        'Grade',
      ];
      const rows = res.items.map((st) =>
        [
          st.rollNumber,
          st.enrollmentNumber,
          st.fullName,
          st.email,
          st.departmentCode,
          st.courseName,
          st.semesterLabel,
          st.sectionName,
          st.attendedClasses,
          st.totalClasses,
          st.attendancePercentage ?? 'N/A',
          st.attendanceStatus,
          st.academicAverage ?? 'N/A',
          st.grade,
        ]
          .map(escape)
          .join(',')
      );
      const csv = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `acadpulse-students-${quickFilter || 'all'}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingCsv(false);
    }
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateMsg('');
    try {
      await apiFetch('/api/students', {
        method: 'POST',
        body: JSON.stringify(newStudent),
      });
      setAddOpen(false);
      setNewStudent({ fullName: '', email: '', rollNumber: '', enrollmentNumber: '', sectionId: '' });
      loadStudents();
    } catch (err) {
      setCreateMsg((err as Error).message);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setDepartmentId('');
    setCourseId('');
    setSemesterNumber('');
    setSectionId('');
    setAttendanceStatus('');
    setAcademicTier('');
    setQuickFilter('');
    setSortBy('rollNumber');
    setSortDir('asc');
    setPage(1);
  };

  const coursesFiltered = meta?.courses.filter((c) => !departmentId || c.department_id === departmentId) || [];
  const sectionsFiltered =
    meta?.sections.filter(
      (s) =>
        (!departmentId || s.department_id === departmentId) &&
        (!courseId || s.course_id === courseId) &&
        (!semesterNumber || s.semester_number === Number(semesterNumber))
    ) || [];

  const quickPills: Array<{ id: QuickFilter; label: string }> = [
    { id: '', label: 'All' },
    { id: 'top_performers', label: 'Top Performers >85%' },
    { id: 'low_attendance', label: 'Attendance <75%' },
    { id: 'needs_attention', label: 'Needs Attention' },
  ];

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            Student Records Ledger
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">
            Student Directory <span className="font-mono-num text-[#9CA3AF]">({data.total})</span>
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            {user?.role === 'teacher' && !user.canAccessAllClasses
              ? 'Showing students enrolled in your assigned classes and sections.'
              : 'Institution-wide student directory with live attendance and academic metrics.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0F1115] hover:bg-[#1D212A] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <DownloadIcon className="w-3.5 h-3.5 text-[#10B981]" />
            {exportingCsv ? 'Exporting...' : 'Export to CSV'}
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="px-3 py-2 text-xs border border-[#262B36] bg-[#0F1115] hover:bg-[#1D212A] text-[#9CA3AF] rounded-[8px]"
          >
            Reset
          </button>
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="px-4 py-2 text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0F1115] rounded-[8px]"
            >
              Add Student
            </button>
          )}
        </div>
      </section>

      {/* Quick-Filter Pills Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick student filters">
          {quickPills.map((pill) => {
            const active = quickFilter === pill.id;
            return (
              <button
                key={pill.id || 'all'}
                type="button"
                onClick={() => {
                  setQuickFilter(pill.id);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full border transition-colors ${
                  active
                    ? 'bg-[#10B981] text-[#0F1115] border-[#10B981] font-semibold'
                    : 'bg-[#171A21] text-[#9CA3AF] border-[#262B36] hover:text-[#F3F4F6] hover:bg-[#1D212A]'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
        <div className="text-xs font-mono-num text-[#9CA3AF]">
          Showing {data.items.length} of {data.total} matching students
        </div>
      </section>

      {/* Multi-Filter Control Strip */}
      <section className="acad-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="xl:col-span-2">
          <label htmlFor="stu-search" className="block text-[11px] text-[#9CA3AF] mb-1">
            Search Name / Roll No
          </label>
          <input
            id="stu-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. Aarav or ET26-CSE3A-001"
            className="w-full px-3 py-1.5 text-xs bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          />
        </div>

        <div>
          <label htmlFor="stu-dept" className="block text-[11px] text-[#9CA3AF] mb-1">
            Department
          </label>
          <select
            id="stu-dept"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setCourseId('');
              setSectionId('');
              setPage(1);
            }}
            className="w-full px-2.5 py-1.5 text-xs bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All</option>
            {meta?.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="stu-course" className="block text-[11px] text-[#9CA3AF] mb-1">
            Course
          </label>
          <select
            id="stu-course"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setSectionId('');
              setPage(1);
            }}
            className="w-full px-2.5 py-1.5 text-xs bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All</option>
            {coursesFiltered.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="stu-sec" className="block text-[11px] text-[#9CA3AF] mb-1">
            Section
          </label>
          <select
            id="stu-sec"
            value={sectionId}
            onChange={(e) => {
              setSectionId(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-1.5 text-xs bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All</option>
            {sectionsFiltered.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="stu-att" className="block text-[11px] text-[#9CA3AF] mb-1">
            Attendance Status
          </label>
          <select
            id="stu-att"
            value={attendanceStatus}
            onChange={(e) => {
              setAttendanceStatus(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-1.5 text-xs bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All</option>
            <option value="Above Requirement">Above Requirement</option>
            <option value="Near Requirement">Near Requirement</option>
            <option value="Below Requirement">Below Requirement</option>
          </select>
        </div>

        <div>
          <label htmlFor="stu-sort" className="block text-[11px] text-[#9CA3AF] mb-1">
            Sort By
          </label>
          <div className="flex gap-1">
            <select
              id="stu-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-2 py-1.5 text-xs bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
            >
              <option value="rollNumber">Roll No</option>
              <option value="name">Name</option>
              <option value="attendance">Attendance %</option>
              <option value="score">Academic %</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              className="px-2 py-1.5 text-xs bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] font-mono-num"
            >
              {sortDir === 'asc' ? 'ASC' : 'DESC'}
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="p-4 bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#FB7185] rounded-[10px]">
          {error}
        </div>
      )}

      {/* Structured Directory Table */}
      <section className="acad-card overflow-hidden">
        <div className="table-wrapper">
          <table className="text-xs">
            <thead>
              <tr className="text-left text-[#9CA3AF] border-b border-[#262B36]">
                <th className="py-3 px-4 font-semibold">Student</th>
                <th className="py-3 px-3 font-semibold">Roll &amp; Enrollment</th>
                <th className="py-3 px-3 font-semibold">Program / Section</th>
                <th className="py-3 px-3 font-semibold text-right">Attendance</th>
                <th className="py-3 px-3 font-semibold text-right">Academic Avg</th>
                <th className="py-3 px-3 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262B36]">
              {!loading &&
                data.items.map((st) => (
                  <tr key={st.studentId} className="hover:bg-[#1D212A]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#34D399] flex items-center justify-center text-[11px] font-mono-num font-bold shrink-0">
                          {getInitials(st.fullName)}
                        </div>
                        <div>
                          <Link
                            to={`/students/${st.studentId}`}
                            className="font-semibold text-[#F3F4F6] hover:text-[#10B981] hover:underline"
                          >
                            {st.fullName}
                          </Link>
                          <div className="text-[11px] text-[#9CA3AF]">{st.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono-num">
                      <div className="text-[#F3F4F6]">{st.rollNumber}</div>
                      <div className="text-[11px] text-[#9CA3AF]">{st.enrollmentNumber}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-[#F3F4F6]">
                        {st.departmentCode} · <span className="font-mono-num">{st.sectionName}</span>
                      </div>
                      <div className="text-[11px] text-[#9CA3AF]">
                        {st.courseName} ({st.semesterLabel})
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <div className="font-semibold text-[#F3F4F6]">
                        {st.attendancePercentage !== null ? `${st.attendancePercentage}%` : 'N/A'}
                      </div>
                      <div className="text-[11px] text-[#9CA3AF]">
                        {st.attendedClasses}/{st.totalClasses}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <span className="font-semibold text-[#F3F4F6] mr-1.5">
                        {st.academicAverage !== null ? `${st.academicAverage}%` : 'N/A'}
                      </span>
                      <StatusBadge label={st.grade} tone={toneForGrade(st.grade)} />
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge
                        label={st.attendanceStatus}
                        tone={toneForAttendanceStatus(st.attendanceStatus)}
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/students/${st.studentId}`}
                        className="text-[#10B981] hover:underline font-medium"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}

              {loading && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#9CA3AF]">
                    Loading student records...
                  </td>
                </tr>
              )}
              {!loading && data.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#9CA3AF]">
                    No students match the selected criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="px-4 py-3 border-t border-[#262B36] bg-[#13161C] flex items-center justify-between text-xs">
          <div className="text-[#9CA3AF] font-mono-num">
            Page {data.page} of {data.totalPages} ({data.total} students)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={data.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 border border-[#262B36] bg-[#171A21] text-[#F3F4F6] disabled:opacity-40 rounded-[6px]"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={data.page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 border border-[#262B36] bg-[#171A21] text-[#F3F4F6] disabled:opacity-40 rounded-[6px]"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Admin Add Student Native Dialog */}
      <ModalDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Enroll New Student"
        subtitle="Creates a student user account and enrolls them into current semester subjects."
      >
        <form onSubmit={handleCreateStudent} className="space-y-3 text-xs">
          {createMsg && (
            <div className="p-2.5 bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-[#FB7185] rounded-[6px]">
              {createMsg}
            </div>
          )}
          <div>
            <label htmlFor="ns-name" className="block font-medium text-[#9CA3AF] mb-1">
              Full Name
            </label>
            <input
              id="ns-name"
              required
              value={newStudent.fullName}
              onChange={(e) => setNewStudent((s) => ({ ...s, fullName: e.target.value }))}
              className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ns-email" className="block font-medium text-[#9CA3AF] mb-1">
                Email Address
              </label>
              <input
                id="ns-email"
                type="email"
                required
                value={newStudent.email}
                onChange={(e) => setNewStudent((s) => ({ ...s, email: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              />
            </div>
            <div>
              <label htmlFor="ns-roll" className="block font-medium text-[#9CA3AF] mb-1">
                Roll Number
              </label>
              <input
                id="ns-roll"
                required
                placeholder="ET26-CSE3A-099"
                value={newStudent.rollNumber}
                onChange={(e) => setNewStudent((s) => ({ ...s, rollNumber: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
              />
            </div>
          </div>
          <div>
            <label htmlFor="ns-sec" className="block font-medium text-[#9CA3AF] mb-1">
              Assigned Section
            </label>
            <select
              id="ns-sec"
              required
              value={newStudent.sectionId}
              onChange={(e) => setNewStudent((s) => ({ ...s, sectionId: e.target.value }))}
              className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
            >
              <option value="">Select section...</option>
              {meta?.sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.name} (Semester {sec.semester_number})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#262B36]">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-3.5 py-2 border border-[#262B36] text-[#9CA3AF] rounded-[6px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#10B981] text-[#0F1115] font-semibold rounded-[6px]"
            >
              Save &amp; Enroll
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
