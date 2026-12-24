import {PAID_PLAN_LIST} from './plans.js';

export const rosterPlans = [{id:'free', name:'Free'}, ...PAID_PLAN_LIST];

export function countPlans(students) {
  const counts = Object.fromEntries(rosterPlans.map(({id}) => [id, 0]));
  for (const student of students) {
    const id = student.planId || 'free';
    if (Object.hasOwn(counts, id)) counts[id]++;
  }
  return counts;
}

// Manual receipts are whole rupees. Never coerce an empty field into a waiver.
export function receiptAmount(value, listPrice) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  if (!/^\d+$/.test(String(value))) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount <= listPrice ? amount : null;
}
