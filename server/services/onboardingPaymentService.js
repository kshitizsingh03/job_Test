import crypto from 'node:crypto';
import { newId, query, queryAll, queryOne, recordAuditLog } from '../db.js';
import { ApiError } from '../lib/llm.js';
import { activateSubscriptionOrderFromWebhook } from './subscriptionService.js';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export function getRazorpayConfigStatus() {
  const missing = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'].filter(
    (name) => !(process.env[name] || '').trim()
  );
  return {
    configured: missing.length === 0,
    missing,
    defaultAmountInr: Math.max(100, Number(process.env.DEFAULT_ONBOARDING_AMOUNT_INR || 4999)),
  };
}

function getRazorpayCredentials() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    throw new ApiError(
      503,
      'Razorpay is not configured yet (missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET on server).'
    );
  }
  return { keyId, keySecret };
}

function mapOnboardingRow(r) {
  return {
    id: r.id,
    studentName: r.student_name,
    studentEmail: r.student_email,
    studentPhone: r.student_phone || '',
    programSlot: r.program_slot,
    amountInr: Number(r.amount_inr),
    note: r.note || '',
    status: r.status,
    paymentLinkId: r.razorpay_payment_link_id || '',
    paymentUrl: r.razorpay_payment_url || '',
    paymentId: r.razorpay_payment_id || '',
    paidAt: r.paid_at || null,
    linkedUserId: r.linked_user_id || null,
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function callRazorpayPaymentLinkApi(
  { onboardingId, studentName, studentEmail, studentPhone, programSlot, amountInr },
  customFetch = null
) {
  const { keyId, keySecret } = getRazorpayCredentials();
  const fetcher = customFetch || fetch;
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const cleanPhone = String(studentPhone || '').replace(/[^\d+]/g, '');
  const payload = {
    amount: Math.round(amountInr * 100),
    currency: 'INR',
    accept_partial: false,
    description: `JobReady Program Onboarding — ${programSlot}`,
    customer: {
      name: studentName,
      email: studentEmail,
      ...(cleanPhone.length >= 10 ? { contact: cleanPhone } : {}),
    },
    notify: { sms: false, email: true },
    reminder_enable: true,
    notes: {
      onboarding_id: onboardingId,
      program_slot: programSlot,
    },
  };

  const res = await fetcher(`${RAZORPAY_API_BASE}/payment_links`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('[Razorpay] Create payment link failed:', {
      status: res.status,
      errorCode: data?.error?.code,
      description: data?.error?.description,
    });
    throw new ApiError(
      502,
      data?.error?.description || `Razorpay API error (${res.status}). Check your Razorpay TEST keys.`
    );
  }

  return {
    paymentLinkId: String(data.id || ''),
    paymentUrl: String(data.short_url || data.url || ''),
  };
}

async function notifyAllAdmins(title, body) {
  const admins = await queryAll(
    "SELECT id FROM users WHERE role IN ('admin', 'super_admin') AND active = true"
  );
  const nowIso = new Date().toISOString();
  for (const adm of admins) {
    await query(
      `INSERT INTO notifications (id, user_id, kind, title, body, route, created_at)
       VALUES ($1, $2, 'payment_paid', $3, $4, '/admin/onboarding', $5)`,
      [newId(), adm.id, title, body, nowIso]
    );
  }
}

async function linkUserByEmailToPaidOnboarding(row) {
  const existingUser = await queryOne(
    'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [row.student_email]
  );
  if (!existingUser) return null;

  await query(
    'UPDATE users SET linked_onboarding_id = $1, paid_onboarding_slot = $2 WHERE id = $3',
    [row.id, row.program_slot, existingUser.id]
  );
  await query('UPDATE onboarding_payments SET linked_user_id = $1 WHERE id = $2', [
    existingUser.id,
    row.id,
  ]);
  return existingUser.id;
}

export async function listOnboardingPayments({ search = '', slot = 'all', status = 'all' } = {}) {
  const rows = await queryAll('SELECT * FROM onboarding_payments ORDER BY created_at DESC');
  let items = rows.map(mapOnboardingRow);

  const q = String(search || '').trim().toLowerCase();
  if (q) {
    items = items.filter(
      (i) =>
        i.studentName.toLowerCase().includes(q) ||
        i.studentEmail.toLowerCase().includes(q) ||
        i.programSlot.toLowerCase().includes(q)
    );
  }
  if (slot && slot !== 'all') {
    items = items.filter((i) => i.programSlot === slot);
  }
  if (status && status !== 'all') {
    items = items.filter((i) => i.status === status);
  }

  return {
    config: getRazorpayConfigStatus(),
    onboardings: items,
  };
}

export async function createOnboardingPayment(actor, payload, customFetch = null) {
  const studentName = String(payload?.studentName || '').trim();
  const studentEmail = String(payload?.studentEmail || '').trim().toLowerCase();
  const studentPhone = String(payload?.studentPhone || '').trim();
  const programSlot = String(payload?.programSlot || '').trim();
  const amountInr = Math.round(Number(payload?.amountInr || 0));
  const note = String(payload?.note || '').trim();

  if (!studentName || studentName.length < 2) {
    throw new ApiError(400, 'Student name is required.');
  }
  if (!studentEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail)) {
    throw new ApiError(400, 'Valid student email is required.');
  }
  if (!programSlot) {
    throw new ApiError(400, 'Program slot (month & year) is required.');
  }
  if (!Number.isFinite(amountInr) || amountInr < 100 || amountInr > 500000) {
    throw new ApiError(400, 'Amount must be between INR 100 and INR 500,000.');
  }

  const id = newId();
  const nowIso = new Date().toISOString();

  const { paymentLinkId, paymentUrl } = await callRazorpayPaymentLinkApi(
    {
      onboardingId: id,
      studentName,
      studentEmail,
      studentPhone,
      programSlot,
      amountInr,
    },
    customFetch
  );

  await query(
    `INSERT INTO onboarding_payments (
      id, student_name, student_email, student_phone, program_slot, amount_inr, note,
      status, razorpay_payment_link_id, razorpay_payment_url, created_by, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9, $10, $11, $11)`,
    [
      id,
      studentName,
      studentEmail,
      studentPhone,
      programSlot,
      amountInr,
      note,
      paymentLinkId,
      paymentUrl,
      actor.email,
      nowIso,
    ]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ONBOARDING_CREATED',
    target: studentEmail,
    details: { onboardingId: id, programSlot, amountInr, paymentLinkId },
  });

  const created = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [id]);
  return mapOnboardingRow(created);
}

