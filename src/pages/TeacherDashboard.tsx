import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { TargetScoreCalculator } from '../components/TargetScoreCalculator';

interface TeacherDashboardData {
  teacher: {
    id: string;
    full_name: string;
    faculty_code: string;
    department_name: string;
    designation: string;
    specialization: string;
  };
  assignedClasses: Array<{
    assignment_id: string;
    subject_id: string;
    subject_code: string;
    subject_name: string;
    section_id: string;
    section_name: string;
    course_name: string;
    semester_label: string;
    student_count: number;
    classes_conducted: number;
  }>;
  totalStudents: number;
  lowAttendanceWatchlist: Array<{
    studentId: string;
    fullName: string;
    rollNumber: string;
    sectionName: string;
    attendancePercentage: number | null;
    academicAverage: number | null;
  }>;
  recentSessions: Array<{
    id: string;
    session_date: string;
    slot_label: string;
    topic: string | null;
    subject_code: string;
    subject_name: string;
    section_name: string;
    present_count: number;
    total_count: number;
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    event_date: string;
    time_range: string;
    location: string;
  }>;
}

export const TeacherDashboard: React.FC = () => {
  const { config } = useAuth();
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<TeacherDashboardData>('/api/dashboard/teacher')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading faculty workspace...</div>;
  }

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            {data.teacher.department_name} · {data.teacher.faculty_code}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F3F4F6] mt-1">
            {data.teacher.full_name}
          </h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-1">
            {data.teacher.designation} ({data.teacher.specialization}) ·{' '}
            <span className="font-mono-num text-[#F3F4F6]">{data.assignedClasses.length}</span> assigned classes ·{' '}
            <span className="font-mono-num text-[#F3F4F6]">{data.totalStudents}</span> enrolled students
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/attendance"
            className="px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-[#0F1115] text-xs font-semibold rounded-[8px]"
          >
            Mark Class Attendance
          </Link>
          <Link
            to="/academics"
            className="px-4 py-2 bg-[#0F1115] hover:bg-[#1D212A] border border-[#262B36] text-[#F3F4F6] text-xs font-medium rounded-[8px]"
          >
            Enter / Upload Marks
          </Link>
        </div>
      </section>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 acad-card p-5">
          <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-3 border-b border-[#262B36]">
            Assigned Subjects &amp; Sections
          </h2>
          <div className="table-wrapper mt-3">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF]">
                  <th className="py-2.5 px-3 font-semibold">Subject</th>
                  <th className="py-2.5 px-3 font-semibold">Section</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Students</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Sessions</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {data.assignedClasses.map((cls) => (
                  <tr key={cls.assignment_id} className="hover:bg-[#1D212A]">
                    <td className="py-2.5 px-3">
                      <span className="font-mono-num font-semibold text-[#10B981] mr-2">{cls.subject_code}</span>
                      <span className="font-medium text-[#F3F4F6]">{cls.subject_name}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[#9CA3AF]">{cls.section_name}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{cls.student_count}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{cls.classes_conducted}</td>
                    <td className="py-2.5 px-3 text-right space-x-3 whitespace-nowrap">
                      <Link
                        to={`/attendance?subjectId=${cls.subject_id}&sectionId=${cls.section_id}`}
                        className="text-[#10B981] hover:underline font-medium"
                      >
                        Attendance
                      </Link>
                      <Link
                        to={`/academics?subjectId=${cls.subject_id}&sectionId=${cls.section_id}`}
                        className="text-[#F3F4F6] hover:underline font-medium"
                      >
                        Marks
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="lg:col-span-5">
          <TargetScoreCalculator compact />
        </div>

        <section className="lg:col-span-6 acad-card p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#262B36]">
            <h2 className="font-display text-base font-bold text-[#F3F4F6]">
              Low-Attendance Watchlist (&lt;{config?.attendanceThreshold ?? 75}%)
            </h2>
            <Link to="/students?quickFilter=low_attendance" className="text-xs text-[#10B981] hover:underline">
              All students
            </Link>
          </div>
          <div className="table-wrapper mt-3">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF]">
                  <th className="py-2 px-2.5 font-semibold">Student</th>
                  <th className="py-2 px-2.5 font-semibold">Section</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Attendance</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {data.lowAttendanceWatchlist.map((st) => (
                  <tr key={st.studentId} className="hover:bg-[#1D212A]">
                    <td className="py-2 px-2.5">
                      <Link to={`/students/${st.studentId}`} className="font-medium text-[#F3F4F6] hover:text-[#10B981]">
                        {st.fullName}
                      </Link>
                      <div className="font-mono-num text-[11px] text-[#9CA3AF]">{st.rollNumber}</div>
                    </td>
                    <td className="py-2 px-2.5 font-mono-num text-[#9CA3AF]">{st.sectionName}</td>
                    <td className="py-2 px-2.5 text-right font-mono-num">
                      <StatusBadge label={`${st.attendancePercentage ?? 0}%`} tone="rose" />
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-num text-[#F3F4F6]">
                      {st.academicAverage ?? 'N/A'}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-6 acad-card p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-3 border-b border-[#262B36]">
            Recent Attendance Submissions
          </h2>
          <div className="divide-y divide-[#262B36] text-xs">
            {data.recentSessions.slice(0, 6).map((rs) => (
              <div key={rs.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-[#F3F4F6]">
                    <span className="font-mono-num text-[#10B981] mr-1.5">{rs.subject_code}</span>
                    <span className="font-mono-num">{rs.section_name}</span> · {rs.topic || 'Scheduled Session'}
                  </div>
                  <div className="text-[#9CA3AF] font-mono-num mt-0.5">
                    {rs.session_date} ({rs.slot_label})
                  </div>
                </div>
                <StatusBadge label={`${rs.present_count}/${rs.total_count} present`} tone="emerald" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
