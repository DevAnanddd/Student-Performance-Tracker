import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { ModalDialog } from '../components/ModalDialog';

interface RosterEntry {
  student_id: string;
  roll_number: string;
  full_name: string;
  email: string;
  recordId: string | null;
  status: 'present' | 'absent';
  modificationReason: string | null;
  modifiedAt: string | null;
}

interface LedgerRecord {
  id: string;
  status: 'present' | 'absent';
  recorded_at: string;
  modified_at: string | null;
  modification_reason: string | null;
  session_date: string;
  slot_label: string;
  topic: string | null;
  student_id: string;
  roll_number: string;
  student_name: string;
  subject_code: string;
  subject_name: string;
  section_name: string;
  recorded_by_name: string;
  modified_by_name: string | null;
}

export const AttendanceManagementPage: React.FC = () => {
  const { user, meta, config } = useAuth();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'mark' | 'records' | 'predictor'>('mark');

  const [courseId, setCourseId] = useState('');
  const [semesterNumber, setSemesterNumber] = useState('');
  const [sectionId, setSectionId] = useState(searchParams.get('sectionId') || '');
  const [subjectId, setSubjectId] = useState(searchParams.get('subjectId') || '');
  const [sessionDate, setSessionDate] = useState('2026-12-09');
  const [slotLabel, setSlotLabel] = useState('09:30 AM');
  const [topic, setTopic] = useState('');

  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [alreadyRecorded, setAlreadyRecorded] = useState(false);
  const [sessionMeta, setSessionMeta] = useState<{ created_by_name: string; created_at: string; topic: string | null } | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editTarget, setEditTarget] = useState<{ recordId: string; studentName: string; currentStatus: 'present' | 'absent' } | null>(null);
  const [editStatus, setEditStatus] = useState<'present' | 'absent'>('present');
  const [editReason, setEditReason] = useState('');

  const [ledger, setLedger] = useState<{ items: LedgerRecord[]; total: number; page: number; totalPages: number }>({
    items: [],
    total: 0,
    page: 1,
    totalPages: 1,
  });
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerStatus, setLedgerStatus] = useState('');
  const [ledgerPage, setLedgerPage] = useState(1);

  const [predAttended, setPredAttended] = useState(26);
  const [predConducted, setPredConducted] = useState(38);
  const [predThreshold, setPredThreshold] = useState(config?.attendanceThreshold ?? 75);
  const [predResult, setPredResult] = useState<{
    currentPercentage: number | null;
    status: string;
    classesNeededToReachThreshold: number;
    maxAdditionalAbsencesAllowed: number;
    assumptionNote: string;
  } | null>(null);

  const availableSections = useMemo(() => {
    if (!meta) return [];
    let list = meta.sections;
    if (user?.role === 'teacher' && !user.canAccessAllClasses && meta.assignedSectionSubjects.length > 0) {
      const allowedSecIds = new Set(meta.assignedSectionSubjects.map((a) => a.section_id));
      list = list.filter((s) => allowedSecIds.has(s.id));
    }
    if (courseId) list = list.filter((s) => s.course_id === courseId);
    if (semesterNumber) list = list.filter((s) => s.semester_number === Number(semesterNumber));
    return list;
  }, [meta, user, courseId, semesterNumber]);

  const availableSubjects = useMemo(() => {
    if (!meta) return [];
    let list = meta.subjects;
    if (sectionId) {
      const sec = meta.sections.find((s) => s.id === sectionId);
      if (sec) {
        list = list.filter((sb) => sb.course_id === sec.course_id && sb.semester_number === sec.semester_number);
      }
    }
    if (user?.role === 'teacher' && !user.canAccessAllClasses && meta.assignedSectionSubjects.length > 0) {
      const allowedSubIds = new Set(
        meta.assignedSectionSubjects
          .filter((a) => !sectionId || a.section_id === sectionId)
          .map((a) => a.subject_id)
      );
      list = list.filter((sb) => allowedSubIds.has(sb.id));
    }
    return list;
  }, [meta, user, sectionId]);

  useEffect(() => {
    if (availableSections.length === 0) {
      if (sectionId) setSectionId('');
      return;
    }
    if (!sectionId || !availableSections.some((s) => s.id === sectionId)) {
      setSectionId(availableSections[0].id);
    }
  }, [availableSections, sectionId]);

  useEffect(() => {
    if ((!subjectId || !availableSubjects.some((s) => s.id === subjectId)) && availableSubjects.length > 0) {
      setSubjectId(availableSubjects[0].id);
    }
  }, [availableSubjects, subjectId]);

  const loadRoster = async () => {
    if (!subjectId || !sectionId || !sessionDate) return;
    setRosterLoading(true);
    setStatusMessage(null);
    try {
      const qs = new URLSearchParams({ subjectId, sectionId, date: sessionDate, slotLabel });
      const res = await apiFetch<{
        alreadyRecorded: boolean;
        session: { created_by_name: string; created_at: string; topic: string | null } | null;
        roster: RosterEntry[];
      }>(`/api/attendance/session-roster?${qs.toString()}`);
      setAlreadyRecorded(res.alreadyRecorded);
      setSessionMeta(res.session);
      setRoster(res.roster);
    } catch (err) {
      setStatusMessage({ type: 'err', text: (err as Error).message });
      setRoster([]);
    } finally {
      setRosterLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'mark' && subjectId && sectionId && sessionDate) {
      loadRoster();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, subjectId, sectionId, sessionDate, slotLabel]);

  const loadLedger = async () => {
    const qs = new URLSearchParams({
      page: String(ledgerPage),
      pageSize: '20',
    });
    if (ledgerSearch) qs.set('search', ledgerSearch);
    if (ledgerStatus) qs.set('status', ledgerStatus);
    if (subjectId) qs.set('subjectId', subjectId);
    if (sectionId) qs.set('sectionId', sectionId);
    const res = await apiFetch<typeof ledger>(`/api/attendance/records?${qs.toString()}`);
    setLedger(res);
  };

  useEffect(() => {
    if (tab === 'records') {
      loadLedger();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, ledgerPage, ledgerSearch, ledgerStatus]);

  useEffect(() => {
    if (tab === 'predictor') {
      apiFetch<typeof predResult>('/api/attendance/predict', {
        method: 'POST',
        body: JSON.stringify({
          attended: predAttended,
          conducted: predConducted,
          threshold: predThreshold,
        }),
      })
        .then(setPredResult)
        .catch(() => setPredResult(null));
    }
  }, [tab, predAttended, predConducted, predThreshold]);

  const markAll = (status: 'present' | 'absent') => {
    setRoster((prev) => prev.map((r) => ({ ...r, status })));
  };

  const toggleStudent = (studentId: string, status: 'present' | 'absent') => {
    setRoster((prev) => prev.map((r) => (r.student_id === studentId ? { ...r, status } : r)));
  };

  const submitAttendance = async () => {
    setStatusMessage(null);
    try {
      await apiFetch('/api/attendance/sessions', {
        method: 'POST',
        body: JSON.stringify({
          subjectId,
          sectionId,
          sessionDate,
          slotLabel,
          topic,
          records: roster.map((r) => ({ studentId: r.student_id, status: r.status })),
        }),
      });
      setConfirmOpen(false);
      setStatusMessage({ type: 'ok', text: `Attendance saved for ${roster.length} students on ${sessionDate}.` });
      loadRoster();
    } catch (err) {
      setConfirmOpen(false);
      setStatusMessage({ type: 'err', text: (err as Error).message });
    }
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      await apiFetch(`/api/attendance/records/${editTarget.recordId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: editStatus, reason: editReason }),
      });
      setEditTarget(null);
      setEditReason('');
      setStatusMessage({ type: 'ok', text: 'Attendance record corrected and logged in audit trail.' });
      if (tab === 'mark') loadRoster();
      else loadLedger();
    } catch (err) {
      setStatusMessage({ type: 'err', text: (err as Error).message });
    }
  };

  const presentCount = roster.filter((r) => r.status === 'present').length;
  const absentCount = roster.length - presentCount;

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            Attendance Operations
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">
            Attendance Management System
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Duplicate-protected session marking, audited corrections, and threshold forecasting.
          </p>
        </div>

        <div className="inline-flex border border-[#262B36] bg-[#0F1115] p-1 rounded-full text-xs">
          {[
            { id: 'mark', label: 'Mark Attendance' },
            { id: 'records', label: 'Attendance Records' },
            { id: 'predictor', label: 'Attendance Predictor' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-1.5 rounded-full font-medium ${
                tab === t.id ? 'bg-[#10B981] text-[#0F1115] font-semibold' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {statusMessage && (
        <div
          role="alert"
          className={`p-3.5 text-xs rounded-[8px] border ${
            statusMessage.type === 'ok'
              ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#34D399]'
              : 'bg-[#F43F5E]/10 border-[#F43F5E]/30 text-[#FB7185]'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {tab === 'mark' && (
        <div className="space-y-4">
          <section className="acad-card p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Course</label>
              <select
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setSectionId('');
                }}
                className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
              >
                <option value="">All Assigned</option>
                {meta?.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Semester</label>
              <select
                value={semesterNumber}
                onChange={(e) => {
                  setSemesterNumber(e.target.value);
                  setSectionId('');
                }}
                className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
              >
                <option value="">All</option>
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
                {availableSubjects.map((sb) => (
                  <option key={sb.id} value={sb.id}>
                    {sb.code} — {sb.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Date</label>
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Time Slot</label>
              <select
                value={slotLabel}
                onChange={(e) => setSlotLabel(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] font-mono-num"
              >
                <option value="09:30 AM">09:30 AM</option>
                <option value="11:30 AM">11:30 AM</option>
                <option value="02:00 PM">02:00 PM</option>
              </select>
            </div>
          </section>

          <section className="acad-card p-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[#262B36]">
              <div>
                {alreadyRecorded ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge label="Session Already Recorded" tone="amber" />
                    <span className="text-xs text-[#9CA3AF]">
                      Submitted by {sessionMeta?.created_by_name}. Duplicate submission locked; use Correct to edit with an audit reason.
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge label="Ready to Record" tone="emerald" />
                    <span className="text-xs font-mono-num text-[#9CA3AF]">
                      Enrolled: {roster.length} · Present: {presentCount} · Absent: {absentCount}
                    </span>
                  </div>
                )}
              </div>

              {!alreadyRecorded && roster.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => markAll('present')}
                    className="px-3 py-1.5 text-xs border border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399] rounded-[8px]"
                  >
                    Mark All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => markAll('absent')}
                    className="px-3 py-1.5 text-xs border border-[#F43F5E]/30 bg-[#F43F5E]/10 text-[#FB7185] rounded-[8px]"
                  >
                    Mark All Absent
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="px-4 py-1.5 text-xs font-semibold bg-[#10B981] text-[#0F1115] rounded-[8px]"
                  >
                    Submit Attendance
                  </button>
                </div>
              )}
            </div>

            {!alreadyRecorded && (
              <div className="mt-3 mb-4">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">Lecture / Lab Topic (Optional)</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Dynamic Programming & Memoization"
                  className="w-full sm:w-96 px-3 py-1.5 text-xs bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
                />
              </div>
            )}

            <div className="table-wrapper mt-3">
              <table className="text-xs">
                <thead>
                  <tr className="text-left text-[#9CA3AF]">
                    <th className="py-2.5 px-3 font-semibold">Roll Number</th>
                    <th className="py-2.5 px-3 font-semibold">Student Name</th>
                    <th className="py-2.5 px-3 font-semibold">Email</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Attendance Selection</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262B36]">
                  {!rosterLoading &&
                    roster.map((st) => (
                      <tr key={st.student_id} className="hover:bg-[#1D212A]">
                        <td className="py-2.5 px-3 font-mono-num text-[#F3F4F6]">{st.roll_number}</td>
                        <td className="py-2.5 px-3 font-medium">
                          {st.full_name}
                          {st.modificationReason && (
                            <div className="text-[11px] text-[#FBBF24]">Corrected: {st.modificationReason}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[#9CA3AF]">{st.email}</td>
                        <td className="py-2.5 px-3 text-right">
                          {alreadyRecorded ? (
                            <div className="inline-flex items-center gap-2">
                              <StatusBadge
                                label={st.status === 'present' ? 'Present' : 'Absent'}
                                tone={st.status === 'present' ? 'emerald' : 'rose'}
                              />
                              {st.recordId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditTarget({
                                      recordId: st.recordId!,
                                      studentName: st.full_name,
                                      currentStatus: st.status,
                                    });
                                    setEditStatus(st.status === 'present' ? 'absent' : 'present');
                                  }}
                                  className="text-[#10B981] hover:underline"
                                >
                                  Correct
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="inline-flex border border-[#262B36] rounded-[6px] overflow-hidden">
                              <button
                                type="button"
                                onClick={() => toggleStudent(st.student_id, 'present')}
                                className={`px-3 py-1 font-medium ${
                                  st.status === 'present'
                                    ? 'bg-[#10B981] text-[#0F1115] font-semibold'
                                    : 'bg-[#0F1115] text-[#9CA3AF]'
                                }`}
                              >
                                Present
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleStudent(st.student_id, 'absent')}
                                className={`px-3 py-1 font-medium border-l border-[#262B36] ${
                                  st.status === 'absent'
                                    ? 'bg-[#F43F5E] text-[#F3F4F6] font-semibold'
                                    : 'bg-[#0F1115] text-[#9CA3AF]'
                                }`}
                              >
                                Absent
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  {rosterLoading && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[#9CA3AF]">
                        Loading enrolled roster...
                      </td>
                    </tr>
                  )}
                  {!rosterLoading && roster.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[#9CA3AF]">
                        No enrolled students found for the selected section and subject.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'records' && (
        <section className="acad-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 text-xs">
            <input
              type="search"
              value={ledgerSearch}
              onChange={(e) => {
                setLedgerSearch(e.target.value);
                setLedgerPage(1);
              }}
              placeholder="Search student name, roll number, or subject code..."
              className="flex-1 px-3 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
            />
            <select
              value={ledgerStatus}
              onChange={(e) => {
                setLedgerStatus(e.target.value);
                setLedgerPage(1);
              }}
              className="sm:w-44 px-3 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
            >
              <option value="">All Statuses</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
            </select>
            <button
              type="button"
              onClick={loadLedger}
              className="px-4 py-1.5 bg-[#10B981] text-[#0F1115] font-semibold rounded-[8px]"
            >
              Apply
            </button>
          </div>

          <div className="table-wrapper">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF]">
                  <th className="py-2.5 px-3 font-semibold">Date &amp; Slot</th>
                  <th className="py-2.5 px-3 font-semibold">Student</th>
                  <th className="py-2.5 px-3 font-semibold">Subject / Section</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Recorded By</th>
                  <th className="py-2.5 px-3 font-semibold">Audit / Correction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {ledger.items.map((row) => (
                  <tr key={row.id} className="hover:bg-[#1D212A]">
                    <td className="py-2.5 px-3 font-mono-num">
                      <div>{row.session_date}</div>
                      <div className="text-[11px] text-[#9CA3AF]">{row.slot_label}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-[#F3F4F6]">{row.student_name}</div>
                      <div className="font-mono-num text-[11px] text-[#9CA3AF]">{row.roll_number}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono-num text-[#10B981] mr-1">{row.subject_code}</span>
                      <span className="font-mono-num text-[#9CA3AF]">({row.section_name})</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge
                        label={row.status === 'present' ? 'Present' : 'Absent'}
                        tone={row.status === 'present' ? 'emerald' : 'rose'}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-[#9CA3AF]">{row.recorded_by_name}</td>
                    <td className="py-2.5 px-3">
                      {row.modified_by_name ? (
                        <div className="text-[11px] text-[#FBBF24]">
                          Edited by {row.modified_by_name}: {row.modification_reason}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditTarget({
                              recordId: row.id,
                              studentName: row.student_name,
                              currentStatus: row.status,
                            });
                            setEditStatus(row.status === 'present' ? 'absent' : 'present');
                          }}
                          className="text-[#10B981] hover:underline"
                        >
                          Correct Record
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-[#262B36]">
            <span className="font-mono-num text-[#9CA3AF]">
              Page {ledger.page} of {ledger.totalPages} ({ledger.total} records)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={ledgerPage <= 1}
                onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 border border-[#262B36] bg-[#0F1115] rounded-[6px] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={ledgerPage >= ledger.totalPages}
                onClick={() => setLedgerPage((p) => p + 1)}
                className="px-3 py-1 border border-[#262B36] bg-[#0F1115] rounded-[6px] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {tab === 'predictor' && (
        <section className="acad-card p-6 max-w-3xl space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-[#F3F4F6]">Attendance Planning Calculator</h2>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Simulate consecutive sessions needed to reach the threshold or remaining safe absences.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Classes Attended</label>
              <input
                type="number"
                min={0}
                max={predConducted}
                value={predAttended}
                onChange={(e) => setPredAttended(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Total Classes Conducted</label>
              <input
                type="number"
                min={1}
                value={predConducted}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value));
                  setPredConducted(val);
                  if (predAttended > val) setPredAttended(val);
                }}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Required Threshold (%)</label>
              <input
                type="number"
                min={50}
                max={95}
                value={predThreshold}
                onChange={(e) => setPredThreshold(Number(e.target.value))}
                onBlur={() => setPredThreshold((v) => Math.min(95, Math.max(50, v || 75)))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] font-mono-num"
              />
            </div>
          </div>

          {predResult && (
            <div className="acad-card-subtle p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#9CA3AF]">Current Percentage</div>
                  <div className="font-mono-num text-3xl font-bold text-[#F3F4F6]">
                    {predResult.currentPercentage ?? 0}%
                  </div>
                </div>
                <StatusBadge
                  label={predResult.status}
                  tone={
                    predResult.status === 'Above Requirement'
                      ? 'emerald'
                      : predResult.status === 'Near Requirement'
                      ? 'amber'
                      : 'rose'
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#262B36] text-xs">
                <div>
                  <div className="text-[#9CA3AF]">Consecutive Sessions Required to Reach {predThreshold}%</div>
                  <div className="font-mono-num text-xl font-bold text-[#F3F4F6] mt-1">
                    {predResult.classesNeededToReachThreshold} classes
                  </div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Max Additional Absences Allowed</div>
                  <div className="font-mono-num text-xl font-bold text-[#10B981] mt-1">
                    {predResult.maxAdditionalAbsencesAllowed} classes
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-[#9CA3AF] pt-2 border-t border-[#262B36]">
                Estimated projection: {predResult.assumptionNote}
              </p>
            </div>
          )}
        </section>
      )}

      <ModalDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm Attendance Submission"
        subtitle={`Session on ${sessionDate} (${slotLabel})`}
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#9CA3AF]">
            Recording attendance for <strong className="text-[#F3F4F6]">{roster.length}</strong> enrolled students:
          </p>
          <div className="grid grid-cols-2 gap-3 p-3 acad-card-subtle font-mono-num">
            <div>
              Present: <strong className="text-[#10B981]">{presentCount}</strong>
            </div>
            <div>
              Absent: <strong className="text-[#F43F5E]">{absentCount}</strong>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setConfirmOpen(false)} className="px-3.5 py-2 border border-[#262B36] text-[#9CA3AF] rounded-[6px]">
              Review Roster
            </button>
            <button type="button" onClick={submitAttendance} className="px-4 py-2 bg-[#10B981] text-[#0F1115] font-semibold rounded-[6px]">
              Confirm &amp; Save
            </button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Correct Submitted Attendance"
        subtitle={editTarget ? `Student: ${editTarget.studentName}` : undefined}
      >
        <form onSubmit={submitCorrection} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-[#9CA3AF] mb-1">Updated Status</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as 'present' | 'absent')}
              className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
            >
              <option value="present">Present</option>
              <option value="absent">Absent</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#9CA3AF] mb-1">Audit Reason (Required)</label>
            <textarea
              required
              minLength={4}
              rows={3}
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="e.g. Approved medical leave certificate verified by department."
              className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditTarget(null)} className="px-3.5 py-2 border border-[#262B36] text-[#9CA3AF] rounded-[6px]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 bg-[#10B981] text-[#0F1115] font-semibold rounded-[6px]">
              Save Audited Correction
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
