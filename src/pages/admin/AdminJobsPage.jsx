import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Pencil, Loader2, AlertCircle, X } from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

const EMPTY_FORM = {
  batch: 'batch1',
  title: '',
  company: '',
  location: 'Bengaluru, India',
  salary: '',
  jobType: 'Full-time',
  description: '',
  requiredSkills: '',
  applyUrl: '',
};

export default function AdminJobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadJobs = async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/jobs');
      setJobs(data.jobs || []);
    } catch (err) {
      setError(err?.message || 'Failed to load job posts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        await apiFetch(`/api/admin/jobs/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiFetch('/api/admin/jobs', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      await loadJobs();
    } catch (err) {
      setError(err?.message || 'Could not save job post.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (job) => {
    setEditingId(job.id);
    setForm({
      batch: job.batch,
      title: job.title,
      company: job.company,
      location: job.location,
      salary: job.salary || '',
      jobType: job.jobType || 'Full-time',
      description: job.description,
      requiredSkills: (job.requiredSkills || []).join(', '),
      applyUrl: job.applyUrl || '',
    });
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      await apiFetch(`/api/admin/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadJobs();
    } catch (err) {
      setError(err?.message || 'Could not delete job post.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold">Job Posts Manager</h1>
        <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
          Publish drives to Batch 1 (Nov) or Batch 2 (Dec) — updates appear live in Students &gt; Jobs
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            {editingId ? 'Edit Job Post' : 'Create Job Post'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
              className="text-xs text-[#65676B] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium mb-1">Batch *</label>
            <select
              value={form.batch}
              onChange={(e) => setForm({ ...form, batch: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            >
              <option value="batch1">Batch 1 - Nov</option>
              <option value="batch2">Batch 2 - Dec</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Role Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Associate Software Engineer"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Company *</label>
            <input
              type="text"
              required
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              placeholder="e.g. Acme Tech"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Salary / CTC</label>
            <input
              type="text"
              value={form.salary}
              onChange={(e) => setForm({ ...form, salary: e.target.value })}
              placeholder="e.g. INR 7.0 - 9.0 LPA"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Apply URL (optional)</label>
            <input
              type="url"
              value={form.applyUrl}
              onChange={(e) => setForm({ ...form, applyUrl: e.target.value })}
              placeholder="https://company.com/careers/role"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium mb-1">
            Required Skills (comma-separated)
          </label>
          <input
            type="text"
            value={form.requiredSkills}
            onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })}
            placeholder="JavaScript, React, Node.js, SQL"
            className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium mb-1">Job Description *</label>
          <textarea
            rows={2}
            required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Key responsibilities and eligibility..."
            className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : editingId ? 'Update Job Post' : 'Publish Job Post'}</span>
          </button>
        </div>
      </form>

      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
        {loading ? (
          <div className="p-6 text-center text-xs text-[#65676B]">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            Loading job posts...
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#65676B]">No job posts yet.</div>
        ) : (
          jobs.map((job) => (
            <div key={job.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold">{job.title}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] text-[10px] font-semibold">
                    {job.batch === 'batch2' ? 'Batch 2 - Dec' : 'Batch 1 - Nov'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F3F5F8] dark:bg-[#252A30] text-[10px] font-medium">
                    {job.source}
                  </span>
                </div>
                <div className="text-xs text-[#65676B]">
                  {job.company} • {job.location} {job.salary ? `• ${job.salary}` : ''}
                </div>
                <p className="text-xs">{job.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleEdit(job)}
                  className="p-2 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#0A66C2] cursor-pointer"
                  title="Edit"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(job.id)}
                  className="p-2 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#B24020] text-[#B24020] cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
