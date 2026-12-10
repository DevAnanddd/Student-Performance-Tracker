import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../lib/api';
import { StatusBadge, toneForAttendanceStatus, toneForGrade } from '../components/StatusBadge';
import { exportReportCSV, exportReportPDF, type ReportPayload } from '../lib/exportReport';
import { DownloadIcon } from '../components/Icons';
import { TargetScoreCalculator } from '../components/TargetScoreCalculator';

export interface StudentPortalData {
  student: {
    studentId: string;
    fullName: string;
    email: string;
    rollNumber: string;
    enrollmentNumber: string;
    departmentName: string;
    courseName: string;
    semesterLabel: string;
    sectionName: string;
    academicSessionName: string;
    totalClasses: number;
    attendedClasses: number;
    absentClasses: number;
    attendancePercentage: number | null;
    attendanceStatus: string;
    academicAverage: number | null;
    grade: string;
    gpa: number | null;
    overallPrediction: {
      attended: number;
      conducted: number;
      currentPercentage: number | null;
      threshold: number;
      status: string;
      classesNeededToReachThreshold: number;
      maxAdditionalAbsencesAllowed: number;
      assumptionNote: string;
    };
  };
  subjectAttendance: Array<{
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    credits: number;
    totalClasses: number;
    attendedClasses: number;
    absentClasses: number;
    attendancePercentage: number | null;
    status: string;
    prediction: {
      classesNeededToReachThreshold: number;
      maxAdditionalAbsencesAllowed: number;
      assumptionNote: string;
    };
  }>;
  subjectPerformance: Array<{
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    credits: number;
    assignment: { obtained: number; max: number; pct: number } | null;
    quiz: { obtained: number; max: number; pct: number } | null;
    internal: { obtained: number; max: number; pct: number } | null;
    midSemester: { obtained: number; max: number; pct: number } | null;
    practical: { obtained: number; max: number; pct: number } | null;
    project: { obtained: number; max: number; pct: number } | null;
    endSemester: { obtained: number; max: number; pct: number } | null;
    totalObtained: number;
    totalMax: number;
    percentage: number | null;
    grade: string;
  }>;
  rawMarks: Array<{
    id: string;
    subject_code: string;
    subject_name: string;
    title: string;
    assessment_type: string;
    marks_obtained: number;
    max_marks: number;
    due_date: string;
  }>;
  examTrend: Array<{ assessment: string; date: string; percentage: number }>;
  insights: Array<{ severity: 'info' | 'warning' | 'critical'; text: string }>;
  recentAttendance: Array<{
    id: string;
    status: string;
    session_date: string;
    slot_label: string;
    topic: string | null;
    subject_code: string;
    subject_name: string;
  }>;
  upcomingEvents: Array<{
    id: string;
    event_type: string;
    title: string;
    event_date: string;
    time_range: string;
    location: string;
    description: string;
  }>;
  notifications: Array<{
    id: string;
    severity: string;
    title: string;
    message: string;
    is_read: number;
    created_at: string;
  }>;
}

const DARK_TOOLTIP = {
  backgroundColor: '#171A21',
  border: '1px solid #262B36',
  borderRadius: '8px',
  color: '#F3F4F6',
  fontSize: '12px',
};

function useStudentPortalData() {
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<StudentPortalData>('/api/dashboard/student')
      .then(setData)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  return { data, loading, error };
}

