import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch, getInitials } from '../lib/api';
import { StatusBadge, toneForAttendanceStatus, toneForGrade } from '../components/StatusBadge';
import { exportReportCSV, exportReportExcel, exportReportPDF, type ReportPayload } from '../lib/exportReport';
import { DownloadIcon } from '../components/Icons';
import { TargetScoreCalculator } from '../components/TargetScoreCalculator';

interface StudentDetailResponse {
  student: {
    studentId: string;
    fullName: string;
    email: string;
    rollNumber: string;
    enrollmentNumber: string;
    departmentName: string;
    departmentCode: string;
    courseName: string;
    semesterLabel: string;
    sectionName: string;
    academicSessionName: string;
    status: string;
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
  examTrend: Array<{ assessment: string; date: string; percentage: number }>;
  attendanceVsPerformance: Array<{
    subjectCode: string;
    subjectName: string;
    attendance: number;
    performance: number;
  }>;
  semesterProgress: Array<{
    semester: string;
    average: number;
    attendance: number;
    isHistoricalBaseline: boolean;
  }>;
  insights: Array<{ severity: 'info' | 'warning' | 'critical'; text: string }>;
}

const DARK_TOOLTIP = {
  backgroundColor: '#171A21',
  border: '1px solid #262B36',
  borderRadius: '8px',
  color: '#F3F4F6',
  fontSize: '12px',
};

export const StudentProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiFetch<StudentDetailResponse>(`/api/students/${id}`)
      .then(setData)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleExport = async (format: 'pdf' | 'csv' | 'xlsx') => {
    if (!id) return;
    const report = await apiFetch<ReportPayload>(
      `/api/reports/generate?reportType=student_attendance&studentId=${encodeURIComponent(id)}`
    );
    if (format === 'pdf') exportReportPDF(report);
    else if (format === 'csv') exportReportCSV(report);
    else exportReportExcel(report);
  };

  if (loading) return <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading student academic profile...</div>;
  if (error || !data) {
    return (
      <div className="acad-card p-6 space-y-3">
        <div className="text-sm text-[#FB7185] font-medium">{error || 'Student record unavailable.'}</div>
        <Link to="/students" className="text-xs text-[#10B981] hover:underline">
          Back to Student Directory
        </Link>
      </div>
    );
  }

