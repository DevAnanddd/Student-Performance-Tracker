import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  ZAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { apiFetch, type StudentMetricSummary } from '../lib/api';
import { StatusBadge, toneForGrade } from '../components/StatusBadge';

interface AnalyticsPayload {
  scatterData: Array<{
    studentId: string;
    name: string;
    rollNumber: string;
    department: string;
    section: string;
    attendance: number;
    academicScore: number;
    grade: string;
  }>;
  byDepartment: Array<{ label: string; students: number; attendanceRate: number; academicAverage: number; belowThreshold: number }>;
  bySemester: Array<{ label: string; students: number; attendanceRate: number; academicAverage: number }>;
  bySection: Array<{ label: string; students: number; attendanceRate: number; academicAverage: number }>;
  monthlyPattern: Array<{ month: string; attendanceRate: number }>;
  subjectAnalytics: Array<{ code: string; name: string; attendance_rate: number; academic_average: number }>;
  gradeDistribution: Array<{ grade: string; count: number }>;
  topPerformers: StudentMetricSummary[];
  academicSupportStudents: StudentMetricSummary[];
  totalEvaluated: number;
  passPercentage: number;
}

const DARK_TOOLTIP = {
  backgroundColor: '#171A21',
  border: '1px solid #262B36',
  borderRadius: '8px',
  color: '#F3F4F6',
  fontSize: '12px',
};

