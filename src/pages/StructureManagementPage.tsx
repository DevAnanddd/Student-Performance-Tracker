import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { ModalDialog } from '../components/ModalDialog';

interface StructurePayload {
  departments: Array<{ id: string; code: string; name: string; head_name: string; course_count: number; student_count: number; faculty_count: number }>;
  courses: Array<{ id: string; code: string; name: string; department_code: string; duration_semesters: number; subject_count: number; student_count: number }>;
  subjects: Array<{ id: string; code: string; name: string; course_code: string; department_code: string; semester_number: number; credits: number; planned_classes: number; assigned_faculty: string | null; conducted_classes: number }>;
  sections: Array<{ id: string; name: string; semester_label: string; course_code: string; department_code: string; capacity: number; enrolled_students: number }>;
  semesters: Array<{ id: string; course_code: string; semester_number: number; label: string; session_name: string }>;
  sessions: Array<{ id: string; name: string; start_date: string; end_date: string; is_current: number }>;
}

export const StructureManagementPage: React.FC = () => {
  const { user, refreshMeta } = useAuth();
  const [tab, setTab] = useState<'departments' | 'courses' | 'subjects' | 'sections' | 'sessions'>('subjects');
  const [data, setData] = useState<StructurePayload | null>(null);
  const [modalType, setModalType] = useState<'dept' | 'course' | 'subject' | 'section' | 'session' | null>(null);
  const [errMsg, setErrMsg] = useState('');

  const [deptForm, setDeptForm] = useState({ code: '', name: '', headName: '' });
  const [courseForm, setCourseForm] = useState({ departmentId: '', code: '', name: '', durationSemesters: 8 });
  const [subForm, setSubForm] = useState({ courseId: '', departmentId: '', semesterNumber: 3, code: '', name: '', credits: 4, plannedClasses: 40 });
  const [secForm, setSecForm] = useState({ semesterId: '', departmentId: '', name: '', capacity: 60 });
  const [sessForm, setSessForm] = useState({ name: '', startDate: '2027-01-10', endDate: '2027-05-30', isCurrent: false });

  const load = async () => {
    const res = await apiFetch<StructurePayload>('/api/academics/structure');
    setData(res);
  };

  useEffect(() => {
    load();
  }, []);

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    try {
      if (modalType === 'dept') {
        await apiFetch('/api/academics/departments', { method: 'POST', body: JSON.stringify(deptForm) });
      } else if (modalType === 'course') {
        await apiFetch('/api/academics/courses', { method: 'POST', body: JSON.stringify(courseForm) });
      } else if (modalType === 'subject') {
        await apiFetch('/api/academics/subjects', { method: 'POST', body: JSON.stringify(subForm) });
      } else if (modalType === 'section') {
        await apiFetch('/api/academics/sections', { method: 'POST', body: JSON.stringify(secForm) });
      } else if (modalType === 'session') {
        await apiFetch('/api/academics/sessions', { method: 'POST', body: JSON.stringify(sessForm) });
      }
      setModalType(null);
      await load();
      await refreshMeta();
    } catch (err) {
      setErrMsg((err as Error).message);
    }
  };

  if (!data) return <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading institutional structure...</div>;

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            Curriculum &amp; Academic Architecture
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">
            Classes, Subjects &amp; Academic Structure
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Departments, degree courses, credit-bearing subjects, sections, and academic terms.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="inline-flex border border-[#262B36] bg-[#0F1115] p-1 rounded-full text-xs">
            {(['subjects', 'departments', 'courses', 'sections', 'sessions'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3 py-1 rounded-full capitalize ${
                  tab === t ? 'bg-[#10B981] text-[#0F1115] font-semibold' : 'text-[#9CA3AF]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                setErrMsg('');
                setModalType(
                  tab === 'departments'
                    ? 'dept'
                    : tab === 'courses'
                    ? 'course'
                    : tab === 'sections'
                    ? 'section'
                    : tab === 'sessions'
                    ? 'session'
                    : 'subject'
                );
              }}
              className="px-3.5 py-1.5 bg-[#10B981] text-[#0F1115] text-xs font-semibold rounded-[8px]"
            >
              Add {tab.slice(0, -1)}
            </button>
          )}
        </div>
      </section>

      {tab === 'subjects' && (
        <section className="acad-card overflow-hidden">
          <div className="table-wrapper">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF] border-b border-[#262B36]">
                  <th className="py-3 px-4 font-semibold">Code</th>
                  <th className="py-3 px-3 font-semibold">Subject Name</th>
                  <th className="py-3 px-3 font-semibold">Course / Dept</th>
                  <th className="py-3 px-3 font-semibold text-right">Semester</th>
                  <th className="py-3 px-3 font-semibold text-right">Credits</th>
                  <th className="py-3 px-3 font-semibold text-right">Classes (Cond./Plan)</th>
                  <th className="py-3 px-4 font-semibold">Assigned Faculty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {data.subjects.map((sb) => (
                  <tr key={sb.id} className="hover:bg-[#1D212A]">
                    <td className="py-2.5 px-4 font-mono-num font-semibold text-[#10B981]">{sb.code}</td>
                    <td className="py-2.5 px-3 font-medium text-[#F3F4F6]">{sb.name}</td>
                    <td className="py-2.5 px-3 text-[#9CA3AF] font-mono-num">
                      {sb.course_code} · {sb.department_code}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">Sem {sb.semester_number}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{sb.credits}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {sb.conducted_classes} / {sb.planned_classes}
                    </td>
                    <td className="py-2.5 px-4 text-[#9CA3AF]">{sb.assigned_faculty || 'Unassigned'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'departments' && (
        <section className="acad-card overflow-hidden">
          <div className="table-wrapper">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF] border-b border-[#262B36]">
                  <th className="py-3 px-4 font-semibold">Code</th>
                  <th className="py-3 px-3 font-semibold">Department Name</th>
                  <th className="py-3 px-3 font-semibold">Head of Department</th>
                  <th className="py-3 px-3 font-semibold text-right">Courses</th>
                  <th className="py-3 px-3 font-semibold text-right">Faculty</th>
                  <th className="py-3 px-4 font-semibold text-right">Students</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {data.departments.map((d) => (
                  <tr key={d.id} className="hover:bg-[#1D212A]">
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#10B981]">{d.code}</td>
                    <td className="py-3 px-3 font-medium">{d.name}</td>
                    <td className="py-3 px-3 text-[#9CA3AF]">{d.head_name || '—'}</td>
                    <td className="py-3 px-3 text-right font-mono-num">{d.course_count}</td>
                    <td className="py-3 px-3 text-right font-mono-num">{d.faculty_count}</td>
                    <td className="py-3 px-4 text-right font-mono-num">{d.student_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'courses' && (
        <section className="acad-card overflow-hidden">
          <div className="table-wrapper">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF] border-b border-[#262B36]">
                  <th className="py-3 px-4 font-semibold">Code</th>
                  <th className="py-3 px-3 font-semibold">Course Title</th>
                  <th className="py-3 px-3 font-semibold">Department</th>
                  <th className="py-3 px-3 font-semibold text-right">Duration (Sem)</th>
                  <th className="py-3 px-3 font-semibold text-right">Subjects</th>
                  <th className="py-3 px-4 font-semibold text-right">Enrolled Students</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {data.courses.map((c) => (
                  <tr key={c.id} className="hover:bg-[#1D212A]">
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#10B981]">{c.code}</td>
                    <td className="py-3 px-3 font-medium">{c.name}</td>
                    <td className="py-3 px-3 font-mono-num">{c.department_code}</td>
                    <td className="py-3 px-3 text-right font-mono-num">{c.duration_semesters}</td>
                    <td className="py-3 px-3 text-right font-mono-num">{c.subject_count}</td>
                    <td className="py-3 px-4 text-right font-mono-num">{c.student_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'sections' && (
        <section className="acad-card overflow-hidden">
          <div className="table-wrapper">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF] border-b border-[#262B36]">
                  <th className="py-3 px-4 font-semibold">Section</th>
                  <th className="py-3 px-3 font-semibold">Course</th>
                  <th className="py-3 px-3 font-semibold">Semester</th>
                  <th className="py-3 px-3 font-semibold">Department</th>
                  <th className="py-3 px-4 font-semibold text-right">Enrolled / Capacity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {data.sections.map((sec) => (
                  <tr key={sec.id} className="hover:bg-[#1D212A]">
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#F3F4F6]">{sec.name}</td>
                    <td className="py-3 px-3 font-mono-num">{sec.course_code}</td>
                    <td className="py-3 px-3">{sec.semester_label}</td>
                    <td className="py-3 px-3 font-mono-num">{sec.department_code}</td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      {sec.enrolled_students} / {sec.capacity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'sessions' && (
        <section className="acad-card overflow-hidden">
          <div className="table-wrapper">
            <table className="text-xs">
              <thead>
                <tr className="text-left text-[#9CA3AF] border-b border-[#262B36]">
                  <th className="py-3 px-4 font-semibold">Academic Session</th>
                  <th className="py-3 px-3 font-semibold">Start Date</th>
                  <th className="py-3 px-3 font-semibold">End Date</th>
                  <th className="py-3 px-4 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262B36]">
                {data.sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-[#1D212A]">
                    <td className="py-3 px-4 font-medium">{s.name}</td>
                    <td className="py-3 px-3 font-mono-num">{s.start_date}</td>
                    <td className="py-3 px-3 font-mono-num">{s.end_date}</td>
                    <td className="py-3 px-4 text-right">
                      <StatusBadge label={s.is_current === 1 ? 'Active' : 'Archived'} tone={s.is_current === 1 ? 'emerald' : 'neutral'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ModalDialog open={Boolean(modalType)} onClose={() => setModalType(null)} title={`Create ${modalType || ''}`}>
        <form onSubmit={submitForm} className="space-y-3 text-xs">
          {errMsg && <div className="p-2 bg-[#F43F5E]/10 text-[#FB7185] rounded-[6px]">{errMsg}</div>}
          {modalType === 'dept' && (
            <>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Code</label>
                <input required value={deptForm.code} onChange={(e) => setDeptForm((f) => ({ ...f, code: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
              </div>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Department Name</label>
                <input required value={deptForm.name} onChange={(e) => setDeptForm((f) => ({ ...f, name: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
              </div>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Head Name</label>
                <input value={deptForm.headName} onChange={(e) => setDeptForm((f) => ({ ...f, headName: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
              </div>
            </>
          )}
          {modalType === 'course' && (
            <>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Department</label>
                <select required value={courseForm.departmentId} onChange={(e) => setCourseForm((f) => ({ ...f, departmentId: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]">
                  <option value="">Select...</option>
                  {data.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Course Code</label>
                <input required value={courseForm.code} onChange={(e) => setCourseForm((f) => ({ ...f, code: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
              </div>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Course Name</label>
                <input required value={courseForm.name} onChange={(e) => setCourseForm((f) => ({ ...f, name: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
              </div>
            </>
          )}
          {modalType === 'subject' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">Department</label>
                  <select required value={subForm.departmentId} onChange={(e) => setSubForm((f) => ({ ...f, departmentId: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]">
                    <option value="">Select...</option>
                    {data.departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">Course</label>
                  <select required value={subForm.courseId} onChange={(e) => setSubForm((f) => ({ ...f, courseId: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]">
                    <option value="">Select...</option>
                    {data.courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">Subject Code</label>
                  <input required value={subForm.code} onChange={(e) => setSubForm((f) => ({ ...f, code: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
                </div>
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">Subject Name</label>
                  <input required value={subForm.name} onChange={(e) => setSubForm((f) => ({ ...f, name: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">Semester</label>
                  <input type="number" min={1} max={10} value={subForm.semesterNumber} onChange={(e) => setSubForm((f) => ({ ...f, semesterNumber: Number(e.target.value) }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
                </div>
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">Credits</label>
                  <input type="number" min={1} max={6} value={subForm.credits} onChange={(e) => setSubForm((f) => ({ ...f, credits: Number(e.target.value) }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
                </div>
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">Planned Classes</label>
                  <input type="number" min={10} value={subForm.plannedClasses} onChange={(e) => setSubForm((f) => ({ ...f, plannedClasses: Number(e.target.value) }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
                </div>
              </div>
            </>
          )}
          {modalType === 'section' && (
            <>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Department</label>
                <select required value={secForm.departmentId} onChange={(e) => setSecForm((f) => ({ ...f, departmentId: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]">
                  <option value="">Select...</option>
                  {data.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Semester</label>
                <select required value={secForm.semesterId} onChange={(e) => setSecForm((f) => ({ ...f, semesterId: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]">
                  <option value="">Select...</option>
                  {data.semesters.map((sm) => <option key={sm.id} value={sm.id}>{sm.course_code} — {sm.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Section Name</label>
                <input required placeholder="CSE 3C" value={secForm.name} onChange={(e) => setSecForm((f) => ({ ...f, name: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
              </div>
            </>
          )}
          {modalType === 'session' && (
            <>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Session Label</label>
                <input required placeholder="2026-27 (Even)" value={sessForm.name} onChange={(e) => setSessForm((f) => ({ ...f, name: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">Start Date</label>
                  <input type="date" required value={sessForm.startDate} onChange={(e) => setSessForm((f) => ({ ...f, startDate: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
                </div>
                <div>
                  <label className="block font-medium text-[#9CA3AF] mb-1">End Date</label>
                  <input type="date" required value={sessForm.endDate} onChange={(e) => setSessForm((f) => ({ ...f, endDate: e.target.value }))} className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]" />
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#262B36]">
            <button type="button" onClick={() => setModalType(null)} className="px-3.5 py-2 border border-[#262B36] text-[#9CA3AF] rounded-[6px]">Cancel</button>
            <button type="submit" className="px-4 py-2 bg-[#10B981] text-[#0F1115] font-semibold rounded-[6px]">Create</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
