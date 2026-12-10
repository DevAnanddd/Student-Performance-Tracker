import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { exportReportCSV, exportReportExcel, exportReportPDF, type ReportPayload } from '../lib/exportReport';
import { DownloadIcon } from '../components/Icons';

export const ReportsPage: React.FC = () => {
  const { user, meta } = useAuth();
  const [reportType, setReportType] = useState(
    user?.role === 'student' ? 'student_attendance' : 'class_attendance'
  );
  const [departmentId, setDepartmentId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [semesterNumber, setSemesterNumber] = useState('');
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const generateReport = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ reportType });
      if (departmentId) qs.set('departmentId', departmentId);
      if (sectionId) qs.set('sectionId', sectionId);
      if (subjectId) qs.set('subjectId', subjectId);
      if (semesterNumber) qs.set('semesterNumber', semesterNumber);
      const res = await apiFetch<ReportPayload>(`/api/reports/generate?${qs.toString()}`);
      setReport(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generateReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportType, departmentId, sectionId, subjectId, semesterNumber]);

  const availableSections =
    meta?.sections.filter((s) => {
      if (departmentId && s.department_id !== departmentId) return false;
      if (user?.role === 'teacher' && !user.canAccessAllClasses && meta.assignedSectionSubjects.length > 0) {
        return meta.assignedSectionSubjects.some((a) => a.section_id === s.id);
      }
      return true;
    }) || [];

  const availableSubjects =
    meta?.subjects.filter((sb) => {
      if (departmentId && sb.department_id !== departmentId) return false;
      if (user?.role === 'teacher' && !user.canAccessAllClasses && meta.assignedSectionSubjects.length > 0) {
        return meta.assignedSectionSubjects.some((a) => a.subject_id === sb.id);
      }
      return true;
    }) || [];

  const reportOptions =
    user?.role === 'student'
      ? [{ id: 'student_attendance', label: 'My Attendance & Academic Performance Report' }]
      : [
          { id: 'class_attendance', label: 'Class Attendance Report' },
          { id: 'subject_attendance', label: 'Subject Attendance Report' },
          { id: 'academic_performance', label: 'Academic Performance & Grades Report' },
          { id: 'department_report', label: 'Department Analytics Report' },
          { id: 'semester_report', label: 'Semester Cohort Report' },
          ...(user?.role === 'admin' ? [{ id: 'faculty_report', label: 'Faculty Activity Report' }] : []),
        ];

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            Institutional Document Export
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">
            Reports &amp; Export Center
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Generate formatted PDF, CSV, and Excel workbooks with institutional metadata.
          </p>
        </div>

        {report && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportReportPDF(report)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#10B981] text-[#0F1115] text-xs font-semibold rounded-[8px]"
            >
              <DownloadIcon className="w-3.5 h-3.5" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => exportReportCSV(report)}
              className="px-3.5 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] text-xs font-medium rounded-[8px]"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => exportReportExcel(report)}
              className="px-3.5 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] text-xs font-medium rounded-[8px]"
            >
              Export Excel (.xlsx)
            </button>
          </div>
        )}
      </section>

      {user?.role !== 'student' && (
        <section className="acad-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
            >
              {reportOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Department</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
            >
              <option value="">All Departments</option>
              {meta?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Semester</label>
            <select
              value={semesterNumber}
              onChange={(e) => setSemesterNumber(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
            >
              <option value="">All Semesters</option>
              <option value="1">Semester 1</option>
              <option value="3">Semester 3</option>
              <option value="5">Semester 5</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Section</label>
            <select
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
            >
              <option value="">All Sections</option>
              {availableSections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
            >
              <option value="">All Subjects</option>
              {availableSubjects.map((sb) => (
                <option key={sb.id} value={sb.id}>
                  {sb.code}
                </option>
              ))}
            </select>
          </div>
        </section>
      )}

      {loading && <div className="acad-card p-8 text-sm text-[#9CA3AF]">Preparing report preview...</div>}

      {!loading && report && (
        <section className="acad-card p-5 sm:p-6 space-y-4">
          <div className="pb-4 border-b border-[#262B36] flex flex-col md:flex-row md:items-end md:justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono-num uppercase text-[#9CA3AF]">
                {report.metadata.institutionName}
              </div>
              <h2 className="font-display text-lg font-bold text-[#F3F4F6] mt-0.5">
                {report.metadata.reportTitle}
              </h2>
              <div className="text-xs text-[#9CA3AF] mt-1">
                Session: <span className="font-mono-num">{report.metadata.academicSession}</span> · Prepared by{' '}
                {report.metadata.generatedBy}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs font-mono-num">
              {Object.entries(report.summary).map(([k, v]) => (
                <div key={k} className="px-3 py-1.5 bg-[#0F1115] border border-[#262B36] rounded-[6px]">
                  <span className="text-[#9CA3AF] mr-1">{k}:</span>
                  <strong className="text-[#10B981]">{v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="table-wrapper">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF]">
                  {report.columns.map((col) => (
                    <th key={col} className="py-2.5 px-3 font-semibold">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {report.rows.slice(0, 50).map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#1D212A]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2 px-3 font-mono-num">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.rows.length > 50 && (
            <p className="text-[11px] text-[#9CA3AF]">
              Previewing first 50 of {report.rows.length} rows. Download PDF, CSV, or Excel to export the complete dataset.
            </p>
          )}
        </section>
      )}
    </div>
  );
};
