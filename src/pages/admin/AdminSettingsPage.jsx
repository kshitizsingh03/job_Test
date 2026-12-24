import {useSteps} from '../../useSteps.js';
import React, { useEffect, useState, useCallback } from 'react';
import { Download, Shield, UserPlus, Trash2, AlertCircle, Loader2, History } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { apiFetch } from '../../services/apiClient.js';

export default function AdminSettingsPage() {
  const { authUser } = useApp();
  const isSuperAdmin = authUser?.role === 'super_admin';

  const {params,change}=useSteps();
  const tab=params.get('section')||'data';
  const setTab=section=>change({section}); // 'data' | 'admins'
  const [students, setStudents] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const stuData = await apiFetch('/api/admin/students');
      setStudents(stuData.students || []);

      if (isSuperAdmin) {
        const [admData, logData] = await Promise.all([
          apiFetch('/api/admin/admins'),
          apiFetch('/api/admin/audit-logs'),
        ]);
        setAdmins(admData.admins || []);
        setAuditLogs(logData.logs || []);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiFetch('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({ email: newAdminEmail }),
      });
      setNewAdminEmail('');
      setSuccessMsg(
        `Added ${res.admin.email} as admin. They can now sign in with Google at /admin/login.`
      );
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to add admin.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAdmin = async (id) => {
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiFetch(`/api/admin/admins/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setSuccessMsg(`Removed admin access for ${res.removedEmail} and revoked active sessions.`);
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to remove admin.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Settings &amp; Data Export</h1>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            Export student placement records{isSuperAdmin ? ' & manage admins' : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] p-1 rounded-[8px]">
          <button
            type="button"
            onClick={() => setTab('data')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
              tab === 'data' ? 'bg-[#0A66C2] text-white' : 'text-[#65676B]'
            }`}
          >
            Student Data &amp; CSV
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setTab('admins')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
                tab === 'admins' ? 'bg-[#0A66C2] text-white' : 'text-[#65676B]'
              }`}
            >
              Admins &amp; Audit Log
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-[8px] bg-[#057642]/10 border border-[#057642]/30 text-xs text-[#057642]">
          {successMsg}
        </div>
      )}

      {tab === 'data' && (
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">
              All Student Records ({students.length})
            </span>
            <a
              href="/api/admin/students/export"
              download="jobready-students.csv"
              className="px-3.5 py-1.5 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </a>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F8FAFC] dark:bg-[#16191D] text-[#65676B] border-b border-[#E2E8F0] dark:border-[#2D3238]">
                <tr>
                  <th className="px-4 py-2">Name</th>
                  <th className="px-4 py-2">Email</th>
                  <th className="px-4 py-2">Batch</th>
                  <th className="px-4 py-2">ATS</th>
                  <th className="px-4 py-2">Career Aim</th>
                  <th className="px-4 py-2">Test</th>
                  <th className="px-4 py-2">Applied</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-[#65676B]">
                      <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                      Loading...
                    </td>
                  </tr>
                ) : (
                  students.map((st) => (
                    <tr key={st.id}>
                      <td className="px-4 py-2 font-medium">{st.name}<small className="block text-xs text-slate-500">{st.planName}</small></td>
                      <td className="px-4 py-2">{st.email}</td>
                      <td className="px-4 py-2">{st.batch}</td>
                      <td className="px-4 py-2">{st.atsScore ?? '—'}</td>
                      <td className="px-4 py-2">{st.careerAim || '—'}</td>
                      <td className="px-4 py-2">
                        {typeof st.testScore === 'number' ? `${st.testScore}%` : '—'}
                      </td>
                      <td className="px-4 py-2">{st.jobsApplied}</td>
                      <td className="px-4 py-2">{st.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'admins' && isSuperAdmin && (
        <div className="space-y-5">
          {/* Add Admin by Google Email */}
          <form
            onSubmit={handleAddAdmin}
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0A66C2]" />
              <h2 className="text-sm font-semibold">Add Admin (Google Email)</h2>
            </div>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
              Enter a Google email. If a student account exists with this email it will be promoted to admin; otherwise an admin entry is created for Google Sign-In at /admin/login.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="teammate@gmail.com"
                className="flex-1 min-w-[220px] px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Adding...' : 'Add Admin'}
              </button>
            </div>
          </form>

          {/* Current Admins Table */}
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0A66C2]" />
              <span className="text-sm font-semibold">Current Admins ({admins.length})</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F8FAFC] dark:bg-[#16191D] text-[#65676B] border-b border-[#E2E8F0] dark:border-[#2D3238]">
                  <tr>
                    <th className="px-4 py-2">Name</th>
                    <th className="px-4 py-2">Email</th>
                    <th className="px-4 py-2">Role</th>
                    <th className="px-4 py-2">Added By</th>
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
                  {admins.map((adm) => (
                    <tr key={adm.id}>
                      <td className="px-4 py-2.5 font-semibold">{adm.name}</td>
                      <td className="px-4 py-2.5">{adm.email}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            adm.role === 'super_admin'
                              ? 'bg-[#0A66C2]/10 text-[#0A66C2]'
                              : 'bg-[#057642]/10 text-[#057642]'
                          }`}
                        >
                          {adm.role}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">{adm.addedBy}</td>
                      <td className="px-4 py-2.5 text-[#65676B]">
                        {new Date(adm.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {adm.role === 'super_admin' ? (
                          <span className="text-[11px] text-[#65676B]">Protected</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRemoveAdmin(adm.id)}
                            className="px-2.5 py-1 rounded-[6px] border border-[#B24020]/30 text-[#B24020] hover:bg-[#B24020]/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Log */}
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] flex items-center gap-2">
              <History className="w-4 h-4 text-[#0A66C2]" />
              <span className="text-sm font-semibold">Audit Log ({auditLogs.length})</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F8FAFC] dark:bg-[#16191D] text-[#65676B] border-b border-[#E2E8F0] dark:border-[#2D3238]">
                  <tr>
                    <th className="px-4 py-2">When</th>
                    <th className="px-4 py-2">Who</th>
                    <th className="px-4 py-2">Action</th>
                    <th className="px-4 py-2">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-[#65676B]">
                        No admin or job changes logged yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2 text-[#65676B]">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2">
                          {log.actorEmail} ({log.actorRole})
                        </td>
                        <td className="px-4 py-2 font-semibold">{log.action}</td>
                        <td className="px-4 py-2">{log.target}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
