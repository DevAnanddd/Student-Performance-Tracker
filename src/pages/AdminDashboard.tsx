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
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { TargetScoreCalculator } from '../components/TargetScoreCalculator';

interface AdminDashboardData {
  kpis: {
    totalStudents: number;
    totalFaculty: number;
    avgAttendance: number;
    belowThresholdCount: number;
    avgAcademicScore: number;
    totalClassesConducted: number;
    totalSubjects: number;
    activeCourses: number;
  };
  attendanceOverview: {
    trend: Array<{ period: string; attendanceRate: number; present: number; absent: number }>;
    distribution: Array<{ name: string; value: number }>;
    subjectAttendance: Array<{ code: string; name: string; attendanceRate: number }>;
    classAttendance: Array<{ section: string; attendanceRate: number }>;
    departmentSummary: Array<{ code: string; name: string; attendanceRate: number; averageScore: number }>;
  };
  academicOverview: {
    classAverage: number;
    highestMarks: number;
    lowestMarks: number;
    passPercentage: number;
    failPercentage: number;
    gradeDistribution: Array<{ grade: string; count: number }>;
    subjectPerformance: Array<{ code: string; name: string; avg_score: number; high_score: number; low_score: number }>;
    semesterPerformance: Array<{ semester: string; averageScore: number; attendanceRate: number }>;
  };
  alerts: {
    belowThresholdStudents: Array<{
      studentId: string;
      fullName: string;
      rollNumber: string;
      sectionName: string;
      attendancePercentage: number | null;
    }>;
    consecutiveAbsences: Array<{
      studentId: string;
      fullName: string;
      rollNumber: string;
      sectionName: string;
      subjectCode: string;
      streak: number;
    }>;
    decliningPerformance: Array<{
      studentId: string;
      fullName: string;
      rollNumber: string;
      sectionName: string;
      dropPercentage: number;
    }>;
    lowAverageSubjects: Array<{ subject_id: string; code: string; name: string; avg_score: number }>;
    upcomingExams: Array<{ id: string; title: string; event_date: string; time_range: string; location: string }>;
  };
}

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#171A21',
  border: '1px solid #262B36',
  borderRadius: '8px',
  color: '#F3F4F6',
  fontSize: '12px',
};

