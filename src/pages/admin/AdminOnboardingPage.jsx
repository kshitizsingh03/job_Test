import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

function buildSlotOptions() {
  const options = [];
  const now = new Date();
  for (let i = 0; i < 12; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const label = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    options.push(label);
  }
  return options;
}

const STATUS_STYLE = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  expired: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800',
};

export default function AdminOnboardingPage() {
  const slotOptions = useMemo(() => buildSlotOptions(), []);
  const [config, setConfig] = useState({ configured: true, missing: [], defaultAmountInr: 4999 });
  const [onboardings, setOnboardings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [form, setForm] = useState({
    studentName: '',
    studentEmail: '',
    studentPhone: '',
    programSlot: slotOptions[0] || '',
    amountInr: 4999,
    note: '',
  });
  const [creating, setCreating] = useState(false);

  const [activeRecord, setActiveRecord] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [actionBusyId, setActionBusyId] = useState(null);

  const [search, setSearch] = useState('');
  const [slotFilter, setSlotFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = async (opts = {}) => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      const s = opts.search !== undefined ? opts.search : search;
      const sl = opts.slot !== undefined ? opts.slot : slotFilter;
      const st = opts.status !== undefined ? opts.status : statusFilter;
      if (s.trim()) qs.set('search', s.trim());
      if (sl) qs.set('slot', sl);
      if (st) qs.set('status', st);

      const data = await apiFetch(`/api/admin/onboardings?${qs.toString()}`);
      setConfig(data.config || { configured: false, missing: [], defaultAmountInr: 4999 });
      setOnboardings(data.onboardings || []);
      if (data.config?.defaultAmountInr && !form.studentName && !form.studentEmail) {
        setForm((prev) => ({ ...prev, amountInr: data.config.defaultAmountInr }));
      }
      if (activeRecord) {
        const updated = (data.onboardings || []).find((row) => row.id === activeRecord.id);
        if (updated) setActiveRecord(updated);
      }
    } catch (e) {
      setError(e.message || 'Could not load onboarding records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotFilter, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    async function buildQr() {
      if (!activeRecord?.paymentUrl) {
        setQrDataUrl('');
        return;
      }
      try {
        const url = await QRCode.toDataURL(activeRecord.paymentUrl, {
          width: 240,
          margin: 2,
          color: { dark: '#111827', light: '#FFFFFF' },
        });
        if (!cancelled) setQrDataUrl(url);
      } catch {
        if (!cancelled) setQrDataUrl('');
      }
    }
    buildQr();
    return () => {
      cancelled = true;
    };
  }, [activeRecord?.id, activeRecord?.paymentUrl]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');
    try {
      const data = await apiFetch('/api/admin/onboardings', {
        method: 'POST',
        body: JSON.stringify({
          studentName: form.studentName.trim(),
          studentEmail: form.studentEmail.trim(),
          studentPhone: form.studentPhone.trim() || undefined,
          programSlot: form.programSlot,
          amountInr: Number(form.amountInr),
          note: form.note.trim() || undefined,
        }),
      });
      setActiveRecord(data.onboarding);
      setNotice(`Payment link generated for ${data.onboarding.studentName}.`);
      setForm((prev) => ({
        ...prev,
        studentName: '',
        studentEmail: '',
        studentPhone: '',
        note: '',
      }));
      await load();
    } catch (e2) {
      setError(e2.message || 'Could not create onboarding payment link.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (record) => {
    if (!record?.paymentUrl) return;
    try {
      await navigator.clipboard.writeText(record.paymentUrl);
      setCopiedId(record.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError('Could not copy payment URL to clipboard.');
    }
  };

  const handleDownloadQr = (record) => {
    if (!qrDataUrl || !record) return;
    const slug = (record.studentName || 'student').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `jobready-qr-${slug}.png`;
    a.click();
  };

  const buildWhatsAppHref = (record) => {
    if (!record?.paymentUrl) return '#';
    const message = `Hi ${record.studentName}, please complete your JobReady onboarding fee of INR ${record.amountInr} for ${record.programSlot} using this link: ${record.paymentUrl}`;
    const digits = String(record.studentPhone || '').replace(/\D/g, '');
    if (digits.length >= 10) {
      const phone = digits.length === 10 ? `91${digits}` : digits;
      return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  };

  const handleRowAction = async (record, action, body) => {
    setActionBusyId(record.id);
    setError('');
    setNotice('');
    try {
      const data = await apiFetch(`/api/admin/onboardings/${record.id}/${action}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      if (data.onboarding) {
        if (activeRecord?.id === record.id) setActiveRecord(data.onboarding);
      }
      setNotice(
        action === 'regenerate'
          ? `New payment link generated for ${record.studentName}.`
          : action === 'cancel'
            ? `Payment link cancelled for ${record.studentName}.`
            : `Marked ${record.studentName} as paid offline.`
      );
      await load();
    } catch (e2) {
      setError(e2.message || `Could not ${action} onboarding record.`);
    } finally {
      setActionBusyId(null);
    }
  };

  const allSlots = useMemo(() => {
    const set = new Set(slotOptions);
    onboardings.forEach((o) => {
      if (o.programSlot) set.add(o.programSlot);
    });
    return Array.from(set);
  }, [slotOptions, onboardings]);

  return (
    <div className="space-y-6 pb-16 md:pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-[#1D2226] dark:text-[#E8EAED]">
            Student Onboarding & Razorpay QR
          </h1>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            Create Razorpay payment links with scannable QR codes. Verified payments automatically unlock paid student limits.
          </p>
        </div>
      </div>

      {!config.configured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <div className="font-semibold">Razorpay TEST keys are not configured on the server</div>
            <div>
              Add <span className="font-mono font-semibold">{(config.missing || []).join(', ') || 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET'}</span> to your environment variables and redeploy to generate live payment links. Offline payments remain available.
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Form + QR Payment Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-7 bg-white dark:bg-[#1B1F23] rounded-xl border border-[#E2E8F0] dark:border-[#2D3238] p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#0A66C2]" />
            <h2 className="text-sm font-bold text-[#1D2226] dark:text-[#E8EAED]">
              New Student Payment Link
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6] mb-1">
                Student Name *
              </label>
              <input
                type="text"
                required
                value={form.studentName}
                onChange={(e) => setForm((p) => ({ ...p, studentName: e.target.value }))}
                placeholder="e.g. Aarav Sharma"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED] focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/30"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6] mb-1">
                Student Email *
              </label>
              <input
                type="email"
                required
                value={form.studentEmail}
                onChange={(e) => setForm((p) => ({ ...p, studentEmail: e.target.value }))}
                placeholder="student@gmail.com"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED] focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/30"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6] mb-1">
                Phone (optional, for WhatsApp)
              </label>
              <input
                type="tel"
                value={form.studentPhone}
                onChange={(e) => setForm((p) => ({ ...p, studentPhone: e.target.value }))}
                placeholder="+91 9876543210"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED] focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/30"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6] mb-1">
                Program Slot *
              </label>
              <select
                value={form.programSlot}
                onChange={(e) => setForm((p) => ({ ...p, programSlot: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED] focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/30"
              >
                {slotOptions.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6] mb-1">
                Amount (INR) *
              </label>
              <input
                type="number"
                min={1}
                max={500000}
                required
                value={form.amountInr}
                onChange={(e) => setForm((p) => ({ ...p, amountInr: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED] focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/30"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6] mb-1">
                Note (optional)
              </label>
              <input
                type="text"
                value={form.note}
                onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                placeholder="Scholarship / counselor name"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED] focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/30"
              />
            </div>
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={creating || !config.configured}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#0A66C2] text-white hover:bg-[#08529B] disabled:opacity-50 transition-colors"
            >
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-3.5 h-3.5" />}
              {creating ? 'Generating Payment Link...' : 'Generate Payment Link & QR'}
            </button>
          </div>
        </form>

        {/* Active QR Card */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1B1F23] rounded-xl border border-[#E2E8F0] dark:border-[#2D3238] p-5 shadow-sm flex flex-col justify-between">
          {!activeRecord ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 text-[#65676B] dark:text-[#9AA0A6]">
              <QrCode className="w-10 h-10 mb-2 opacity-30" />
              <div className="text-xs font-semibold text-[#1D2226] dark:text-[#E8EAED]">
                No Payment Card Selected
              </div>
              <p className="text-[11px] mt-1">
                Create a payment link on the left or click &ldquo;View QR&rdquo; on any pending onboarding row to scan or share.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#1D2226] dark:text-[#E8EAED]">
                    {activeRecord.studentName}
                  </div>
                  <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                    {activeRecord.studentEmail} · {activeRecord.programSlot}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                    STATUS_STYLE[activeRecord.status] || STATUS_STYLE.pending
                  }`}
                >
                  {activeRecord.status}
                </span>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#14171A] border border-[#E2E8F0] dark:border-[#2D3238]">
                <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">Payable Amount</span>
                <span className="text-base font-bold text-[#1D2226] dark:text-[#E8EAED]">
                  INR {Number(activeRecord.amountInr || 0).toLocaleString('en-IN')}
                </span>
              </div>

              {qrDataUrl ? (
                <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-white border border-[#E2E8F0]">
                  <img
                    src={qrDataUrl}
                    alt={`Payment QR for ${activeRecord.studentName}`}
                    className="w-44 h-44 object-contain"
                  />
                  <span className="text-[10px] text-[#65676B] mt-1">
                    Scan with any UPI app or open Razorpay checkout
                  </span>
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-[#65676B] dark:text-[#9AA0A6] border border-dashed border-[#E2E8F0] dark:border-[#2D3238] rounded-xl">
                  {activeRecord.status === 'paid'
                    ? 'Payment already completed.'
                    : 'No payment URL on this record yet.'}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!activeRecord.paymentUrl}
                  onClick={() => handleCopy(activeRecord)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-[#E2E8F0] dark:border-[#2D3238] text-[#1D2226] dark:text-[#E8EAED] hover:bg-[#F8FAFC] dark:hover:bg-[#23282D] disabled:opacity-40"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedId === activeRecord.id ? 'Copied!' : 'Copy link'}
                </button>

                <button
                  type="button"
                  disabled={!qrDataUrl}
                  onClick={() => handleDownloadQr(activeRecord)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-[#E2E8F0] dark:border-[#2D3238] text-[#1D2226] dark:text-[#E8EAED] hover:bg-[#F8FAFC] dark:hover:bg-[#23282D] disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download QR
                </button>

                <a
                  href={buildWhatsAppHref(activeRecord)}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 ${
                    !activeRecord.paymentUrl ? 'pointer-events-none opacity-40' : ''
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share on WhatsApp
                </a>

                {activeRecord.status === 'pending' ? (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={actionBusyId === activeRecord.id || !config.configured}
                      onClick={() => handleRowAction(activeRecord, 'regenerate')}
                      title="Regenerate payment link"
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border border-[#E2E8F0] dark:border-[#2D3238] text-[#0A66C2] hover:bg-blue-50 dark:hover:bg-blue-950/30 disabled:opacity-40"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Regenerate
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === activeRecord.id}
                      onClick={() => handleRowAction(activeRecord, 'cancel')}
                      title="Cancel payment link"
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40"
                    >
                      <XCircle className="w-3 h-3" />
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={actionBusyId === activeRecord.id || activeRecord.status === 'paid' || !config.configured}
                    onClick={() => handleRowAction(activeRecord, 'regenerate')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-[#E2E8F0] dark:border-[#2D3238] text-[#0A66C2] hover:bg-blue-50 dark:hover:bg-blue-950/30 disabled:opacity-40"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Regenerate
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Onboarding List */}
      <div className="bg-white dark:bg-[#1B1F23] rounded-xl border border-[#E2E8F0] dark:border-[#2D3238] shadow-sm overflow-hidden">
        <div className="p-4 border-b border-[#E2E8F0] dark:border-[#2D3238] flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#65676B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load({ search: e.target.value })}
              placeholder="Search student name or email..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED] focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/30"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={slotFilter}
              onChange={(e) => setSlotFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED]"
            >
              <option value="">All slots</option>
              {allSlots.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A] text-[#1D2226] dark:text-[#E8EAED]"
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
            </select>

            <button
              type="button"
              onClick={() => load()}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2E8F0] dark:border-[#2D3238] text-[#1D2226] dark:text-[#E8EAED] hover:bg-[#F8FAFC] dark:hover:bg-[#23282D]"
            >
              Apply
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#F8FAFC] dark:bg-[#14171A] border-b border-[#E2E8F0] dark:border-[#2D3238] text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6]">
              <tr>
                <th className="py-2.5 px-4">Student</th>
                <th className="py-2.5 px-3">Slot</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Paid Date</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238] text-xs">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={6} className="py-3 px-4">
                      <div className="h-4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : onboardings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-xs text-[#65676B] dark:text-[#9AA0A6]">
                    No onboarding records found yet. Create a payment link above to get started.
                  </td>
                </tr>
              ) : (
                onboardings.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#23282D]/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#1D2226] dark:text-[#E8EAED]">
                        {row.studentName}
                      </div>
                      <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                        {row.studentEmail}
                        {row.linkedUserId && (
                          <span className="ml-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                            · Linked
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[#1D2226] dark:text-[#E8EAED] whitespace-nowrap">
                      {row.programSlot}
                    </td>
                    <td className="py-3 px-3 font-semibold text-[#1D2226] dark:text-[#E8EAED] whitespace-nowrap">
                      INR {Number(row.amountInr || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                          STATUS_STYLE[row.status] || STATUS_STYLE.pending
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-[#65676B] dark:text-[#9AA0A6] whitespace-nowrap">
                      {row.paidAt ? new Date(row.paidAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {row.paymentUrl && (
                        <button
                          type="button"
                          onClick={() => setActiveRecord(row)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-[#E2E8F0] dark:border-[#2D3238] text-[#0A66C2] hover:bg-blue-50 dark:hover:bg-blue-950/30"
                        >
                          View QR
                        </button>
                      )}
                      {row.status !== 'paid' && (
                        <button
                          type="button"
                          disabled={actionBusyId === row.id}
                          onClick={() => {
                            if (window.confirm(`Mark ${row.studentName} (${row.studentEmail}) as paid offline?`)) {
                              handleRowAction(row, 'mark-paid', { note: 'Paid offline (cash/bank)' });
                            }
                          }}
                          className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50"
                        >
                          Mark as paid (offline)
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