  const { student } = data;
  const radarData = data.subjectPerformance.map((sp) => {
    const sa = data.subjectAttendance.find((a) => a.subjectId === sp.subjectId);
    return {
      subject: sp.subjectCode,
      score: sp.percentage ?? 0,
      attendance: sa?.attendancePercentage ?? 0,
    };
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#9CA3AF]">
          <Link to="/students" className="text-[#10B981] hover:underline">
            Students
          </Link>{' '}
          / <span className="font-mono-num text-[#F3F4F6]">{student.rollNumber}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10B981] text-[#0F1115] font-semibold text-xs rounded-[8px]"
          >
            <DownloadIcon className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="px-3 py-1.5 bg-[#171A21] border border-[#262B36] text-[#F3F4F6] text-xs rounded-[8px]"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="px-3 py-1.5 bg-[#171A21] border border-[#262B36] text-[#F3F4F6] text-xs rounded-[8px]"
          >
            Export Excel
          </button>
        </div>
      </div>

      {/* Student Identity + KPI Strip */}
      <section className="acad-card p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0 flex-1">
            <div className="w-14 h-14 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#34D399] flex items-center justify-center text-lg font-mono-num font-bold shrink-0">
              {getInitials(student.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-[#F3F4F6]">{student.fullName}</h1>
                <StatusBadge
                  label={student.attendanceStatus}
                  tone={toneForAttendanceStatus(student.attendanceStatus)}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#9CA3AF]">
                <span>
                  Roll: <strong className="font-mono-num text-[#F3F4F6]">{student.rollNumber}</strong>
                </span>
                <span>
                  Enrollment: <strong className="font-mono-num text-[#F3F4F6]">{student.enrollmentNumber}</strong>
                </span>
                <span>
                  Program: <strong className="text-[#F3F4F6]">{student.courseName}</strong> ({student.sectionName})
                </span>
                <span className="truncate">
                  Email: <span className="font-mono-num text-[#F3F4F6]">{student.email}</span>
                </span>
              </div>
              <div className="mt-1 text-xs text-[#9CA3AF]">
                {student.departmentName} · {student.semesterLabel} · Session {student.academicSessionName}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[#262B36] lg:pl-6 shrink-0">
            <div>
              <div className="text-[10.5px] uppercase text-[#9CA3AF]">Conducted</div>
              <div className="font-mono-num text-xl font-bold mt-0.5">{student.totalClasses}</div>
            </div>
            <div>
              <div className="text-[10.5px] uppercase text-[#9CA3AF]">Attended</div>
              <div className="font-mono-num text-xl font-bold text-[#10B981] mt-0.5">{student.attendedClasses}</div>
            </div>
            <div>
              <div className="text-[10.5px] uppercase text-[#9CA3AF]">Attendance</div>
              <div className="font-mono-num text-xl font-bold mt-0.5">{student.attendancePercentage ?? 0}%</div>
            </div>
            <div>
              <div className="text-[10.5px] uppercase text-[#9CA3AF]">GPA / Score</div>
              <div className="font-mono-num text-xl font-bold mt-0.5">
                {student.gpa ?? 'N/A'} <span className="text-xs text-[#9CA3AF]">({student.academicAverage ?? 0}%)</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Insights + Target Score Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-6 acad-card p-5">
          <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-2.5 border-b border-[#262B36]">
            Academic Insights (Derived from Records)
          </h2>
          <div className="mt-3 space-y-2 text-xs">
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
        </section>

        <div className="lg:col-span-6">
          <TargetScoreCalculator
            defaultCurrentAvg={student.academicAverage ?? 75}
            subjectLabel={student.fullName}
          />
        </div>
      </div>

      {/* Subject-wise Attendance + Predictor */}
      <section className="acad-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#262B36]">
          <h2 className="font-display text-base font-bold text-[#F3F4F6]">
            Subject-Wise Attendance &amp; Eligibility Predictor
          </h2>
          <span className="text-xs font-mono-num text-[#9CA3AF]">
            Cutoff: {student.overallPrediction.threshold}%
          </span>
        </div>

        <div className="table-wrapper mt-3">
          <table className="text-xs">
            <thead>
              <tr className="text-left text-[#9CA3AF]">
                <th className="py-2.5 px-3 font-semibold">Subject</th>
                <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                <th className="py-2.5 px-3 font-semibold text-right">Attended</th>
                <th className="py-2.5 px-3 font-semibold text-right">Absent</th>
                <th className="py-2.5 px-3 font-semibold text-right">Attendance</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Attendance Forecast (Estimate)</th>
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
                      ? `Needs ${sa.prediction.classesNeededToReachThreshold} consecutive attended sessions to reach ${student.overallPrediction.threshold}%`
                      : `Can miss up to ${sa.prediction.maxAdditionalAbsencesAllowed} upcoming classes and stay >= ${student.overallPrediction.threshold}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-[#9CA3AF]">{student.overallPrediction.assumptionNote}</p>
      </section>

      {/* Academic Performance Breakdown */}
      <section className="acad-card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-3 border-b border-[#262B36]">
          Academic Performance Breakdown
        </h2>
        <div className="table-wrapper mt-3">
          <table className="text-xs">
            <thead>
              <tr className="text-left text-[#9CA3AF]">
                <th className="py-2.5 px-2.5 font-semibold">Subject</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Assign.</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Quiz</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Internal</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Mid-Sem</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Practical</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Project</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">End-Sem</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Total</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Weighted %</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262B36]">
              {data.subjectPerformance.map((sp) => (
                <tr key={sp.subjectId} className="hover:bg-[#1D212A]">
                  <td className="py-2.5 px-2.5">
                    <span className="font-mono-num font-semibold text-[#10B981] mr-1">{sp.subjectCode}</span>
                    {sp.subjectName}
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
                  <td className="py-2.5 px-2.5 text-right font-mono-num">
                    {sp.endSemester ? `${sp.endSemester.obtained}/${sp.endSemester.max}` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num">
                    {sp.totalMax > 0 ? `${sp.totalObtained}/${sp.totalMax}` : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num font-semibold">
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

      {/* Dark Performance Trend Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="acad-card p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
            Marks Across Examinations (%)
          </h3>
          <div className="h-60">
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
        </div>

        <div className="acad-card p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
            Subject Mastery &amp; Attendance Radar
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#262B36" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: '#6B7280' }} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Radar name="Score %" dataKey="score" stroke="#10B981" fill="#10B981" fillOpacity={0.28} />
                <Radar name="Attendance %" dataKey="attendance" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.14} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="acad-card p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
            Subject Attendance vs Academic Performance
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                <XAxis type="number" dataKey="attendance" name="Attendance" domain={[40, 100]} unit="%" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                <YAxis type="number" dataKey="performance" name="Score" domain={[30, 100]} unit="%" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                <Tooltip contentStyle={DARK_TOOLTIP} cursor={{ strokeDasharray: '3 3' }} />
                <Scatter data={data.attendanceVsPerformance} fill="#10B981" name="Subject" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="acad-card p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
            Semester-Wise Progress
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.semesterProgress}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                <XAxis dataKey="semester" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                <YAxis domain={[40, 100]} unit="%" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Area type="monotone" dataKey="average" name="Academic Avg %" stroke="#10B981" fill="#10B981" fillOpacity={0.2} />
                <Area type="monotone" dataKey="attendance" name="Attendance %" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.1} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
};
