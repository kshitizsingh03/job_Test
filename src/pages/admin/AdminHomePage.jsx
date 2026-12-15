import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, FileText, Award, Briefcase, Activity, Loader2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

export default function AdminHomePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/admin/dashboard')
      .then((res) => setData(res))
      .catch((err) => setError(err?.message || 'Failed to load admin overview.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="p-10 flex items-center justify-center text-xs text-[#65676B]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Loading overview...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
        <AlertCircle className="w-4 h-4" />
        <span>{error}</span>
      </div>
    );
  }

  const s = data?.stats || {};
  const cards = [
    { label: 'Total Students', value: s.totalStudents ?? 0, icon: Users },
    { label: 'Active (7d)', value: s.activeStudents ?? 0, icon: Activity },
    { label: 'Inactive (>7d)', value: s.inactiveStudents ?? 0, icon: Activity },
    { label: 'Resumes Built', value: s.resumesBuilt ?? 0, icon: FileText },
    { label: 'Avg ATS Score', value: `${s.avgAts ?? 0}/100`, icon: Award },
    { label: 'Tests Taken', value: s.testsTaken ?? 0, icon: Award },
    { label: 'Applications', value: s.applicationsCount ?? 0, icon: Briefcase },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold">Admin Dashboard</h1>
        <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
          Real-time student readiness, resumes, ATS averages, and job applications
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {cards.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-3.5 space-y-1"
          >
            <div className="flex items-center justify-between text-[#65676B] dark:text-[#9AA0A6]">
              <span className="text-[11px] font-medium">{label}</span>
              <Icon className="w-3.5 h-3.5 text-[#0A66C2]" />
            </div>
            <div className="text-xl font-bold">{value}</div>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Student Tracker</h2>
            <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              {data?.hasRealStudents
                ? 'Live progress across registered students'
                : 'Showing sample rows until students sign in and build resumes'}
            </p>
          </div>
          <Link to="/admin/students" className="text-xs text-[#0A66C2] font-semibold hover:underline">
            View all students
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] dark:bg-[#16191D] text-[#65676B] dark:text-[#9AA0A6] border-b border-[#E2E8F0] dark:border-[#2D3238]">
              <tr>
                <th className="px-4 py-2.5">Student</th>
                <th className="px-4 py-2.5">Batch</th>
                <th className="px-4 py-2.5">Resume</th>
                <th className="px-4 py-2.5">ATS</th>
                <th className="px-4 py-2.5">Career Aim</th>
                <th className="px-4 py-2.5">Test</th>
                <th className="px-4 py-2.5">Applied</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
              {(data?.trackerRows || []).map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span>{row.name}</span>
                      {row.isSample && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F3F5F8] dark:bg-[#252A30] text-[9px] text-[#65676B]">
                          sample
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#65676B]">{row.email}</div>
                  </td>
                  <td className="px-4 py-2.5">{row.batch}</td>
                  <td className="px-4 py-2.5">{row.resumeStatus}</td>
                  <td className="px-4 py-2.5 font-semibold">
                    {typeof row.atsScore === 'number' ? `${row.atsScore}/100` : '—'}
                  </td>
                  <td className="px-4 py-2.5">{row.careerAim || '—'}</td>
                  <td className="px-4 py-2.5">
                    {typeof row.testScore === 'number' ? `${row.testScore}%` : '—'}
                  </td>
                  <td className="px-4 py-2.5">{row.jobsApplied}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        row.status === 'active'
                          ? 'bg-[#057642]/10 text-[#057642]'
                          : 'bg-[#F3F5F8] dark:bg-[#252A30] text-[#65676B]'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
