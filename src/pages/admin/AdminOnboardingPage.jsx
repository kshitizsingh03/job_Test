import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {Copy,Download,QrCode,RefreshCw,Share2,CreditCard,CheckCircle2} from 'lucide-react';
import {useConfirm} from '../../components/ui/ConfirmAction.jsx';
import {useSteps} from '../../useSteps.js';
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

export default function AdminOnboardingPage() {
  const ask=useConfirm();
  const slotOptions = useMemo(() => buildSlotOptions(), []);
  const [config, setConfig] = useState({ configured: false, missing: [], defaultAmountInr: 4999 });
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

  const {params,change,close}=useSteps();
  const [recent,remember]=useState(null);
  const id=params.get('payment');
  const activeRecord=onboardings.find(row=>row.id===id)||(recent?.id===id?recent:null);
  function select(row){
    remember(row);change({payment:row.id},false,'payment');
  }
  useEffect(()=>{if(id)document.getElementById('jr-receipt')?.scrollIntoView({block:'nearest'})},[id]);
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
    setQrDataUrl('');
    async function buildQr() {
      if (!activeRecord?.paymentUrl || activeRecord.status!=='pending') {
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
  }, [activeRecord?.id, activeRecord?.paymentUrl,activeRecord?.status]);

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
      select(data.onboarding);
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
        if (activeRecord?.id === record.id) remember(data.onboarding);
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

  const record=activeRecord;
  const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n);
  const input=(key,title,type='text',required=true)=><label>{title}
    <input type={type} min={type==='number'?100:undefined} max={type==='number'?500000:undefined} step={type==='number'?'1':undefined}
      value={form[key]} required={required} onChange={e=>setForm({...form,[key]:e.target.value})}/>
  </label>;
  return <div className="desk pay-desk">
    <div className="desk-bar">
      <span className="pay-badge" data-state={config.configured?'paid':'pending'}>{loading?'Checking payments…':config.configured?'Razorpay connected':'Online payments unavailable'}</span>
      {!loading&&!config.configured&&<small>Connect Razorpay on the server to issue links. You can still review existing records.</small>}
    </div>
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
    <div className="pay-layout">
      <section className="panel">
        <h2><CreditCard size={20}/> New payment link</h2>
        <small>Create a link and QR code for one student.</small>
        <form onSubmit={handleCreate}>
          <div className="desk-grid">
            {input('studentName','Student name')}{input('studentEmail','Email','email')}
            {input('studentPhone','WhatsApp number (optional)','tel',false)}
            <label>Programme month<select required value={form.programSlot} onChange={e=>setForm({...form,programSlot:e.target.value})}>
              {slotOptions.map(o=><option key={o}>{o}</option>)}
            </select></label>
            {input('amountInr','Amount (₹)','number')}{input('note','Note (optional)','text',false)}
          </div>
          <button className="btn primary" disabled={creating||loading||!config.configured}><QrCode/>{creating?'Creating link…':'Create payment link & QR'}</button>
        </form>
      </section>
      <section id="jr-receipt" className="panel pay-receipt">
        {record?<><div className="desk-bar"><span className="pay-badge" data-state={record.status}>{record.status}</span>
          <button className="link" onClick={()=>close('payment')}>Close</button></div>
          <strong>{money(record.amountInr)}</strong><b>{record.studentName} · {record.programSlot}</b><small>{record.studentEmail}</small>
          {record.status==='pending'&&record.paymentUrl&&<>
            {qrDataUrl&&<img alt="Scan to open the payment link" src={qrDataUrl} width="159"/>}
            <div className="desk-bar">
              <button className="btn" onClick={()=>handleCopy(record)}><Copy/>{copiedId===id?'Copied':'Copy link'}</button>
              <button className="btn" disabled={!qrDataUrl} onClick={()=>handleDownloadQr(record)}><Download/>QR</button>
              <a className="btn" target="_blank" rel="noreferrer" href={buildWhatsAppHref(record)}><Share2/>WhatsApp</a>
            </div></>}
          {record.status!=='paid'&&<div className="desk-bar">
            <button className="link" disabled={!!actionBusyId||!config.configured} onClick={async()=>{if(await ask('Replace this payment link?','Regenerate link'))handleRowAction(record,'regenerate')}}>Regenerate</button>
            {record.status==='pending'&&<button className="link" disabled={!!actionBusyId||!config.configured} onClick={async()=>{if(await ask('Students will no longer be able to pay using this link.','Cancel link',true))handleRowAction(record,'cancel')}}>Cancel link</button>}
          </div>}
        </>:<><div className="receipt-symbol"><QrCode size={40}/></div><h2>Payment preview</h2><small>Create a link or select a record below to see its status and sharing options.</small></>}
      </section>
    </div>
    <section className="panel"><div className="between"><h2>Payment records</h2><button className="btn" onClick={()=>load()} disabled={loading}><RefreshCw/>Refresh</button></div>
      <form className="pay-filters" onSubmit={e=>{e.preventDefault();load()}}>
        <input type="search" aria-label="Find a student" placeholder="Search by name or email" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select aria-label="Month" value={slotFilter} onChange={e=>setSlotFilter(e.target.value)}><option value="">All months</option>{allSlots.map(s=><option key={s}>{s}</option>)}</select>
        <select aria-label="Payment status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All statuses</option>{['pending','paid','expired','cancelled'].map(s=><option key={s}>{s}</option>)}</select>
        <button className="btn">Search</button>
      </form>
      {loading?<small>Loading records…</small>:!onboardings.length?<small>No payments found.</small>:onboardings.map(row=>
        <div key={row.id} className="desk-item">
          <span><b>{row.studentName}</b><small>{row.studentEmail} · {row.programSlot}</small></span>
          <b>{money(row.amountInr)}</b><span className="pay-badge" data-state={row.status}>{row.status}</span>
          {row.paidAt&&<small>{new Date(row.paidAt).toLocaleDateString('en-IN')}</small>}
          <button className="btn" onClick={()=>select(row)}>{row.status==='pending'?'View QR':'Details'}</button>
          {row.status!=='paid'&&<button className="btn" disabled={!!actionBusyId} onClick={async()=>{
            if(await ask('Confirm receipt of '+money(row.amountInr)+' offline from '+row.studentEmail+'? This grants paid access.','Mark paid offline'))handleRowAction(row,'mark-paid',{note:'Paid offline (cash/bank)'});
          }}><CheckCircle2/>Mark paid offline</button>}
        </div>)}
    </section>
  </div>;
}
