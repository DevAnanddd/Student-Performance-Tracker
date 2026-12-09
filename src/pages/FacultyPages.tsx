import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, getInitials } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { ModalDialog } from '../components/ModalDialog';

interface FacultyItem {
  id: string;
  user_id: string;
  faculty_code: string;
  department_id: string;
  designation: string;
  specialization: string;
  full_name: string;
  email: string;
  isActive: boolean;
  canAccessAllClasses: boolean;
  department_code: string;
  department_name: string;
  classes_conducted: number;
  assignments: Array<{
    id: string;
    subject_id: string;
    section_id: string;
    subject_code: string;
    subject_name: string;
    section_name: string;
  }>;
}

export const FacultyDirectoryPage: React.FC = () => {
  const { user, meta } = useAuth();
  const [items, setItems] = useState<FacultyItem[]>([]);
  const [deptFilter, setDeptFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<FacultyItem | null>(null);
  const [assignForm, setAssignForm] = useState({ subjectId: '', sectionId: '' });
  const [newFaculty, setNewFaculty] = useState({
    fullName: '',
    email: '',
    facultyCode: '',
    departmentId: '',
    designation: 'Assistant Professor',
    specialization: '',
  });
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: FacultyItem[] }>('/api/faculty');
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = items.filter((f) => {
    if (deptFilter && f.department_id !== deptFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        f.full_name.toLowerCase().includes(q) ||
        f.faculty_code.toLowerCase().includes(q) ||
        f.email.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    try {
      await apiFetch('/api/faculty', { method: 'POST', body: JSON.stringify(newFaculty) });
      setAddOpen(false);
      setNewFaculty({
        fullName: '',
        email: '',
        facultyCode: '',
        departmentId: '',
        designation: 'Assistant Professor',
        specialization: '',
      });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    setMsg('');
    try {
      await apiFetch('/api/faculty/assignments', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: assignTarget.id,
          subjectId: assignForm.subjectId,
          sectionId: assignForm.sectionId,
        }),
      });
      setAssignOpen(false);
      setAssignForm({ subjectId: '', sectionId: '' });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const handleRemoveAssignment = async (assignmentId: string) => {
    await apiFetch(`/api/faculty/assignments/${assignmentId}`, { method: 'DELETE' });
    load();
  };

  const toggleAllClassesPermission = async (f: FacultyItem) => {
    await apiFetch(`/api/users/${f.user_id}/permissions`, {
      method: 'PATCH',
      body: JSON.stringify({ canAccessAllClasses: !f.canAccessAllClasses }),
    });
    load();
  };

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            Academic Personnel
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">
            Faculty Directory <span className="font-mono-num text-[#9CA3AF]">({filtered.length})</span>
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Teaching staff, assigned subjects &amp; sections, conducted sessions, and permissions.
          </p>
        </div>

        {user?.role === 'admin' && (
          <button
            type="button"
            onClick={() => {
              setMsg('');
              setAddOpen(true);
            }}
            className="px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-[#0F1115] text-xs font-semibold rounded-[8px]"
          >
            Add Faculty Member
          </button>
        )}
      </section>

      <section className="acad-card p-4 flex flex-col sm:flex-row gap-3 text-xs">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search faculty name, ID, or email..."
          className="flex-1 px-3 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
        />
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="sm:w-64 px-3 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
        >
          <option value="">All Departments</option>
          {meta?.departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>
      </section>

      <section className="acad-card overflow-hidden">
        <div className="table-wrapper">
          <table className="text-xs">
            <thead>
              <tr className="text-left text-[#9CA3AF] border-b border-[#262B36]">
                <th className="py-3 px-4 font-semibold">Faculty Member</th>
                <th className="py-3 px-3 font-semibold">ID &amp; Dept</th>
                <th className="py-3 px-3 font-semibold">Assigned Subjects &amp; Sections</th>
                <th className="py-3 px-3 font-semibold text-right">Conducted</th>
                {user?.role === 'admin' && <th className="py-3 px-3 font-semibold">Cross-Class Access</th>}
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262B36]">
              {!loading &&
                filtered.map((f) => (
                  <tr key={f.id} className="hover:bg-[#1D212A] align-top">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#34D399] flex items-center justify-center text-[11px] font-mono-num font-bold shrink-0">
                          {getInitials(f.full_name)}
                        </div>
                        <div>
                          <Link
                            to={`/faculty/${f.id}`}
                            className="font-semibold text-[#F3F4F6] hover:text-[#10B981] hover:underline"
                          >
                            {f.full_name}
                          </Link>
                          <div className="text-[11px] text-[#9CA3AF]">{f.designation}</div>
                          <div className="text-[11px] text-[#6B7280]">{f.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono-num font-medium text-[#F3F4F6]">{f.faculty_code}</div>
                      <div className="text-[11px] text-[#9CA3AF] font-mono-num">{f.department_code}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1.5">
                        {f.assignments.map((a) => (
                          <span
                            key={a.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0F1115] border border-[#262B36] rounded-[6px] font-mono-num text-[11px] text-[#F3F4F6]"
                          >
                            {a.subject_code} ({a.section_name})
                            {user?.role === 'admin' && (
                              <button
                                type="button"
                                onClick={() => handleRemoveAssignment(a.id)}
                                title="Remove assignment"
                                className="text-[#FB7185] hover:font-bold ml-0.5"
                              >
                                ×
                              </button>
                            )}
                          </span>
                        ))}
                        {f.assignments.length === 0 && <span className="text-[#6B7280]">No classes assigned</span>}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold">{f.classes_conducted}</td>
                    {user?.role === 'admin' && (
                      <td className="py-3 px-3">
                        <button type="button" onClick={() => toggleAllClassesPermission(f)}>
                          <StatusBadge
                            label={f.canAccessAllClasses ? 'All Classes' : 'Assigned Only'}
                            tone={f.canAccessAllClasses ? 'emerald' : 'neutral'}
                          />
                        </button>
                      </td>
                    )}
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                      <Link to={`/faculty/${f.id}`} className="text-[#10B981] hover:underline font-medium">
                        Profile
                      </Link>
                      {user?.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMsg('');
                            setAssignTarget(f);
                            setAssignOpen(true);
                          }}
                          className="text-[#F3F4F6] hover:underline font-medium"
                        >
                          Assign
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <ModalDialog open={addOpen} onClose={() => setAddOpen(false)} title="Add Faculty Member">
        <form onSubmit={handleCreateFaculty} className="space-y-3 text-xs">
          {msg && <div className="p-2 bg-[#F43F5E]/10 text-[#FB7185] rounded-[6px]">{msg}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Full Name</label>
              <input
                required
                value={newFaculty.fullName}
                onChange={(e) => setNewFaculty((f) => ({ ...f, fullName: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Faculty ID</label>
              <input
                required
                placeholder="FAC-115"
                value={newFaculty.facultyCode}
                onChange={(e) => setNewFaculty((f) => ({ ...f, facultyCode: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Institutional Email</label>
              <input
                type="email"
                required
                value={newFaculty.email}
                onChange={(e) => setNewFaculty((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Department</label>
              <select
                required
                value={newFaculty.departmentId}
                onChange={(e) => setNewFaculty((f) => ({ ...f, departmentId: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              >
                <option value="">Select...</option>
                {meta?.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Designation</label>
              <input
                required
                value={newFaculty.designation}
                onChange={(e) => setNewFaculty((f) => ({ ...f, designation: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#9CA3AF] mb-1">Specialization</label>
              <input
                value={newFaculty.specialization}
                onChange={(e) => setNewFaculty((f) => ({ ...f, specialization: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#262B36]">
            <button type="button" onClick={() => setAddOpen(false)} className="px-3 py-2 border border-[#262B36] text-[#9CA3AF] rounded-[6px]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 bg-[#10B981] text-[#0F1115] font-semibold rounded-[6px]">
              Create Faculty
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title={`Assign Class to ${assignTarget?.full_name || ''}`}
      >
        <form onSubmit={handleAddAssignment} className="space-y-3 text-xs">
          {msg && <div className="p-2 bg-[#F43F5E]/10 text-[#FB7185] rounded-[6px]">{msg}</div>}
          <div>
            <label className="block font-medium text-[#9CA3AF] mb-1">Subject</label>
            <select
              required
              value={assignForm.subjectId}
              onChange={(e) => setAssignForm((a) => ({ ...a, subjectId: e.target.value }))}
              className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
            >
              <option value="">Select subject...</option>
              {meta?.subjects.map((sb) => (
                <option key={sb.id} value={sb.id}>
                  {sb.code} — {sb.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#9CA3AF] mb-1">Section</label>
            <select
              required
              value={assignForm.sectionId}
              onChange={(e) => setAssignForm((a) => ({ ...a, sectionId: e.target.value }))}
              className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px]"
            >
              <option value="">Select section...</option>
              {meta?.sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#262B36]">
            <button type="button" onClick={() => setAssignOpen(false)} className="px-3 py-2 border border-[#262B36] text-[#9CA3AF] rounded-[6px]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 bg-[#10B981] text-[#0F1115] font-semibold rounded-[6px]">
              Assign Responsibility
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

export const FacultyProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{
    teacher: {
      full_name: string;
      faculty_code: string;
      email: string;
      department_name: string;
      designation: string;
      specialization: string;
    };
    assignedClasses: Array<{
      assignment_id: string;
      subject_code: string;
      subject_name: string;
      section_name: string;
      course_name: string;
      semester_label: string;
      classes_conducted: number;
      avg_attendance: number | null;
      avg_score: number | null;
    }>;
    recentActivity: Array<{
      id: string;
      session_date: string;
      slot_label: string;
      topic: string | null;
      subject_code: string;
      section_name: string;
      present_count: number;
      total_count: number;
    }>;
  } | null>(null);

  useEffect(() => {
    if (!id) return;
    apiFetch<typeof data>(`/api/faculty/${id}`).then(setData);
  }, [id]);

  if (!data) return <div className="acad-card p-8 text-sm text-[#9CA3AF]">Loading faculty profile...</div>;

  return (
    <div className="space-y-5">
      <div className="text-xs text-[#9CA3AF]">
        <Link to="/faculty" className="text-[#10B981] hover:underline">
          Faculty Directory
        </Link>{' '}
        / <span className="font-mono-num text-[#F3F4F6]">{data.teacher.faculty_code}</span>
      </div>

      <section className="acad-card p-6 flex items-start gap-4">
        <div className="w-14 h-14 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#34D399] flex items-center justify-center text-lg font-mono-num font-bold shrink-0">
          {getInitials(data.teacher.full_name)}
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6]">{data.teacher.full_name}</h1>
          <div className="text-xs text-[#9CA3AF] mt-1">
            {data.teacher.designation} · {data.teacher.department_name} ·{' '}
            <span className="font-mono-num text-[#10B981]">{data.teacher.faculty_code}</span>
          </div>
          <div className="text-xs text-[#9CA3AF] mt-1">
            Specialization: {data.teacher.specialization || 'General'} · {data.teacher.email}
          </div>
        </div>
      </section>

      <section className="acad-card p-6">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-3 border-b border-[#262B36]">
          Assigned Courses &amp; Class-Wise Performance
        </h2>
        <div className="table-wrapper mt-3">
          <table className="text-xs">
            <thead>
              <tr className="text-left text-[#9CA3AF]">
                <th className="py-2.5 px-3 font-semibold">Subject</th>
                <th className="py-2.5 px-3 font-semibold">Section</th>
                <th className="py-2.5 px-3 font-semibold">Program</th>
                <th className="py-2.5 px-3 font-semibold text-right">Conducted</th>
                <th className="py-2.5 px-3 font-semibold text-right">Avg Attendance</th>
                <th className="py-2.5 px-3 font-semibold text-right">Subject Avg Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262B36]">
              {data.assignedClasses.map((c) => (
                <tr key={c.assignment_id} className="hover:bg-[#1D212A]">
                  <td className="py-2.5 px-3">
                    <span className="font-mono-num font-semibold text-[#10B981] mr-1.5">{c.subject_code}</span>
                    {c.subject_name}
                  </td>
                  <td className="py-2.5 px-3 font-mono-num">{c.section_name}</td>
                  <td className="py-2.5 px-3 text-[#9CA3AF]">
                    {c.course_name} ({c.semester_label})
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">{c.classes_conducted}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    {c.avg_attendance !== null ? `${c.avg_attendance}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    {c.avg_score !== null ? `${c.avg_score}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="acad-card p-6">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-3 border-b border-[#262B36]">
          Recent Attendance Activity
        </h2>
        <div className="mt-3 divide-y divide-[#262B36] text-xs">
          {data.recentActivity.map((act) => (
            <div key={act.id} className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <span className="font-mono-num text-[#10B981] font-semibold mr-2">{act.subject_code}</span>
                <span className="font-medium font-mono-num">{act.section_name}</span> · {act.topic || 'Scheduled lecture'}
                <div className="text-[#9CA3AF] font-mono-num mt-0.5">
                  {act.session_date} ({act.slot_label})
                </div>
              </div>
              <StatusBadge label={`${act.present_count}/${act.total_count} present`} tone="emerald" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
