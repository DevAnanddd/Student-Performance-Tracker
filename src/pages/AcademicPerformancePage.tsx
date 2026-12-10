import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { StatusBadge, toneForGrade } from '../components/StatusBadge';
import { ModalDialog } from '../components/ModalDialog';
import { TargetScoreCalculator } from '../components/TargetScoreCalculator';

interface AssessmentItem {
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
  graded_count: number;
  avg_marks: number | null;
  highest_marks: number | null;
  lowest_marks: number | null;
  pass_count: number;
}

interface MarkRosterRow {
  studentId: string;
  rollNumber: string;
  fullName: string;
  marksObtained: number | null;
  percentage: number | null;
  grade: string;
  passed: boolean | null;
  remarks: string | null;
}

const DARK_TOOLTIP = {
  backgroundColor: '#171A21',
  border: '1px solid #262B36',
  borderRadius: '8px',
  color: '#F3F4F6',
  fontSize: '12px',
};

export const AcademicPerformancePage: React.FC = () => {
  const { user, meta } = useAuth();
  const [searchParams] = useSearchParams();

  const [sectionId, setSectionId] = useState(searchParams.get('sectionId') || '');
  const [subjectId, setSubjectId] = useState(searchParams.get('subjectId') || '');
  const [assessmentType, setAssessmentType] = useState('');
  const [assessments, setAssessments] = useState<AssessmentItem[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState('');

  const [detail, setDetail] = useState<{
    assessment: AssessmentItem;
    roster: MarkRosterRow[];
    stats: {
      totalStudents: number;
      gradedCount: number;
      averageMarks: number;
      highestMarks: number;
      lowestMarks: number;
      passPercentage: number;
      failPercentage: number;
      gradeDistribution: Array<{ grade: string; count: number }>;
    };
  } | null>(null);

  const [draftMarks, setDraftMarks] = useState<Record<string, { marks: string; remarks: string }>>({});
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newAss, setNewAss] = useState({
    subjectId: '',
    sectionId: '',
    title: '',
    assessmentType: 'internal',
    maxMarks: 30,
    passingMarks: 12,
    weightage: 15,
    dueDate: '2026-12-11',
  });

  const availableSections = useMemo(() => {
    if (!meta) return [];
    if (user?.role === 'teacher' && !user.canAccessAllClasses && meta.assignedSectionSubjects.length > 0) {
      const allowed = new Set(meta.assignedSectionSubjects.map((a) => a.section_id));
      return meta.sections.filter((s) => allowed.has(s.id));
    }
    return meta.sections;
  }, [meta, user]);

  const availableSubjects = useMemo(() => {
    if (!meta) return [];
    let list = meta.subjects;
    if (sectionId) {
      const sec = meta.sections.find((s) => s.id === sectionId);
      if (sec) list = list.filter((sb) => sb.course_id === sec.course_id && sb.semester_number === sec.semester_number);
    }
    if (user?.role === 'teacher' && !user.canAccessAllClasses && meta.assignedSectionSubjects.length > 0) {
      const allowed = new Set(
        meta.assignedSectionSubjects
          .filter((a) => !sectionId || a.section_id === sectionId)
          .map((a) => a.subject_id)
      );
      list = list.filter((sb) => allowed.has(sb.id));
    }
    return list;
  }, [meta, user, sectionId]);

  const loadAssessments = async () => {
    const qs = new URLSearchParams();
    if (sectionId) qs.set('sectionId', sectionId);
    if (subjectId) qs.set('subjectId', subjectId);
    if (assessmentType) qs.set('assessmentType', assessmentType);
    const res = await apiFetch<{ items: AssessmentItem[] }>(`/api/academics/assessments?${qs.toString()}`);
    setAssessments(res.items);
    if (res.items.length > 0 && (!selectedAssessmentId || !res.items.some((a) => a.id === selectedAssessmentId))) {
      setSelectedAssessmentId(res.items[0].id);
    } else if (res.items.length === 0) {
      setSelectedAssessmentId('');
      setDetail(null);
    }
  };

  useEffect(() => {
    loadAssessments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, subjectId, assessmentType]);

  const loadAssessmentMarks = async (id: string) => {
    if (!id) return;
    const res = await apiFetch<NonNullable<typeof detail>>(`/api/academics/assessments/${id}/marks`);
    setDetail(res);
    const nextDraft: Record<string, { marks: string; remarks: string }> = {};
    for (const r of res.roster) {
      nextDraft[r.studentId] = {
        marks: r.marksObtained !== null ? String(r.marksObtained) : '',
        remarks: r.remarks || '',
      };
    }
    setDraftMarks(nextDraft);
  };

  useEffect(() => {
    if (selectedAssessmentId) {
      loadAssessmentMarks(selectedAssessmentId);
    }
  }, [selectedAssessmentId]);

  const saveAllMarks = async () => {
    if (!detail) return;
    setMsg(null);
    const invalid = detail.roster.find((r) => {
      const raw = draftMarks[r.studentId]?.marks;
      if (raw === undefined || raw === '') return false;
      const num = Number(raw);
      return !Number.isFinite(num) || num < 0 || num > detail.assessment.max_marks;
    });
    if (invalid) {
      setMsg({
        type: 'err',
        text: `Invalid marks for ${invalid.fullName} (${invalid.rollNumber}). Must be between 0 and ${detail.assessment.max_marks}.`,
      });
      return;
    }

    const entries = detail.roster
      .filter((r) => draftMarks[r.studentId]?.marks !== undefined && draftMarks[r.studentId]?.marks !== '')
      .map((r) => ({
        studentId: r.studentId,
        marksObtained: Number(draftMarks[r.studentId].marks),
        remarks: draftMarks[r.studentId].remarks,
      }));

    if (entries.length === 0) {
      setMsg({ type: 'err', text: 'Enter at least one student score before saving.' });
      return;
    }

    try {
      const res = await apiFetch<{ updatedCount: number }>(`/api/academics/assessments/${detail.assessment.id}/marks`, {
        method: 'PUT',
        body: JSON.stringify({ entries }),
      });
      setMsg({ type: 'ok', text: `Saved marks for ${res.updatedCount} students.` });
      loadAssessmentMarks(detail.assessment.id);
      loadAssessments();
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !detail) return;
    setMsg(null);
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().includes('roll') ? lines.slice(1) : lines;
    const entries: Array<{ rollNumber: string; marksObtained: number; remarks?: string }> = [];
    for (let i = 0; i < dataLines.length; i++) {
      const [rollNumber, marksStr, remarks] = dataLines[i].split(',').map((c) => c.trim());
      const parsed = Number(marksStr);
      if (!rollNumber || !Number.isFinite(parsed) || parsed < 0 || parsed > detail.assessment.max_marks) {
        setMsg({
          type: 'err',
          text: `CSV error on row ${i + 1}: "${dataLines[i]}" — marks must be between 0 and ${detail.assessment.max_marks}.`,
        });
        e.target.value = '';
        return;
      }
      entries.push({
        rollNumber,
        marksObtained: parsed,
        remarks: remarks || undefined,
      });
    }

    try {
      const res = await apiFetch<{ updatedCount: number }>(`/api/academics/assessments/${detail.assessment.id}/marks`, {
        method: 'PUT',
        body: JSON.stringify({ entries }),
      });
      setMsg({ type: 'ok', text: `CSV upload processed: ${res.updatedCount} student mark entries saved.` });
      loadAssessmentMarks(detail.assessment.id);
      loadAssessments();
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    } finally {
      e.target.value = '';
    }
  };

  const downloadCsvTemplate = () => {
    if (!detail) return;
    const rows = [
      'rollNumber,marksObtained,remarks',
      ...detail.roster.map((r) => `${r.rollNumber},${r.marksObtained ?? ''},${r.remarks || ''}`),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${detail.assessment.subject_code}-${detail.assessment.section_name}-marks-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await apiFetch<{ id: string }>('/api/academics/assessments', {
        method: 'POST',
        body: JSON.stringify(newAss),
      });
      setCreateOpen(false);
      await loadAssessments();
      setSelectedAssessmentId(res.id);
      setMsg({ type: 'ok', text: 'New assessment created.' });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    }
  };

  const avgPct =
    detail && detail.assessment.max_marks > 0
      ? Math.round((detail.stats.averageMarks / detail.assessment.max_marks) * 1000) / 10
      : 75;

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            Evaluations &amp; Grading
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">
            Academic Performance Management
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Configure assessments, enter marks manually or via CSV upload, and model target scores.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewAss((a) => ({
              ...a,
              sectionId: sectionId || availableSections[0]?.id || '',
              subjectId: subjectId || availableSubjects[0]?.id || '',
            }));
            setCreateOpen(true);
          }}
          className="px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-[#0F1115] text-xs font-semibold rounded-[8px]"
        >
          New Assessment
        </button>
      </section>

      {msg && (
        <div
          role="alert"
          className={`p-3.5 text-xs rounded-[8px] border ${
            msg.type === 'ok'
              ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#34D399]'
              : 'bg-[#F43F5E]/10 border-[#F43F5E]/30 text-[#FB7185]'
          }`}
        >
          {msg.text}
        </div>
      )}

      <section className="acad-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Section</label>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Accessible Sections</option>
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
            <option value="">All Accessible Subjects</option>
            {availableSubjects.map((sb) => (
              <option key={sb.id} value={sb.id}>
                {sb.code} — {sb.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Assessment Type</label>
          <select
            value={assessmentType}
            onChange={(e) => setAssessmentType(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            <option value="">All Types</option>
            <option value="assignment">Assignment</option>
            <option value="quiz">Quiz</option>
            <option value="internal">Internal Exam</option>
            <option value="mid_semester">Mid-Semester Exam</option>
            <option value="practical">Practical Exam</option>
            <option value="project">Project</option>
            <option value="end_semester">End-Semester Exam</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Select Assessment</label>
          <select
            value={selectedAssessmentId}
            onChange={(e) => setSelectedAssessmentId(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
          >
            {assessments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.subject_code} ({a.section_name}) — {a.title}
              </option>
            ))}
          </select>
        </div>
      </section>

      {detail && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 acad-card p-5 space-y-4">
              <div className="pb-3 border-b border-[#262B36]">
                <div className="font-mono-num text-[11px] text-[#10B981] uppercase">
                  {detail.assessment.subject_code} · {detail.assessment.section_name} ·{' '}
                  {detail.assessment.assessment_type.replace('_', ' ')}
                </div>
                <h2 className="font-display text-base font-bold text-[#F3F4F6] mt-0.5">
                  {detail.assessment.title}
                </h2>
                <div className="text-xs text-[#9CA3AF] mt-1 font-mono-num">
                  Max: {detail.assessment.max_marks} · Pass: {detail.assessment.passing_marks} · Weight: {detail.assessment.weightage}%
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <div className="text-[#9CA3AF]">Class Avg</div>
                  <div className="font-mono-num text-xl font-bold text-[#F3F4F6]">
                    {detail.stats.averageMarks}
                  </div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Highest</div>
                  <div className="font-mono-num text-xl font-bold text-[#10B981]">
                    {detail.stats.highestMarks}
                  </div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Lowest</div>
                  <div className="font-mono-num text-xl font-bold text-[#F43F5E]">
                    {detail.stats.lowestMarks}
                  </div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Pass Rate</div>
                  <div className="font-mono-num text-base font-semibold">{detail.stats.passPercentage}%</div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Fail Rate</div>
                  <div className="font-mono-num text-base font-semibold">{detail.stats.failPercentage}%</div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Evaluated</div>
                  <div className="font-mono-num text-base font-semibold">
                    {detail.stats.gradedCount}/{detail.stats.totalStudents}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 acad-card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] mb-3">
                Grade Distribution
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={detail.stats.gradeDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262B36" />
                    <XAxis dataKey="grade" tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9CA3AF' }} stroke="#262B36" />
                    <Tooltip contentStyle={DARK_TOOLTIP} />
                    <Bar dataKey="count" name="Students" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4">
              <TargetScoreCalculator
                defaultCurrentAvg={avgPct}
                subjectLabel={detail.assessment.subject_code}
                compact
              />
            </div>
          </section>

          <section className="acad-card p-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[#262B36]">
              <div className="text-xs text-[#9CA3AF]">
                Enter marks directly (<span className="font-mono-num">0–{detail.assessment.max_marks}</span>) or upload CSV (<span className="font-mono-num">rollNumber,marksObtained,remarks</span>).
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadCsvTemplate}
                  className="px-3 py-1.5 text-xs border border-[#262B36] bg-[#0F1115] text-[#F3F4F6] rounded-[8px]"
                >
                  Download CSV Template
                </button>
                <label className="px-3 py-1.5 text-xs border border-[#10B981]/30 text-[#34D399] bg-[#10B981]/10 rounded-[8px] cursor-pointer font-medium">
                  Upload CSV Marks
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="sr-only" />
                </label>
                <button
                  type="button"
                  onClick={saveAllMarks}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#10B981] text-[#0F1115] rounded-[8px]"
                >
                  Save Marks
                </button>
              </div>
            </div>

            <div className="table-wrapper mt-3">
              <table className="text-xs">
                <thead>
                  <tr className="text-left text-[#9CA3AF]">
                    <th className="py-2.5 px-3 font-semibold">Roll Number</th>
                    <th className="py-2.5 px-3 font-semibold">Student Name</th>
                    <th className="py-2.5 px-3 font-semibold">Marks (/{detail.assessment.max_marks})</th>
                    <th className="py-2.5 px-3 font-semibold text-right">%</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Grade</th>
                    <th className="py-2.5 px-3 font-semibold">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262B36]">
                  {detail.roster.map((r) => (
                    <tr key={r.studentId} className="hover:bg-[#1D212A]">
                      <td className="py-2 px-3 font-mono-num text-[#F3F4F6]">{r.rollNumber}</td>
                      <td className="py-2 px-3 font-medium">{r.fullName}</td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={detail.assessment.max_marks}
                          value={draftMarks[r.studentId]?.marks ?? ''}
                          onChange={(e) =>
                            setDraftMarks((prev) => ({
                              ...prev,
                              [r.studentId]: { ...prev[r.studentId], marks: e.target.value },
                            }))
                          }
                          className="w-24 px-2 py-1 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num">
                        {r.percentage !== null ? `${r.percentage}%` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <StatusBadge label={r.grade} tone={toneForGrade(r.grade)} />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={draftMarks[r.studentId]?.remarks ?? ''}
                          onChange={(e) =>
                            setDraftMarks((prev) => ({
                              ...prev,
                              [r.studentId]: { ...prev[r.studentId], remarks: e.target.value },
                            }))
                          }
                          placeholder="Optional note"
                          className="w-full min-w-[140px] px-2 py-1 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <ModalDialog open={createOpen} onClose={() => setCreateOpen(false)} title="Create Assessment">
        <form onSubmit={handleCreateAssessment} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Section</label>
              <select
                required
                value={newAss.sectionId}
                onChange={(e) => setNewAss((a) => ({ ...a, sectionId: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              >
                <option value="">Select section...</option>
                {availableSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Subject</label>
              <select
                required
                value={newAss.subjectId}
                onChange={(e) => setNewAss((a) => ({ ...a, subjectId: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              >
                <option value="">Select subject...</option>
                {availableSubjects.map((sb) => (
                  <option key={sb.id} value={sb.id}>
                    {sb.code} — {sb.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Assessment Title</label>
              <input
                required
                placeholder="e.g. End-Semester Written Exam"
                value={newAss.title}
                onChange={(e) => setNewAss((a) => ({ ...a, title: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Assessment Type</label>
              <select
                value={newAss.assessmentType}
                onChange={(e) => setNewAss((a) => ({ ...a, assessmentType: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              >
                <option value="assignment">Assignment</option>
                <option value="quiz">Quiz</option>
                <option value="internal">Internal Exam</option>
                <option value="mid_semester">Mid-Semester Exam</option>
                <option value="practical">Practical Exam</option>
                <option value="project">Project</option>
                <option value="end_semester">End-Semester Exam</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Max Marks</label>
              <input
                type="number"
                min={1}
                required
                value={newAss.maxMarks}
                onChange={(e) => setNewAss((a) => ({ ...a, maxMarks: Number(e.target.value) }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Passing Marks</label>
              <input
                type="number"
                min={0}
                required
                value={newAss.passingMarks}
                onChange={(e) => setNewAss((a) => ({ ...a, passingMarks: Number(e.target.value) }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Weightage (%)</label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={newAss.weightage}
                onChange={(e) => setNewAss((a) => ({ ...a, weightage: Number(e.target.value) }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Due Date</label>
              <input
                type="date"
                value={newAss.dueDate}
                onChange={(e) => setNewAss((a) => ({ ...a, dueDate: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#262B36]">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-3.5 py-2 border border-[#262B36] text-[#9CA3AF] rounded-[6px]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 bg-[#10B981] text-[#0F1115] font-semibold rounded-[6px]">
              Create Assessment
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