export async function regenerateOnboardingPaymentLink(actor, onboardingId, customFetch = null) {
  const existing = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [onboardingId]);
  if (!existing) throw new ApiError(404, 'Onboarding record not found.');
  if (existing.status === 'paid') {
    throw new ApiError(400, 'This onboarding is already paid.');
  }

  const { paymentLinkId, paymentUrl } = await callRazorpayPaymentLinkApi(
    {
      onboardingId: existing.id,
      studentName: existing.student_name,
      studentEmail: existing.student_email,
      studentPhone: existing.student_phone,
      programSlot: existing.program_slot,
      amountInr: existing.amount_inr,
    },
    customFetch
  );

  const nowIso = new Date().toISOString();
  await query(
    `UPDATE onboarding_payments
     SET status = 'pending', razorpay_payment_link_id = $1, razorpay_payment_url = $2, updated_at = $3
     WHERE id = $4`,
    [paymentLinkId, paymentUrl, nowIso, existing.id]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ONBOARDING_LINK_REGENERATED',
    target: existing.student_email,
    details: { onboardingId: existing.id, paymentLinkId },
  });

  const updated = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [existing.id]);
  return mapOnboardingRow(updated);
}

export async function cancelOnboardingPayment(actor, onboardingId, customFetch = null) {
  const existing = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [onboardingId]);
  if (!existing) throw new ApiError(404, 'Onboarding record not found.');
  if (existing.status === 'paid') {
    throw new ApiError(400, 'Cannot cancel a paid onboarding.');
  }

  // Best-effort cancel on Razorpay if configured
  const cfg = getRazorpayConfigStatus();
  if (cfg.configured && existing.razorpay_payment_link_id) {
    try {
      const { keyId, keySecret } = getRazorpayCredentials();
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const fetcher = customFetch || fetch;
      await fetcher(`${RAZORPAY_API_BASE}/payment_links/${existing.razorpay_payment_link_id}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}` },
      });
    } catch {
      // non-blocking remote cancel
    }
  }

  const nowIso = new Date().toISOString();
  await query(
    "UPDATE onboarding_payments SET status = 'cancelled', updated_at = $1 WHERE id = $2",
    [nowIso, existing.id]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ONBOARDING_CANCELLED',
    target: existing.student_email,
    details: { onboardingId: existing.id },
  });

  const updated = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [existing.id]);
  return mapOnboardingRow(updated);
}

export async function markOnboardingPaidOffline(actor, onboardingId, note = '') {
  const existing = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [onboardingId]);
  if (!existing) throw new ApiError(404, 'Onboarding record not found.');
  if (existing.status === 'paid') {
    return mapOnboardingRow(existing);
  }

  const nowIso = new Date().toISOString();
  const mergedNote = note ? `${existing.note ? `${existing.note} | ` : ''}Offline: ${note}` : existing.note;

  await query(
    `UPDATE onboarding_payments
     SET status = 'paid',
         razorpay_payment_id = 'offline_manual',
         paid_at = $1,
         note = $2,
         updated_at = $1
     WHERE id = $3`,
    [nowIso, mergedNote, existing.id]
  );

  const updated = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [existing.id]);
  await linkUserByEmailToPaidOnboarding(updated);
  await notifyAllAdmins(
    `Onboarding Paid (Offline): ${updated.student_name}`,
    `${updated.student_email} marked paid (INR ${updated.amount_inr}, ${updated.program_slot}).`
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ONBOARDING_MARKED_PAID_OFFLINE',
    target: existing.student_email,
    details: { onboardingId: existing.id, amountInr: existing.amount_inr },
  });

  return mapOnboardingRow(await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [existing.id]));
}

