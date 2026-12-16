import React, { useState, useEffect } from 'react';
import { MapPin, Briefcase, Sparkles, CheckCircle2, Loader2, AlertCircle, Pencil } from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

export default function JobPreferencesCard({
  initialRoles = [],
  initialLocations = [],
  defaultRole = '',
  defaultCity = '',
  onSaved,
  onSearchNow,
}) {
  const prefilledRole = (initialRoles[0] || defaultRole || '').trim();
  const prefilledCity = (initialLocations[0] || defaultCity || '').trim();

  const [role1, setRole1] = useState(prefilledRole);
  const [role2, setRole2] = useState(initialRoles[1] || '');
  const [location1, setLocation1] = useState(prefilledCity);
  const [location2, setLocation2] = useState(initialLocations[1] || '');
  const [editing, setEditing] = useState(() => !(prefilledRole && prefilledCity));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const nextR = initialRoles[0] || defaultRole || '';
    const nextC = initialLocations[0] || defaultCity || '';
    if (nextR && !role1) setRole1(nextR);
    if (initialRoles[1] && !role2) setRole2(initialRoles[1]);
    if (nextC && !location1) setLocation1(nextC);
    if (initialLocations[1] && !location2) setLocation2(initialLocations[1]);
    if (nextR && nextC) setEditing(false);
  }, [initialRoles, initialLocations, defaultRole, defaultCity]);

  const missingRoleOnly = Boolean(location1 && !role1);
  const missingCityOnly = Boolean(role1 && !location1);

  const handleSave = async (e) => {
    e?.preventDefault();
    setError('');
    if (!role1.trim()) {
      setError('Please enter your preferred job role.');
      return;
    }
    if (!location1.trim()) {
      setError('Please enter your preferred city.');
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
      setEditing(false);
      await onSaved?.(res);
      if (onSearchNow) {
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

  if (!editing && role1.trim() && location1.trim()) {
    return (
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#191919] dark:text-[#E9ECEF]">
          <Briefcase className="w-4 h-4 text-[#0A66C2] shrink-0" />
          <span>
            {role1} · {location1}
          </span>
          {role2 && (
            <span className="text-xs font-normal text-[#65676B] dark:text-[#9AA0A6]">
              (+ {role2})
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="px-2.5 py-1 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2] text-xs font-semibold text-[#0A66C2] inline-flex items-center gap-1 cursor-pointer"
        >
          <Pencil className="w-3 h-3" />
          <span>Edit</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF] flex items-center gap-1.5">
          <Briefcase className="w-4 h-4 text-[#0A66C2]" />
          <span>
            {missingCityOnly
              ? `Where would you like to work as a ${role1}?`
              : missingRoleOnly
                ? 'What role are you targeting?'
                : 'Job Role & City Preferences'}
          </span>
        </h3>
        {prefilledRole && prefilledCity && (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="text-xs text-[#65676B] hover:text-[#191919] cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div className="p-2.5 rounded-[6px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(!missingCityOnly || !role1) && (
            <div>
              <label className="block text-[11px] font-medium mb-1">Role *</label>
              <input
                type="text"
                value={role1}
                onChange={(e) => setRole1(e.target.value)}
                placeholder="e.g. Software Developer"
                className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>
          )}
          {!missingCityOnly && !missingRoleOnly && (
            <div>
              <label className="block text-[11px] font-medium mb-1">Secondary Role (optional)</label>
              <input
                type="text"
                value={role2}
                onChange={(e) => setRole2(e.target.value)}
                placeholder="e.g. Backend Engineer"
                className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>
          )}
          {(!missingRoleOnly || !location1) && (
            <div>
              <label className="block text-[11px] font-medium mb-1 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#0A66C2]" />
                <span>Preferred City *</span>
              </label>
              <input
                type="text"
                value={location1}
                onChange={(e) => setLocation1(e.target.value)}
                placeholder="e.g. Bangalore"
                className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>
          )}
          {!missingCityOnly && !missingRoleOnly && (
            <div>
              <label className="block text-[11px] font-medium mb-1">Secondary City (optional)</label>
              <input
                type="text"
                value={location2}
                onChange={(e) => setLocation2(e.target.value)}
                placeholder="e.g. Pune"
                className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>Save &amp; Update Recommendations</span>
          </button>
        </div>
      </form>
    </div>
  );
}
