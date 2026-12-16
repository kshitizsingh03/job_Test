import React, { useState, useEffect } from 'react';
import { Clock, MapPin, Briefcase, Sparkles, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

export default function JobPreferencesCard({
  initialRoles = [],
  initialLocations = [],
  requestedAt = null,
  defaultRole = '',
  defaultCity = '',
  onSaved,
  onSearchNow,
  compact = false,
}) {
  const [role1, setRole1] = useState(initialRoles[0] || defaultRole || '');
  const [role2, setRole2] = useState(initialRoles[1] || '');
  const [location1, setLocation1] = useState(initialLocations[0] || defaultCity || '');
  const [location2, setLocation2] = useState(initialLocations[1] || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [activeRequestedAt, setActiveRequestedAt] = useState(requestedAt);

  useEffect(() => {
    if (initialRoles[0] && !role1) setRole1(initialRoles[0]);
    if (initialRoles[1] && !role2) setRole2(initialRoles[1]);
    if (initialLocations[0] && !location1) setLocation1(initialLocations[0]);
    if (initialLocations[1] && !location2) setLocation2(initialLocations[1]);
    if (requestedAt) setActiveRequestedAt(requestedAt);
  }, [initialRoles, initialLocations, requestedAt]);

  const remainingHoursText = (() => {
    if (!activeRequestedAt) return 'Give us up to 12 hours to curate AI + Admin matched openings for you.';
    const elapsedMs = Date.now() - new Date(activeRequestedAt).getTime();
    const remainMs = Math.max(0, 12 * 60 * 60 * 1000 - elapsedMs);
    if (remainMs === 0) return '12-hour job matching window complete — AI + Admin listings ready!';
    const hrs = Math.floor(remainMs / (60 * 60 * 1000));
    const mins = Math.ceil((remainMs % (60 * 60 * 1000)) / (60 * 1000));
    return `12-hour AI + Admin curation active (${hrs}h ${mins}m remaining).`;
  })();

  const handleSave = async (e, triggerSearch = false) => {
    e?.preventDefault();
    setError('');
    setSavedNotice('');
    if (!role1.trim()) {
      setError('Please enter Job Role 1.');
      return;
    }
    if (!location1.trim()) {
      setError('Please enter Preferred Location 1.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch('/api/student/job-preferences', {
        method: 'POST',
        body: JSON.stringify({
          role1: role1.trim(),
          role2: role2.trim(),
          location1: location1.trim(),
          location2: location2.trim(),
        }),
      });
      setActiveRequestedAt(res.jobSearchRequestedAt);
      setSavedNotice('Preferences saved! AI + Admin curated openings are tailored to your dream roles & locations.');
      await onSaved?.(res);
      if (triggerSearch && onSearchNow) {
        onSearchNow({
          role: role1.trim(),
          location: location1.trim(),
          role2: role2.trim(),
          location2: location2.trim(),
        });
      }
    } catch (err) {
      setError(err?.message || 'Could not save job preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF] flex items-center gap-1.5">
            <Briefcase className="w-4 h-4 text-[#0A66C2]" />
            <span>Job Role &amp; Location Preferences</span>
          </h3>
          <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] mt-0.5 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#0A66C2] shrink-0" />
            <span>{remainingHoursText}</span>
          </p>
        </div>
      </div>

      {error && (
        <div className="p-2.5 rounded-[6px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-2.5 rounded-[6px] bg-[#057642]/10 border border-[#057642]/30 text-xs text-[#057642] flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <form onSubmit={(e) => handleSave(e, true)} className="space-y-3">
        <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-4'} gap-2.5`}>
          <div>
            <label className="block text-[11px] font-medium mb-1">Job Role Want 1 *</label>
            <input
              type="text"
              value={role1}
              onChange={(e) => setRole1(e.target.value)}
              placeholder="e.g. Full Stack Developer"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Job Role Want 2 (optional)</label>
            <input
              type="text"
              value={role2}
              onChange={(e) => setRole2(e.target.value)}
              placeholder="e.g. Backend Engineer"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#0A66C2]" />
              <span>Location Preference 1 *</span>
            </label>
            <input
              type="text"
              value={location1}
              onChange={(e) => setLocation1(e.target.value)}
              placeholder="e.g. Bengaluru"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Location Preference 2 (optional)</label>
            <input
              type="text"
              value={location2}
              onChange={(e) => setLocation2(e.target.value)}
              placeholder="e.g. Pune / Remote"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={(e) => handleSave(e, false)}
            className="px-3.5 py-2 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold hover:border-[#0A66C2] cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Preferences (12h Curation)'}
          </button>
          {onSearchNow && (
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Save &amp; View AI + Admin Jobs</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