/**
 * Verifies Razorpay HMAC SHA256 signature against RAW request bytes, enforces amount & onboarding_id
 * match against Postgres, marks paid idempotently, links student if registered, and notifies admins.
 */
export async function handleRazorpayWebhook(rawBodyBuffer, signatureHeader) {
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) {
    throw new ApiError(503, 'RAZORPAY_WEBHOOK_SECRET is not configured on server.');
  }

  const rawBuf = Buffer.isBuffer(rawBodyBuffer)
    ? rawBodyBuffer
    : Buffer.from(String(rawBodyBuffer || ''), 'utf8');
  const providedSig = String(signatureHeader || '').trim();
  if (!providedSig) {
    throw new ApiError(401, 'Missing X-Razorpay-Signature header.');
  }

  const expectedSig = crypto.createHmac('sha256', webhookSecret).update(rawBuf).digest('hex');
  const sigA = Buffer.from(expectedSig, 'hex');
  const sigB = Buffer.from(providedSig, 'hex');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    throw new ApiError(401, 'Invalid Razorpay webhook signature.');
  }

  let event;
  try {
    event = JSON.parse(rawBuf.toString('utf8'));
  } catch {
    throw new ApiError(400, 'Malformed Razorpay webhook JSON payload.');
  }

  const eventName = String(event?.event || '');
  const supported = new Set(['payment_link.paid', 'payment.captured', 'qr_code.credited']);
  if (!supported.has(eventName)) {
    return { ok: true, ignored: true, event: eventName };
  }

  const plEntity = event?.payload?.payment_link?.entity;
  const payEntity = event?.payload?.payment?.entity;
  const qrEntity = event?.payload?.qr_code?.entity;

  const onboardingId =
    plEntity?.notes?.onboarding_id ||
    payEntity?.notes?.onboarding_id ||
    qrEntity?.notes?.onboarding_id ||
    '';
  const subscriptionOrderId =
    plEntity?.notes?.subscription_order_id ||
    payEntity?.notes?.subscription_order_id ||
    qrEntity?.notes?.subscription_order_id ||
    '';
  const paymentLinkId = plEntity?.id || '';
  const paymentId = String(payEntity?.id || plEntity?.payments?.[0]?.payment_id || 'razorpay_paid');
  const paidPaise = Number(
    payEntity?.amount ?? plEntity?.amount_paid ?? plEntity?.amount ?? qrEntity?.payments_amount_received ?? 0
  );

  if (subscriptionOrderId) {
    const subRes = await activateSubscriptionOrderFromWebhook({
      orderId: subscriptionOrderId,
      paymentId,
      paidPaise,
    });
    if (subRes) return subRes;
  }

  let record = null;
  if (onboardingId) {
    record = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [onboardingId]);
  }
  if (!record && paymentLinkId) {
    record = await queryOne('SELECT * FROM onboarding_payments WHERE razorpay_payment_link_id = $1', [
      paymentLinkId,
    ]);
  }
  if (!record) {
    throw new ApiError(404, 'Matching onboarding payment record not found.');
  }

  // Idempotent return if already marked paid
  if (record.status === 'paid') {
    return { ok: true, idempotent: true, onboardingId: record.id };
  }

  const expectedPaise = Number(record.amount_inr) * 100;
  if (!Number.isFinite(paidPaise) || paidPaise < expectedPaise) {
    throw new ApiError(
      400,
      `Paid amount mismatch (expected >= ${expectedPaise} paise, got ${paidPaise}).`
    );
  }

  const nowIso = new Date().toISOString();
  await query(
    `UPDATE onboarding_payments
     SET status = 'paid',
         razorpay_payment_id = $1,
         paid_at = $2,
         updated_at = $2
     WHERE id = $3`,
    [paymentId, nowIso, record.id]
  );

  const updated = await queryOne('SELECT * FROM onboarding_payments WHERE id = $1', [record.id]);
  await linkUserByEmailToPaidOnboarding(updated);
  await notifyAllAdmins(
    `Payment Received: ${updated.student_name}`,
    `INR ${updated.amount_inr} received for ${updated.program_slot} (${updated.student_email}).`
  );

  await recordAuditLog({
    actorEmail: 'razorpay_webhook',
    actorRole: 'system',
    action: 'ONBOARDING_PAID_WEBHOOK',
    target: updated.student_email,
    details: { onboardingId: updated.id, paymentId, amountInr: updated.amount_inr, event: eventName },
  });

  return { ok: true, onboardingId: updated.id, status: 'paid' };
}
