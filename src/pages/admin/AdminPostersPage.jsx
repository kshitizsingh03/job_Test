import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Pencil, Loader2, AlertCircle, X, Image as ImageIcon, Bell, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

const EMPTY_POSTER = {
  batch: 'all',
  category: 'Hiring',
  tag: 'PLACEMENT UPDATE',
  headline: '',
  subhead: '',
  caption: '',
  ctaLabel: 'View openings',
  ctaRoute: '/jobs',
  imageUrl: '',
  bgFrom: '#0A66C2',
  bgTo: '#064584',
};

export default function AdminPostersPage() {
  const [posters, setPosters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_POSTER);
  const [editingId, setEditingId] = useState(null);

  const [annBatch, setAnnBatch] = useState('all');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annSending, setAnnSending] = useState(false);
  const [annStatus, setAnnStatus] = useState('');

  const loadPosters = async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/posters');
      setPosters(data.posters || []);
    } catch (err) {
      setError(err?.message || 'Failed to load posters.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosters();
  }, []);

  const handleSendAnnouncement = async (e) => {
    e.preventDefault();
    if (!annTitle.trim()) return;
    setAnnSending(true);
    setAnnStatus('');
    setError('');
    try {
      const res = await apiFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          batch: annBatch,
          title: annTitle.trim(),
          body: annBody.trim(),
          route: '/jobs',
        }),
      });
      setAnnStatus(`Notification sent to ${res.recipientCount} student(s).`);
      setAnnTitle('');
      setAnnBody('');
    } catch (err) {
      setError(err?.message || 'Failed to send announcement.');
    } finally {
      setAnnSending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        await apiFetch(`/api/admin/posters/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiFetch('/api/admin/posters', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setForm(EMPTY_POSTER);
      setEditingId(null);
      await loadPosters();
    } catch (err) {
      setError(err?.message || 'Could not save poster.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (p) => {
    setEditingId(p.id);
    setForm({
      batch: p.batch || 'all',
      category: p.category || 'Hiring',
      tag: p.tag || 'UPDATE',
      headline: p.headline,
      subhead: p.subhead,
      caption: p.caption,
      ctaLabel: p.ctaLabel || 'View openings',
      ctaRoute: p.ctaRoute || '/jobs',
      imageUrl: p.imageUrl || '',
      bgFrom: p.bgFrom || '#0A66C2',
      bgTo: p.bgTo || '#064584',
    });
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      await apiFetch(`/api/admin/posters/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadPosters();
    } catch (err) {
      setError(err?.message || 'Could not delete poster.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold">Posters &amp; Feed Announcements</h1>
        <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
          Publish visual placement posters &amp; announcements directly to the Student Home feed
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {/* Send Bell Notification Announcement to Students */}
      <form
        onSubmit={handleSendAnnouncement}
        className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold flex items-center gap-1.5">
            <Bell className="w-4 h-4 text-[#0A66C2]" />
            <span>Send Bell Announcement to Students</span>
          </h2>
          {annStatus && (
            <span className="text-xs font-semibold text-[#057642] inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {annStatus}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            value={annBatch}
            onChange={(e) => setAnnBatch(e.target.value)}
            className="px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          >
            <option value="all">All Students</option>
            <option value="Batch 1 - Nov">Batch 1 - Nov only</option>
            <option value="Batch 2 - Dec">Batch 2 - Dec only</option>
          </select>
          <input
            type="text"
            required
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="Notification title (e.g. Mock Interview Drive Friday)"
            className="sm:col-span-3 px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={annBody}
            onChange={(e) => setAnnBody(e.target.value)}
            placeholder="Short message details..."
            className="flex-1 min-w-[220px] px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          />
          <button
            type="submit"
            disabled={annSending}
            className="px-4 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
          >
            {annSending ? 'Sending...' : 'Send Notification'}
          </button>
        </div>
      </form>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            {editingId ? 'Edit Poster' : 'Create New Poster'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_POSTER);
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
            <label className="block text-[11px] font-medium mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            >
              <option value="Hiring">Hiring</option>
              <option value="Resume">Resume</option>
              <option value="Interview">Interview</option>
              <option value="Skills">Skills</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Target Batch</label>
            <select
              value={form.batch}
              onChange={(e) => setForm({ ...form, batch: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            >
              <option value="all">All Students</option>
              <option value="batch1">Batch 1 - Nov</option>
              <option value="batch2">Batch 2 - Dec</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Tag Badge</label>
            <input
              type="text"
              value={form.tag}
              onChange={(e) => setForm({ ...form, tag: e.target.value })}
              placeholder="PLACEMENT DRIVE"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium mb-1">Poster Headline *</label>
            <input
              type="text"
              required
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              placeholder="e.g. Off-Campus Hiring Drive: 2025/2026 Batch"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Poster Image URL (optional)</label>
            <div className="relative">
              <ImageIcon className="w-3.5 h-3.5 text-[#65676B] absolute left-3 top-2.5" />
              <input
                type="url"
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="https://... (optional banner image)"
                className="w-full pl-8 pr-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium mb-1">Sub-headline (shown on poster card)</label>
          <input
            type="text"
            value={form.subhead}
            onChange={(e) => setForm({ ...form, subhead: e.target.value })}
            placeholder="Eligibility, CTC range, and application deadline..."
            className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium mb-1">Caption / Details</label>
          <textarea
            rows={2}
            value={form.caption}
            onChange={(e) => setForm({ ...form, caption: e.target.value })}
            placeholder="Full announcement text shown below the poster..."
            className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium mb-1">Button Label</label>
            <input
              type="text"
              value={form.ctaLabel}
              onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Button Route</label>
            <select
              value={form.ctaRoute}
              onChange={(e) => setForm({ ...form, ctaRoute: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            >
              <option value="/jobs">/jobs</option>
              <option value="/resume">/resume</option>
              <option value="/practice">/practice</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Gradient Start</label>
            <input
              type="color"
              value={form.bgFrom}
              onChange={(e) => setForm({ ...form, bgFrom: e.target.value })}
              className="w-full h-9 p-1 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Gradient End</label>
            <input
              type="color"
              value={form.bgTo}
              onChange={(e) => setForm({ ...form, bgTo: e.target.value })}
              className="w-full h-9 p-1 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : editingId ? 'Update Poster' : 'Publish Poster'}</span>
          </button>
        </div>
      </form>

      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
        {loading ? (
          <div className="p-6 text-center text-xs text-[#65676B]">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            Loading posters...
          </div>
        ) : posters.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#65676B]">No admin posters published yet.</div>
        ) : (
          posters.map((p) => (
            <div key={p.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold">{p.headline}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] text-[10px] font-semibold">
                    {p.category} • {p.batch}
                  </span>
                </div>
                <p className="text-xs text-[#65676B]">{p.subhead}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleEdit(p)}
                  className="p-2 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#0A66C2] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="p-2 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#B24020] text-[#B24020] cursor-pointer"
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