export const AdminDashboard: React.FC = () => {
  const { user, meta, filters, setFilters, config } = useAuth();
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [startDate, setStartDate] = useState('2026-09-01');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (filters.sessionId) params.set('sessionId', filters.sessionId);
        if (filters.departmentId) params.set('departmentId', filters.departmentId);
        if (filters.courseId) params.set('courseId', filters.courseId);
        if (filters.semesterNumber) params.set('semesterNumber', filters.semesterNumber);
        params.set('startDate', startDate);
        params.set('endDate', endDate);
        params.set('granularity', granularity);
        const res = await apiFetch<AdminDashboardData>(`/api/dashboard/admin?${params.toString()}`);
        if (active) setData(res);
      } catch (err) {
        if (active) setError((err as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filters, startDate, endDate, granularity]);

  const filteredCourses =
    meta?.courses.filter((c) => !filters.departmentId || c.department_id === filters.departmentId) || [];

  // Build unified Radar data combining subject academic score & attendance
  const radarData =
    data?.academicOverview.subjectPerformance.slice(0, 7).map((sp) => {
      const att = data.attendanceOverview.subjectAttendance.find((sa) => sa.code === sp.code);
      return {
        subject: sp.code,
        performance: sp.avg_score,
        attendance: att?.attendanceRate ?? 0,
      };
    }) || [];

  const trendDelta =
    data && data.attendanceOverview.trend.length >= 2
      ? Math.round(
          (data.attendanceOverview.trend[data.attendanceOverview.trend.length - 1].attendanceRate -
            data.attendanceOverview.trend[data.attendanceOverview.trend.length - 2].attendanceRate) *
            10
        ) / 10
      : 0;

  return (
    <div className="space-y-5">
      {/* Top Context Header */}
      <section className="acad-card p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            AcadPulse Control Center
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F3F4F6] mt-1">
            Overview · {user?.fullName}
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Live institutional attendance pulse, subject radar benchmarks, and early-warning student cohorts.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <select
            aria-label="Department filter"
            value={filters.departmentId}
            onChange={(e) => setFilters((f) => ({ ...f, departmentId: e.target.value, courseId: '' }))}
            className="px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Departments</option>
            {meta?.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Course filter"
            value={filters.courseId}
            onChange={(e) => setFilters((f) => ({ ...f, courseId: e.target.value }))}
            className="px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Courses</option>
            {filteredCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Semester filter"
            value={filters.semesterNumber}
            onChange={(e) => setFilters((f) => ({ ...f, semesterNumber: e.target.value }))}
            className="px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Semesters</option>
            <option value="1">Semester 1</option>
            <option value="3">Semester 3</option>
            <option value="5">Semester 5</option>
          </select>

          <select
            aria-label="Session filter"
            value={filters.sessionId}
            onChange={(e) => setFilters((f) => ({ ...f, sessionId: e.target.value }))}
            className="px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            {meta?.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {error && (
        <div role="alert" className="p-4 bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#FB7185] rounded-[10px]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading institutional Bento telemetry...</div>
      ) : (
        data && (
          <div className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-4">
            {/* ROW 1: Compact KPI Bento Cards with Mini Trend Indicators */}
            <div className="md:col-span-3 xl:col-span-3 acad-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9CA3AF]">Avg Attendance</span>
                <span
                  className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-[5px] ${
                    trendDelta >= 0
                      ? 'bg-[#10B981]/12 text-[#34D399]'
                      : 'bg-[#F59E0B]/12 text-[#FBBF24]'
                  }`}
                >
                  {trendDelta >= 0 ? `+${trendDelta}%` : `${trendDelta}%`}
                </span>
              </div>
              <div className="font-mono-num text-3xl font-bold text-[#F3F4F6] mt-2">
                {data.kpis.avgAttendance}%
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono-num">
                Cutoff: {config?.attendanceThreshold ?? 75}% · {data.kpis.totalClassesConducted} sessions
              </div>
            </div>

            <div className="md:col-span-3 xl:col-span-3 acad-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9CA3AF]">Academic Score</span>
                <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-[5px] bg-[#10B981]/12 text-[#34D399]">
                  {data.academicOverview.passPercentage}% pass
                </span>
              </div>
              <div className="font-mono-num text-3xl font-bold text-[#10B981] mt-2">
                {data.kpis.avgAcademicScore}%
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono-num">
                Range: {data.academicOverview.lowestMarks}% – {data.academicOverview.highestMarks}%
              </div>
            </div>

            <div className="md:col-span-3 xl:col-span-3 acad-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9CA3AF]">Below 75% Cutoff</span>
                <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-[5px] bg-[#F43F5E]/12 text-[#FB7185]">
                  Action needed
                </span>
              </div>
              <div className="font-mono-num text-3xl font-bold text-[#F43F5E] mt-2">
                {data.kpis.belowThresholdCount}
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-1 flex items-center justify-between">
                <span>of {data.kpis.totalStudents} students</span>
                <Link to="/students?quickFilter=low_attendance" className="text-[#10B981] hover:underline">
                  Inspect
                </Link>
              </div>
            </div>

            <div className="md:col-span-3 xl:col-span-3 acad-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9CA3AF]">Institution Scope</span>
                <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-[5px] bg-[#262B36] text-[#F3F4F6]">
                  Active
                </span>
              </div>
              <div className="font-mono-num text-3xl font-bold text-[#F3F4F6] mt-2">
                {data.kpis.totalStudents}
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono-num">
                {data.kpis.totalFaculty} faculty · {data.kpis.totalSubjects} subjects · {data.kpis.activeCourses} courses
              </div>
            </div>

            {/* ROW 2 (Asymmetric Bento: 7 cols Area Chart + 5 cols Radar Chart) */}
            <div className="md:col-span-6 xl:col-span-7 acad-card p-5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#262B36]">
                <div>
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                    Class &amp; Institutional Attendance Trend
                  </h2>
                  <p className="text-xs text-[#9CA3AF]">Temporal trajectory across recorded sessions</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex bg-[#0F1115] border border-[#262B36] rounded-full p-0.5 text-[11px]">
                    {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGranularity(g)}
                        className={`px-2.5 py-1 rounded-full capitalize ${
                          granularity === g ? 'bg-[#10B981] text-[#0F1115] font-semibold' : 'text-[#9CA3AF]'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                  <input
                    type="date"
                    aria-label="Start date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="px-2 py-1 text-[11px] bg-[#0F1115] border border-[#262B36] rounded-[6px] font-mono-num text-[#F3F4F6]"
                  />
                  <input
                    type="date"
                    aria-label="End date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="px-2 py-1 text-[11px] bg-[#0F1115] border border-[#262B36] rounded-[6px] font-mono-num text-[#F3F4F6]"
                  />
                </div>
              </div>

              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.attendanceOverview.trend}>
                    <defs>
                      <linearGradient id="emeraldArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <YAxis domain={[50, 100]} unit="%" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                    <Area
                      type="monotone"
                      dataKey="attendanceRate"
                      name="Attendance %"
                      stroke="#10B981"
                      strokeWidth={2.2}
                      fill="url(#emeraldArea)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="md:col-span-6 xl:col-span-5 acad-card p-5 flex flex-col justify-between">
              <div className="pb-3 border-b border-[#262B36]">
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                  Subject Performance &amp; Attendance Radar
                </h2>
                <p className="text-xs text-[#9CA3AF]">Comparing subject academic average vs attendance rate</p>
              </div>
              <div className="h-64 mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#262B36" />
                    <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                    <PolarRadiusAxis domain={[40, 100]} tick={{ fontSize: 9, fill: '#6B7280' }} />
                    <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                    <Radar
                      name="Academic %"
                      dataKey="performance"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.28}
                      isAnimationActive={false}
                    />
                    <Radar
                      name="Attendance %"
                      dataKey="attendance"
                      stroke="#F59E0B"
                      fill="#F59E0B"
                      fillOpacity={0.14}
                      isAnimationActive={false}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* ROW 3 (Bento: Horizontal Progress Bars 5 cols + Grade Distribution 4 cols + Alerts Feed 3 cols) */}
            <div className="md:col-span-6 xl:col-span-5 acad-card p-5 space-y-4">
              <div className="pb-2.5 border-b border-[#262B36]">
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                  Department Attendance Progress
                </h2>
                <p className="text-xs text-[#9CA3AF]">Horizontal progress relative to 75% cutoff</p>
              </div>
              <div className="space-y-3.5">
                {data.attendanceOverview.departmentSummary.map((dept) => {
                  const toneColor =
                    dept.attendanceRate >= 75
                      ? 'bg-[#10B981]'
                      : dept.attendanceRate >= 70
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#F43F5E]';
                  return (
                    <div key={dept.code} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F3F4F6]">
                          <span className="font-mono-num text-[#10B981] mr-2">{dept.code}</span>
                          {dept.name}
                        </span>
                        <span className="font-mono-num text-[#F3F4F6]">
                          {dept.attendanceRate}% <span className="text-[#9CA3AF]">· Avg {dept.averageScore}%</span>
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#0F1115] border border-[#262B36] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${toneColor}`}
                          style={{ width: `${Math.min(100, dept.attendanceRate)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-3 xl:col-span-4 acad-card p-5">
              <div className="pb-2.5 border-b border-[#262B36]">
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">Grade Distribution</h2>
                <p className="text-xs text-[#9CA3AF]">Institutional student count by grade tier</p>
              </div>
              <div className="h-56 mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.academicOverview.gradeDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                    <XAxis dataKey="grade" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Students" fill="#10B981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="md:col-span-3 xl:col-span-3 acad-card p-5 space-y-3">
              <div className="pb-2.5 border-b border-[#262B36]">
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">Early-Warning Alerts</h2>
                <p className="text-xs text-[#9CA3AF]">Consecutive misses &amp; score drops</p>
              </div>
              <div className="space-y-2 text-xs max-h-56 overflow-y-auto pr-1">
                {data.alerts.consecutiveAbsences.slice(0, 3).map((item) => (
                  <div
                    key={`${item.studentId}-${item.subjectCode}`}
                    className="p-2.5 bg-[#F43F5E]/10 border border-[#F43F5E]/25 rounded-[8px]"
                  >
                    <Link to={`/students/${item.studentId}`} className="font-semibold text-[#F3F4F6] hover:underline">
                      {item.fullName}
                    </Link>
                    <div className="flex items-center justify-between mt-1 text-[11px] text-[#9CA3AF]">
                      <span className="font-mono-num">
                        {item.sectionName} · {item.subjectCode}
                      </span>
                      <span className="font-mono-num text-[#FB7185]">{item.streak} misses</span>
                    </div>
                  </div>
                ))}
                {data.alerts.decliningPerformance.slice(0, 3).map((item) => (
                  <div
                    key={item.studentId}
                    className="p-2.5 bg-[#F59E0B]/10 border border-[#F59E0B]/25 rounded-[8px]"
                  >
                    <Link to={`/students/${item.studentId}`} className="font-semibold text-[#F3F4F6] hover:underline">
                      {item.fullName}
                    </Link>
                    <div className="flex items-center justify-between mt-1 text-[11px] text-[#9CA3AF]">
                      <span className="font-mono-num">{item.rollNumber}</span>
                      <span className="font-mono-num text-[#FBBF24]">-{item.dropPercentage}% drop</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ROW 4 (Bento: Watchlist Table 7 cols + Target Score What-If Calculator 5 cols) */}
            <div className="md:col-span-6 xl:col-span-7 acad-card p-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#262B36]">
                <div>
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                    Attendance Watchlist (&lt;{config?.attendanceThreshold ?? 75}%)
                  </h2>
                  <p className="text-xs text-[#9CA3AF]">Students currently below institutional requirement</p>
                </div>
                <Link to="/students?quickFilter=low_attendance" className="text-xs text-[#10B981] hover:underline">
                  View directory
                </Link>
              </div>
              <div className="table-wrapper mt-3">
                <table className="text-xs">
                  <thead>
                    <tr className="text-left text-[#9CA3AF]">
                      <th className="py-2 px-3 font-semibold">Student</th>
                      <th className="py-2 px-3 font-semibold">Roll No</th>
                      <th className="py-2 px-3 font-semibold">Section</th>
                      <th className="py-2 px-3 font-semibold text-right">Attendance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262B36]">
                    {data.alerts.belowThresholdStudents.slice(0, 6).map((st) => (
                      <tr key={st.studentId} className="hover:bg-[#1D212A]">
                        <td className="py-2.5 px-3 font-medium">
                          <Link to={`/students/${st.studentId}`} className="text-[#F3F4F6] hover:text-[#10B981]">
                            {st.fullName}
                          </Link>
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-[#9CA3AF]">{st.rollNumber}</td>
                        <td className="py-2.5 px-3 font-mono-num text-[#9CA3AF]">{st.sectionName}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          <StatusBadge label={`${st.attendancePercentage ?? 0}%`} tone="rose" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="md:col-span-6 xl:col-span-5">
              <TargetScoreCalculator defaultCurrentAvg={data.kpis.avgAcademicScore} compact />
            </div>
          </div>
        )
      )}
    </div>
  );
};
