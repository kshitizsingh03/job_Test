import React, { useEffect, useState, useCallback } from 'react';
import { Search, X, Loader2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

export default function AdminStudentsPage() {
  const [students, setStudents] = useState([]);
  const [batches, setBatches] = useState([{ id: 'b1', name: 'Batch 1 - Nov' }, { id: 'b2', name: 'Batch 2 - Dec' }]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [batch, setBatch] = useState('all');
  const [status, setStatus] = useState('all');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ search, batch, status }).toString();
      const [data, batchRes] = await Promise.all([
        apiFetch(`/api/admin/students?${qs}`),
        apiFetch('/api/admin/batches').catch(() => null),
      ]);
      setStudents(data.students || []);
      if (batchRes?.batches?.length) setBatches(batchRes.batches);
    } catch (err) {
      setError(err?.message || 'Failed to load students.');
    } finally {
      setLoading(false);
    }
  }, [search, batch, status]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const openStudentDetail = async (id) => {
    setDetailLoading(true);
    try {
      const data = await apiFetch(`/api/admin/students/${encodeURIComponent(id)}`);
      setSelectedStudent(data.student);
    } catch (err) {
      setError(err?.message || 'Failed to load student detail.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleBatchChange = async (studentId, nextBatch) => {
    try {
      await apiFetch(`/api/admin/students/${encodeURIComponent(studentId)}/batch`, {
        method: 'PUT',
        body: JSON.stringify({ batch: nextBatch }),
      });
      setSelectedStudent((prev) => (prev ? { ...prev, batch: nextBatch } : prev));
      await loadStudents();
    } catch (err) {
      setError(err?.message || 'Failed to update batch.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">Students Directory</h1>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            Inactive = no recorded activity in the last 7 days
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-6 relative">
          <Search className="w-4 h-4 text-[#65676B] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or career aim..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={batch}
            onChange={(e) => setBatch(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          >
            <option value="all">All Batches</option>
            {batches.map((b) => (
              <option key={b.id} value={b.name}>{b.name}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active (7d)</option>
            <option value="inactive">Inactive (&gt;7d)</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] dark:bg-[#16191D] text-[#65676B] dark:text-[#9AA0A6] border-b border-[#E2E8F0] dark:border-[#2D3238]">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Batch</th>
                <th className="px-4 py-2.5">Resume</th>
                <th className="px-4 py-2.5">ATS</th>
                <th className="px-4 py-2.5">Aim / Role</th>
                <th className="px-4 py-2.5">Readiness</th>
                <th className="px-4 py-2.5">Weekly %</th>
                <th className="px-4 py-2.5">Test Score</th>
                <th className="px-4 py-2.5">Applied</th>
                <th className="px-4 py-2.5">Last Active</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
              {loading ? (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center text-[#65676B]">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading students...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center text-[#65676B]">
                    No students match the current filter.
                  </td>
                </tr>
              ) : (
                students.map((st) => (
                  <tr
                    key={st.id}
                    onClick={() => openStudentDetail(st.id)}
                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#252A30] cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-semibold text-[#0A66C2]">{st.name}<small className="block text-xs text-slate-500">{st.planName}</small></td>
                    <td className="px-4 py-2.5">{st.email}</td>
                    <td className="px-4 py-2.5">{st.batch}</td>
                    <td className="px-4 py-2.5">{st.resumeStatus}</td>
                    <td className="px-4 py-2.5 font-semibold">
                      {typeof st.atsScore === 'number' ? `${st.atsScore}/100` : '—'}
                    </td>
                    <td className="px-4 py-2.5">{st.careerAim || '—'}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#0A66C2]">
                      {typeof st.readinessScore === 'number' ? `${st.readinessScore}/100` : '—'}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#057642]">
                      {typeof st.weeklyProgressPct === 'number' ? `${st.weeklyProgressPct}%` : '0%'}
                    </td>
                    <td className="px-4 py-2.5">
                      {typeof st.testScore === 'number' ? `${st.testScore}%` : '—'}
                    </td>
                    <td className="px-4 py-2.5">{st.jobsApplied}</td>
                    <td className="px-4 py-2.5 text-[#65676B]">
                      {new Date(st.lastActiveAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          st.status === 'active'
                            ? 'bg-[#057642]/10 text-[#057642]'
                            : 'bg-[#F3F5F8] dark:bg-[#252A30] text-[#65676B]'
                        }`}
                      >
                        {st.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Student Detail Drawer / Modal */}
      {(selectedStudent || detailLoading) && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold">
                  {detailLoading ? 'Loading student...' : selectedStudent.name}
                </h2>
                {selectedStudent && (
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <p className="text-xs text-[#65676B]">{selectedStudent.email}</p>
                    <select
                      value={selectedStudent.batch}
                      onChange={(e) => handleBatchChange(selectedStudent.id, e.target.value)}
                      className="px-2 py-0.5 text-[11px] rounded border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.name}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-1 text-[#65676B] hover:text-[#191919] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedStudent && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="p-2.5 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238]">
                    <div className="text-[#65676B]">ATS Score</div>
                    <div className="text-sm font-bold">{selectedStudent.atsScore ?? '—'}</div>
                  </div>
                  <div className="p-2.5 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238]">
                    <div className="text-[#65676B]">Career Aim</div>
                    <div className="text-sm font-bold">{selectedStudent.careerAim || '—'}</div>
                  </div>
                  <div className="p-2.5 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238]">
                    <div className="text-[#65676B]">Readiness (AI)</div>
                    <div className="text-sm font-bold text-[#0A66C2]">
                      {typeof selectedStudent.readinessScore === 'number'
                        ? `${selectedStudent.readinessScore}/100`
                        : '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238]">
                    <div className="text-[#65676B]">Weekly Progress</div>
                    <div className="text-sm font-bold text-[#057642]">
                      {selectedStudent.weeklyProgressPct ?? 0}%
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238]">
                    <div className="text-[#65676B]">Applications</div>
                    <div className="text-sm font-bold">{selectedStudent.applications?.length || 0}</div>
                  </div>
                  <div className="p-2.5 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238]">
                    <div className="text-[#65676B]">LLM Tokens</div>
                    <div className="text-sm font-bold">{selectedStudent.tokenUsage?.totalTokens || 0}</div>
                  </div>
                </div>

                {selectedStudent.resume?.summary && (
                  <div className="p-3 rounded-[8px] bg-[#F8FAFC] dark:bg-[#16191D] space-y-1">
                    <div className="font-semibold">Resume Summary</div>
                    <p className="text-[#65676B] dark:text-[#9AA0A6]">{selectedStudent.resume.summary}</p>
                  </div>
                )}

                <div>
                  <div className="font-semibold mb-1.5">Test Attempts ({selectedStudent.testAttempts?.length || 0})</div>
                  {selectedStudent.testAttempts?.length ? (
                    <div className="space-y-1.5">
                      {selectedStudent.testAttempts.map((a) => (
                        <div key={a.id} className="p-2.5 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] flex justify-between">
                          <span>{a.roleLabel} (Weak: {a.weakTopics?.join(', ') || 'None'})</span>
                          <span className="font-bold">{a.score}%</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[#65676B]">No quick test attempts yet.</div>
                  )}
                </div>

                <div>
                  <div className="font-semibold mb-1.5">Job Applications ({selectedStudent.applications?.length || 0})</div>
                  {selectedStudent.applications?.length ? (
                    <div className="space-y-1.5">
                      {selectedStudent.applications.map((app) => (
                        <div key={app.id} className="p-2.5 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] flex justify-between">
                          <span>{app.job_title} — {app.company}</span>
                          <span className="font-semibold uppercase">{app.status}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[#65676B]">No job applications yet.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