export const PerformanceAnalyticsPage: React.FC = () => {
  const { meta } = useAuth();
  const [departmentId, setDepartmentId] = useState('');
  const [semesterNumber, setSemesterNumber] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (departmentId) qs.set('departmentId', departmentId);
    if (semesterNumber) qs.set('semesterNumber', semesterNumber);
    if (sectionId) qs.set('sectionId', sectionId);
    if (subjectId) qs.set('subjectId', subjectId);
    apiFetch<AnalyticsPayload>(`/api/analytics?${qs.toString()}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [departmentId, semesterNumber, sectionId, subjectId]);

  const radarSubjects = data?.subjectAnalytics.slice(0, 8) || [];

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            AcadPulse Intelligence
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">
            Performance &amp; Attendance Analytics
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Cross-dimensional comparisons across departments, semesters, sections, and subjects.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <select
            aria-label="Department filter"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setSectionId('');
            }}
            className="px-2.5 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Departments</option>
            {meta?.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code}
              </option>
            ))}
          </select>
          <select
            aria-label="Semester filter"
            value={semesterNumber}
            onChange={(e) => setSemesterNumber(e.target.value)}
            className="px-2.5 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Semesters</option>
            <option value="1">Sem 1</option>
            <option value="3">Sem 3</option>
            <option value="5">Sem 5</option>
          </select>
          <select
            aria-label="Section filter"
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="px-2.5 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Sections</option>
            {meta?.sections
              .filter((s) => !departmentId || s.department_id === departmentId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
          <select
            aria-label="Subject filter"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="px-2.5 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Subjects</option>
            {meta?.subjects
              .filter((sb) => !departmentId || sb.department_id === departmentId)
              .map((sb) => (
                <option key={sb.id} value={sb.id}>
                  {sb.code}
                </option>
              ))}
          </select>
        </div>
      </section>

      {loading || !data ? (
        <div className="acad-card p-8 text-sm text-[#9CA3AF]">Computing analytics...</div>
      ) : (
        <>
          {/* Scatter Plot + Subject Radar Bento Row */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 acad-card p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#262B36]">
                <div>
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                    Attendance vs Academic Score ({data.scatterData.length} students)
                  </h2>
                  <p className="text-xs text-[#9CA3AF] mt-0.5">
                    Exploratory correlation across observed cohort metrics
                  </p>
                </div>
                <div className="text-xs font-mono-num text-[#10B981]">
                  Pass Rate: <strong>{data.passPercentage}%</strong>
                </div>
              </div>

              <div className="h-72 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                    <XAxis
                      type="number"
                      dataKey="attendance"
                      name="Attendance"
                      unit="%"
                      domain={[40, 100]}
                      tick={{ fontSize: 11, fill: '#9CA3AF' }}
                      stroke="#262B36"
                    />
                    <YAxis
                      type="number"
                      dataKey="academicScore"
                      name="Academic Score"
                      unit="%"
                      domain={[30, 100]}
                      tick={{ fontSize: 11, fill: '#9CA3AF' }}
                      stroke="#262B36"
                    />
                    <ZAxis range={[45, 45]} />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3', stroke: '#9CA3AF' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload as (typeof data.scatterData)[0];
                        return (
                          <div className="acad-card p-2.5 text-xs">
                            <div className="font-semibold text-[#F3F4F6]">{pt.name}</div>
                            <div className="font-mono-num text-[#9CA3AF]">
                              {pt.rollNumber} · {pt.section}
                            </div>
                            <div className="mt-1 font-mono-num text-[#10B981]">
                              Attendance: <strong>{pt.attendance}%</strong> · Score: <strong>{pt.academicScore}%</strong> ({pt.grade})
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Scatter data={data.scatterData} fill="#10B981" fillOpacity={0.8} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[11px] text-[#9CA3AF] mt-2">
                Analytical note: explores empirical patterns across stored records without claiming attendance alone determines academic outcomes.
              </p>
            </div>

            <div className="lg:col-span-5 acad-card p-5 sm:p-6">
              <div className="pb-3 border-b border-[#262B36]">
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">Subject Performance Radar</h2>
                <p className="text-xs text-[#9CA3AF]">Academic average vs attendance by subject code</p>
              </div>
              <div className="h-72 mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarSubjects}>
                    <PolarGrid stroke="#262B36" />
                    <PolarAngleAxis dataKey="code" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: '#6B7280' }} />
                    <Tooltip contentStyle={DARK_TOOLTIP} />
                    <Radar name="Academic %" dataKey="academic_average" stroke="#10B981" fill="#10B981" fillOpacity={0.28} />
                    <Radar name="Attendance %" dataKey="attendance_rate" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.14} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Department, Monthly & Section Analytics */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="acad-card p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
                Department Attendance &amp; Academic Averages
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byDepartment}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <Tooltip contentStyle={DARK_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: '11px', color: '#9CA3AF' }} />
                    <Bar dataKey="attendanceRate" name="Attendance %" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="academicAverage" name="Academic Avg %" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="acad-card p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
                Monthly Attendance Pattern
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyPattern}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <YAxis domain={[50, 100]} unit="%" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <Tooltip contentStyle={DARK_TOOLTIP} />
                    <Area type="monotone" dataKey="attendanceRate" name="Attendance %" stroke="#10B981" fill="#10B981" fillOpacity={0.22} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="acad-card p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
                Section Attendance Progress
              </h3>
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {data.bySection.map((sec) => (
                  <div key={sec.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-num text-[#F3F4F6]">{sec.label}</span>
                      <span className="font-mono-num text-[#9CA3AF]">
                        Att <strong className="text-[#10B981]">{sec.attendanceRate}%</strong> · Score{' '}
                        <strong className="text-[#F3F4F6]">{sec.academicAverage}%</strong>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#0F1115] border border-[#262B36] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          sec.attendanceRate >= 75 ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                        }`}
                        style={{ width: `${sec.attendanceRate}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="acad-card p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
                Grade Distribution
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.gradeDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                    <XAxis dataKey="grade" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <Tooltip contentStyle={DARK_TOOLTIP} />
                    <Bar dataKey="count" name="Students" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Top Performers & Support Cohort */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="acad-card p-5">
              <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-2.5 border-b border-[#262B36]">
                Top-Performing Students
              </h2>
              <div className="table-wrapper mt-2">
                <table className="text-xs">
                  <thead>
                    <tr className="text-left text-[#9CA3AF]">
                      <th className="py-2 px-2.5 font-semibold">Student</th>
                      <th className="py-2 px-2.5 font-semibold">Section</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Attendance</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Score / Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262B36]">
                    {data.topPerformers.map((s) => (
                      <tr key={s.studentId} className="hover:bg-[#1D212A]">
                        <td className="py-2 px-2.5">
                          <Link to={`/students/${s.studentId}`} className="font-medium text-[#F3F4F6] hover:text-[#10B981]">
                            {s.fullName}
                          </Link>
                          <div className="font-mono-num text-[11px] text-[#9CA3AF]">{s.rollNumber}</div>
                        </td>
                        <td className="py-2 px-2.5 font-mono-num text-[#9CA3AF]">{s.sectionName}</td>
                        <td className="py-2 px-2.5 text-right font-mono-num">{s.attendancePercentage ?? 0}%</td>
                        <td className="py-2 px-2.5 text-right font-mono-num">
                          <span className="mr-1.5 font-semibold">{s.academicAverage}%</span>
                          <StatusBadge label={s.grade} tone={toneForGrade(s.grade)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="acad-card p-5">
              <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-2.5 border-b border-[#262B36]">
                Students Requiring Support
              </h2>
              <div className="table-wrapper mt-2">
                <table className="text-xs">
                  <thead>
                    <tr className="text-left text-[#9CA3AF]">
                      <th className="py-2 px-2.5 font-semibold">Student</th>
                      <th className="py-2 px-2.5 font-semibold">Section</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Attendance</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Academic Avg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262B36]">
                    {data.academicSupportStudents.map((s) => (
                      <tr key={s.studentId} className="hover:bg-[#1D212A]">
                        <td className="py-2 px-2.5">
                          <Link to={`/students/${s.studentId}`} className="font-medium text-[#F3F4F6] hover:text-[#10B981]">
                            {s.fullName}
                          </Link>
                          <div className="font-mono-num text-[11px] text-[#9CA3AF]">{s.rollNumber}</div>
                        </td>
                        <td className="py-2 px-2.5 font-mono-num text-[#9CA3AF]">{s.sectionName}</td>
                        <td className="py-2 px-2.5 text-right font-mono-num">
                          <StatusBadge
                            label={`${s.attendancePercentage ?? 0}%`}
                            tone={(s.attendancePercentage ?? 0) < 75 ? 'rose' : 'neutral'}
                          />
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono-num">
                          <StatusBadge
                            label={`${s.academicAverage ?? 0}%`}
                            tone={(s.academicAverage ?? 0) < 55 ? 'amber' : 'neutral'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
