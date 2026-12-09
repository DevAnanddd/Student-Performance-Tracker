import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, type InstitutionConfig } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';

interface NotificationRow {
  id: string;
  category: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export const NotificationsPage: React.FC = () => {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: NotificationRow[] }>('/api/notifications');
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  const visible = items.filter((n) => (filter === 'unread' ? n.is_read === 0 : true));

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
            Alerts &amp; Activity Feed
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">Notification Center</h1>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <div className="inline-flex border border-[#262B36] bg-[#0F1115] p-0.5 rounded-full">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-full ${filter === 'all' ? 'bg-[#10B981] text-[#0F1115] font-semibold' : 'text-[#9CA3AF]'}`}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1 rounded-full ${filter === 'unread' ? 'bg-[#10B981] text-[#0F1115] font-semibold' : 'text-[#9CA3AF]'}`}
            >
              Unread ({items.filter((i) => i.is_read === 0).length})
            </button>
          </div>
          <button
            type="button"
            onClick={markAllRead}
            className="px-3 py-1.5 border border-[#262B36] bg-[#0F1115] hover:bg-[#1D212A] text-[#F3F4F6] rounded-[8px]"
          >
            Mark All Read
          </button>
        </div>
      </section>

      <section className="acad-card divide-y divide-[#262B36]">
        {!loading &&
          visible.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 ${
                n.is_read === 0 ? 'bg-[#1D212A]/45' : ''
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={n.category.replace('_', ' ')}
                    tone={n.severity === 'critical' ? 'rose' : n.severity === 'warning' ? 'amber' : 'emerald'}
                  />
                  <span className="font-mono-num text-[11px] text-[#9CA3AF]">
                    {new Date(n.created_at).toLocaleString()}
                  </span>
                </div>
                <h2 className="font-semibold text-sm text-[#F3F4F6] mt-1.5">{n.title}</h2>
                <p className="text-xs text-[#9CA3AF] mt-1">{n.message}</p>
              </div>
              {n.is_read === 0 && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  className="text-xs text-[#10B981] hover:underline shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        {!loading && visible.length === 0 && (
          <div className="p-8 text-center text-xs text-[#9CA3AF]">No notifications to display.</div>
        )}
      </section>
    </div>
  );
};

interface AuditLogRow {
  id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  old_value: string | null;
  new_value: string | null;
  reason: string | null;
  created_at: string;
}

export const PoliciesAuditPage: React.FC = () => {
  const { config, refreshMeta } = useAuth();
  const [form, setForm] = useState<InstitutionConfig | null>(config);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (config) setForm(config);
  }, [config]);

  useEffect(() => {
    apiFetch<{ items: AuditLogRow[] }>('/api/audit-logs').then((r) => setLogs(r.items));
  }, []);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSavedMsg('');
    await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(form) });
    await refreshMeta();
    const res = await apiFetch<{ items: AuditLogRow[] }>('/api/audit-logs');
    setLogs(res.items);
    setSavedMsg('Institutional threshold and grading configuration updated.');
  };

  return (
    <div className="space-y-5">
      <section className="acad-card p-5 sm:p-6">
        <div className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-[#10B981]">
          Governance &amp; Compliance
        </div>
        <h1 className="font-display text-2xl font-bold text-[#F3F4F6] mt-1">
          Institutional Policies &amp; Audit Trail
        </h1>
      </section>

      {form && (
        <section className="acad-card p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-3 border-b border-[#262B36]">
            Configurable Attendance &amp; Grading Rules
          </h2>
          {savedMsg && (
            <div className="mt-3 p-3 bg-[#10B981]/10 border border-[#10B981]/30 text-xs text-[#34D399] rounded-[6px]">
              {savedMsg}
            </div>
          )}

          <form onSubmit={saveConfig} className="mt-4 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#9CA3AF] mb-1">Institution Name</label>
                <input
                  value={form.institutionName}
                  onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                  className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Attendance Cutoff (%)</label>
                <input
                  type="number"
                  min={50}
                  max={95}
                  value={form.attendanceThreshold}
                  onChange={(e) => setForm({ ...form, attendanceThreshold: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-[#9CA3AF] mb-1">Passing Percentage (%)</label>
                <input
                  type="number"
                  min={25}
                  max={70}
                  value={form.defaultPassingPercentage}
                  onChange={(e) => setForm({ ...form, defaultPassingPercentage: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] font-mono-num"
                />
              </div>
            </div>

            <div>
              <div className="font-medium text-[#9CA3AF] mb-2">Grade Boundaries</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {form.gradeScale.map((g, idx) => (
                  <div key={g.grade} className="p-2.5 bg-[#0F1115] border border-[#262B36] rounded-[8px]">
                    <div className="font-mono-num font-bold text-[#10B981]">{g.grade}</div>
                    <label className="block text-[10px] text-[#9CA3AF] mt-1">Min %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={g.minPercentage}
                      onChange={(e) => {
                        const copy = [...form.gradeScale];
                        copy[idx] = { ...copy[idx], minPercentage: Number(e.target.value) };
                        setForm({ ...form, gradeScale: copy });
                      }}
                      className="w-full mt-0.5 px-2 py-1 bg-[#171A21] border border-[#262B36] text-[#F3F4F6] rounded-[4px] font-mono-num"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 bg-[#10B981] text-[#0F1115] font-semibold rounded-[8px]"
              >
                Save Policy Configuration
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="acad-card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] pb-3 border-b border-[#262B36]">
          Immutable Audit Log
        </h2>
        <div className="table-wrapper mt-3">
          <table className="text-xs">
            <thead>
              <tr className="text-left text-[#9CA3AF]">
                <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                <th className="py-2.5 px-3 font-semibold">Actor</th>
                <th className="py-2.5 px-3 font-semibold">Action</th>
                <th className="py-2.5 px-3 font-semibold">Entity</th>
                <th className="py-2.5 px-3 font-semibold">Details / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262B36]">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-[#1D212A]">
                  <td className="py-2.5 px-3 font-mono-num text-[#9CA3AF] whitespace-nowrap">
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="font-medium text-[#F3F4F6]">{l.actor_name}</span>{' '}
                    <span className="text-[11px] uppercase text-[#9CA3AF]">({l.actor_role})</span>
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-[#10B981]">{l.action}</td>
                  <td className="py-2.5 px-3 font-mono-num text-[#9CA3AF]">
                    {l.entity_type} · {l.entity_id.slice(0, 14)}
                  </td>
                  <td className="py-2.5 px-3 text-[#9CA3AF] max-w-md truncate">{l.reason || l.new_value || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