export const StudentHomePage: React.FC = () => {
  const { data, loading, error } = useStudentPortalData();

  if (loading) return <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading your AcadPulse dashboard...</div>;
  if (error || !data) {
    return (
      <div className="p-4 bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-sm text-[#FB7185] rounded-[10px]">
        {error || 'Unable to load records.'}
      </div>
    );
  }

  const { student } = data;
  const handleDownloadReport = async (fmt: 'pdf' | 'csv') => {
    const report = await apiFetch<ReportPayload>('/api/reports/generate?reportType=student_attendance');
    if (fmt === 'pdf') exportReportPDF(report);
    else exportReportCSV(report);
  };

  const radarData = data.subjectPerformance.map((sp) => {
    const att = data.subjectAttendance.find((sa) => sa.subjectId === sp.subjectId);
    return {
      subject: sp.subjectCode,
      score: sp.percentage ?? 0,
      attendance: att?.attendancePercentage ?? 0,
    };
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="acad-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            {student.courseName} · {student.semesterLabel} · Section {student.sectionName}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F3F4F6] mt-1">
            Welcome, {student.fullName}
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1 font-mono-num">
            Roll: {student.rollNumber} · Enrollment: {student.enrollmentNumber} · {student.academicSessionName}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleDownloadReport('pdf')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-[#0F1115] text-xs font-semibold rounded-[8px]"
          >
            <DownloadIcon className="w-3.5 h-3.5" />
            Download PDF Report
          </button>
          <button
            type="button"
            onClick={() => handleDownloadReport('csv')}
            className="px-3.5 py-2 bg-[#0F1115] hover:bg-[#1D212A] border border-[#262B36] text-[#F3F4F6] text-xs font-medium rounded-[8px]"
          >
            Export CSV
          </button>
        </div>
      </section>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-4">
        {/* Compact KPI Cards */}
        <div className="md:col-span-3 xl:col-span-3 acad-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9CA3AF]">Overall Attendance</span>
            <StatusBadge label={student.attendanceStatus} tone={toneForAttendanceStatus(student.attendanceStatus)} />
          </div>
          <div className="font-mono-num text-3xl font-bold text-[#F3F4F6] mt-2">
            {student.attendancePercentage ?? 0}%
          </div>
          <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono-num">
            {student.attendedClasses}/{student.totalClasses} classes attended
          </div>
        </div>

        <div className="md:col-span-3 xl:col-span-3 acad-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9CA3AF]">Academic Average</span>
            <StatusBadge label={`Grade ${student.grade}`} tone={toneForGrade(student.grade)} />
          </div>
          <div className="font-mono-num text-3xl font-bold text-[#10B981] mt-2">
            {student.academicAverage ?? 0}%
          </div>
          <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono-num">GPA: {student.gpa ?? 'N/A'}</div>
        </div>

        <div className="md:col-span-3 xl:col-span-3 acad-card p-4">
          <div className="text-xs text-[#9CA3AF]">Attendance Margin</div>
          <div className="font-mono-num text-2xl font-bold text-[#F3F4F6] mt-2">
            {student.overallPrediction.classesNeededToReachThreshold > 0
              ? `+${student.overallPrediction.classesNeededToReachThreshold} needed`
              : `${student.overallPrediction.maxAdditionalAbsencesAllowed} safe skips`}
          </div>
          <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono-num">
            Relative to {student.overallPrediction.threshold}% cutoff
          </div>
        </div>

        <div className="md:col-span-3 xl:col-span-3 acad-card p-4">
          <div className="text-xs text-[#9CA3AF]">Upcoming Exams</div>
          <div className="font-mono-num text-3xl font-bold text-[#F59E0B] mt-2">
            {data.upcomingEvents.filter((e) => e.event_type === 'examination').length}
          </div>
          <div className="text-[11px] text-[#9CA3AF] mt-1">
            <Link to="/calendar" className="text-[#10B981] hover:underline">
              Open calendar
            </Link>
          </div>
        </div>

        {/* Radar Chart + Target Score What-If Calculator */}
        <div className="md:col-span-6 xl:col-span-5 acad-card p-5">
          <div className="pb-3 border-b border-[#262B36]">
            <h2 className="font-display text-base font-bold text-[#F3F4F6]">Subject Mastery Radar</h2>
            <p className="text-xs text-[#9CA3AF]">Score % vs attendance % across enrolled subjects</p>
          </div>
          <div className="h-64 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#262B36" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: '#6B7280' }} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Radar name="Score %" dataKey="score" stroke="#10B981" fill="#10B981" fillOpacity={0.28} isAnimationActive={false} />
                <Radar name="Attendance %" dataKey="attendance" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.14} isAnimationActive={false} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="md:col-span-6 xl:col-span-7 space-y-4">
          <TargetScoreCalculator defaultCurrentAvg={student.academicAverage ?? 75} />

          <div className="acad-card p-5">
            <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-2.5 border-b border-[#262B36]">
              Subject Attendance Progress Bars
            </h2>
            <div className="mt-3 space-y-3">
              {data.subjectAttendance.map((sa) => {
                const pct = sa.attendancePercentage ?? 0;
                const barClass = pct >= 75 ? 'bg-[#10B981]' : pct >= 70 ? 'bg-[#F59E0B]' : 'bg-[#F43F5E]';
                return (
                  <div key={sa.subjectId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#F3F4F6]">
                        <span className="font-mono-num text-[#10B981] mr-2">{sa.subjectCode}</span>
                        {sa.subjectName}
                      </span>
                      <span className="font-mono-num text-[#F3F4F6]">
                        {pct}% <span className="text-[#9CA3AF]">({sa.attendedClasses}/{sa.totalClasses})</span>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#0F1115] border border-[#262B36] rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Insights & Recent Attendance */}
        <div className="md:col-span-6 xl:col-span-7 acad-card p-5">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#262B36]">
            <h2 className="font-display text-base font-bold text-[#F3F4F6]">Recent Attendance Activity</h2>
            <Link to="/my-attendance" className="text-xs text-[#10B981] hover:underline">
              Full ledger
            </Link>
          </div>
          <div className="table-wrapper mt-2">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF]">
                  <th className="py-2 px-2.5 font-semibold">Date</th>
                  <th className="py-2 px-2.5 font-semibold">Subject</th>
                  <th className="py-2 px-2.5 font-semibold">Topic</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {data.recentAttendance.slice(0, 7).map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#1D212A]">
                    <td className="py-2 px-2.5 font-mono-num text-[#9CA3AF]">{rec.session_date}</td>
                    <td className="py-2 px-2.5">
                      <span className="font-mono-num text-[#10B981] mr-1.5">{rec.subject_code}</span>
                      {rec.subject_name}
                    </td>
                    <td className="py-2 px-2.5 text-[#9CA3AF]">{rec.topic || 'Scheduled lecture'}</td>
                    <td className="py-2 px-2.5 text-right">
                      <StatusBadge
                        label={rec.status === 'present' ? 'Present' : 'Absent'}
                        tone={rec.status === 'present' ? 'emerald' : 'rose'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="md:col-span-6 xl:col-span-5 acad-card p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-2.5 border-b border-[#262B36]">
            Academic Insights &amp; Alerts
          </h2>
          <div className="space-y-2 text-xs">
            {data.insights.map((ins, i) => (
              <div
                key={i}
                className={`p-3 rounded-[8px] border ${
                  ins.severity === 'critical'
                    ? 'bg-[#F43F5E]/10 border-[#F43F5E]/30 text-[#FB7185]'
                    : ins.severity === 'warning'
                    ? 'bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#FBBF24]'
                    : 'bg-[#10B981]/10 border-[#10B981]/30 text-[#34D399]'
                }`}
              >
                {ins.text}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const StudentAttendancePage: React.FC = () => {
  const { data, loading, error } = useStudentPortalData();
  if (loading) return <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading attendance details...</div>;
  if (error || !data) return <div className="p-4 bg-[#F43F5E]/10 text-sm text-[#FB7185] rounded-[10px]">{error}</div>;

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6">
        <h1 className="font-display text-2xl font-bold text-[#F3F4F6]">My Attendance &amp; Predictor</h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Subject-wise breakdown and threshold forecast (<span className="font-mono-num">{data.student.overallPrediction.threshold}%</span> minimum required).
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-4 border-t border-[#262B36]">
          <div>
            <div className="text-[11px] uppercase text-[#9CA3AF]">Overall Rate</div>
            <div className="font-mono-num text-2xl font-bold text-[#F3F4F6] mt-1">
              {data.student.attendancePercentage ?? 0}%
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase text-[#9CA3AF]">Present Days</div>
            <div className="font-mono-num text-2xl font-bold text-[#10B981] mt-1">
              {data.student.attendedClasses}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase text-[#9CA3AF]">Absent Days</div>
            <div className="font-mono-num text-2xl font-bold text-[#F43F5E] mt-1">
              {data.student.absentClasses}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase text-[#9CA3AF]">Requirement Status</div>
            <div className="mt-1.5">
              <StatusBadge
                label={data.student.attendanceStatus}
                tone={toneForAttendanceStatus(data.student.attendanceStatus)}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="acad-card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">
          Subject-Wise Attendance &amp; Eligibility Forecast
        </h2>
        <div className="table-wrapper">
          <table className="text-xs">
            <thead>
              <tr className="text-left text-[#9CA3AF]">
                <th className="py-2.5 px-3 font-semibold">Subject</th>
                <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                <th className="py-2.5 px-3 font-semibold text-right">Attended</th>
                <th className="py-2.5 px-3 font-semibold text-right">Absent</th>
                <th className="py-2.5 px-3 font-semibold text-right">Attendance</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Estimated Forecast</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262B36]">
              {data.subjectAttendance.map((sa) => (
                <tr key={sa.subjectId} className="hover:bg-[#1D212A]">
                  <td className="py-2.5 px-3">
                    <span className="font-mono-num font-semibold text-[#10B981] mr-1.5">{sa.subjectCode}</span>
                    <span className="font-medium text-[#F3F4F6]">{sa.subjectName}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">{sa.totalClasses}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num">{sa.attendedClasses}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num">{sa.absentClasses}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                    {sa.attendancePercentage ?? 0}%
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusBadge label={sa.status} tone={toneForAttendanceStatus(sa.status)} />
                  </td>
                  <td className="py-2.5 px-3 text-[#9CA3AF]">
                    {sa.prediction.classesNeededToReachThreshold > 0
                      ? `Attend next ${sa.prediction.classesNeededToReachThreshold} classes consecutively to reach ${data.student.overallPrediction.threshold}%`
                      : `Up to ${sa.prediction.maxAdditionalAbsencesAllowed} additional absences stay above ${data.student.overallPrediction.threshold}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-[#9CA3AF]">
          Note: {data.student.overallPrediction.assumptionNote}
        </p>
      </section>

      <section className="acad-card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">Subject Attendance Comparison</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.subjectAttendance}>
              <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
              <XAxis dataKey="subjectCode" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
              <Tooltip contentStyle={DARK_TOOLTIP} />
              <Bar dataKey="attendancePercentage" name="Attendance %" fill="#10B981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};

export const StudentPerformancePage: React.FC = () => {
  const { data, loading, error } = useStudentPortalData();
  if (loading) return <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading performance records...</div>;
  if (error || !data) return <div className="p-4 bg-[#F43F5E]/10 text-sm text-[#FB7185] rounded-[10px]">{error}</div>;

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6">
        <h1 className="font-display text-2xl font-bold text-[#F3F4F6]">My Academic Performance</h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Detailed assessment breakdown and target score what-if calculator.
        </p>
      </section>

      <TargetScoreCalculator defaultCurrentAvg={data.student.academicAverage ?? 75} />

      <section className="acad-card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">Subject-Wise Marks &amp; Grades</h2>
        <div className="table-wrapper">
          <table className="text-xs">
            <thead>
              <tr className="text-left text-[#9CA3AF]">
                <th className="py-2.5 px-2.5 font-semibold">Subject</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Assignment</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Quiz</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Internal</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Mid-Sem</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Practical</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Project</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Weighted %</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262B36]">
              {data.subjectPerformance.map((sp) => (
                <tr key={sp.subjectId} className="hover:bg-[#1D212A]">
                  <td className="py-2.5 px-2.5">
                    <span className="font-mono-num font-semibold text-[#10B981] mr-1">{sp.subjectCode}</span>
                    <span>{sp.subjectName}</span>
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num">
                    {sp.assignment ? `${sp.assignment.obtained}/${sp.assignment.max}` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num">
                    {sp.quiz ? `${sp.quiz.obtained}/${sp.quiz.max}` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num">
                    {sp.internal ? `${sp.internal.obtained}/${sp.internal.max}` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num">
                    {sp.midSemester ? `${sp.midSemester.obtained}/${sp.midSemester.max}` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num">
                    {sp.practical ? `${sp.practical.obtained}/${sp.practical.max}` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num">
                    {sp.project ? `${sp.project.obtained}/${sp.project.max}` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num font-semibold text-[#F3F4F6]">
                    {sp.percentage !== null ? `${sp.percentage}%` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right">
                    <StatusBadge label={sp.grade} tone={toneForGrade(sp.grade)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="acad-card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">
          Academic Progress Across Assessments
        </h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.examTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
              <XAxis dataKey="assessment" tick={{ fontSize: 10, fill: '#9CA3AF' }} stroke="#262B36" />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
              <Tooltip contentStyle={DARK_TOOLTIP} />
              <Area type="monotone" dataKey="percentage" name="Score %" stroke="#10B981" fill="#10B981" fillOpacity={0.2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};

export const StudentCalendarPage: React.FC = () => {
  const { data, loading, error } = useStudentPortalData();
  if (loading) return <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading academic calendar...</div>;
  if (error || !data) return <div className="p-4 bg-[#F43F5E]/10 text-sm text-[#FB7185] rounded-[10px]">{error}</div>;

  const typeLabel: Record<string, { label: string; tone: 'rose' | 'amber' | 'emerald' | 'slate' }> = {
    examination: { label: 'Examination', tone: 'rose' },
    assignment_deadline: { label: 'Deadline', tone: 'amber' },
    academic_milestone: { label: 'Milestone', tone: 'slate' },
    scheduled_class: { label: 'Scheduled Class', tone: 'emerald' },
  };

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6">
        <h1 className="font-display text-2xl font-bold text-[#F3F4F6]">Academic Calendar</h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Upcoming examinations, deadlines, and clinics for Section{' '}
          <span className="font-mono-num text-[#10B981]">{data.student.sectionName}</span>.
        </p>
      </section>

      <section className="acad-card divide-y divide-[#262B36]">
        {data.upcomingEvents.map((ev) => {
          const meta = typeLabel[ev.event_type] || { label: ev.event_type, tone: 'slate' as const };
          return (
            <div key={ev.id} className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <StatusBadge label={meta.label} tone={meta.tone} />
                  <span className="font-mono-num text-xs text-[#10B981] font-medium">{ev.event_date}</span>
                  <span className="font-mono-num text-xs text-[#9CA3AF]">{ev.time_range}</span>
                </div>
                <h2 className="font-display text-base font-bold text-[#F3F4F6] mt-1.5">{ev.title}</h2>
                <p className="text-xs text-[#9CA3AF] mt-1">{ev.description}</p>
              </div>
              <div className="text-xs font-mono-num text-[#9CA3AF] sm:text-right shrink-0">{ev.location}</div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
