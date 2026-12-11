'use strict';

const MB = 1024 * 1024;
const GB = 1024 * 1024 * 1024;

const BONUS_BYTES = 500 * MB; // 500 MB
const BONUS_DAYS = 30; // 1 month

/**
 * UzCloud tariffs in Uzbek So'm (UZS)
 * - Monthly (Oylik — 30 kun, arzonroq):
 *     1 GB  = 10 000 so'm
 *     5 GB  = 40 000 so'm
 *     10 GB = 70 000 so'm
 *     25 GB = 150 000 so'm
 *     50 GB = 250 000 so'm
 * - Permanent (Doimiy — umrbod, bir martalik to'lov):
 *     1 GB  = 45 000 so'm
 *     5 GB  = 160 000 so'm
 *     10 GB = 275 000 so'm
 *     25 GB = 490 000 so'm
 *     50 GB = 790 000 so'm
 */
const PLANS = [
  // Oylik (Monthly) plans
  {
    id: 'monthly_1gb',
    type: 'monthly',
    label: '1 GB Oylik',
    gb: 1,
    bytes: 1 * GB,
    priceUzs: 10000,
    durationDays: 30,
    badge: "Boshlang'ich",
    saving: null,
    description: 'Shaxsiy hujjatlar va muhim fayllarni shifrlab saqlash uchun qulay oylik paket',
  },
  {
    id: 'monthly_5gb',
    type: 'monthly',
    label: '5 GB Oylik',
    gb: 5,
    bytes: 5 * GB,
    priceUzs: 40000,
    durationDays: 30,
    badge: 'Ommabop',
    saving: '20% tejamkor',
    description: 'Rasmlar, loyiha fayllari va kundalik zaxira nusxalar uchun optimal hajm',
  },
  {
    id: 'monthly_10gb',
    type: 'monthly',
    label: '10 GB Oylik',
    gb: 10,
    bytes: 10 * GB,
    priceUzs: 70000,
    durationDays: 30,
    badge: 'Tavsiya etiladi',
    saving: '30% tejamkor',
    description: "Ko'plab bucketlar va katta hajmli media arxivlar uchun muvozanatli tanlov",
  },
  {
    id: 'monthly_25gb',
    type: 'monthly',
    label: '25 GB Oylik',
    gb: 25,
    bytes: 25 * GB,
    priceUzs: 150000,
    durationDays: 30,
    badge: 'Pro',
    saving: '40% tejamkor',
    description: 'Dizaynerlar, dasturchilar va katta ishchi loyihalar uchun yuqori sig\'im',
  },
  {
    id: 'monthly_50gb',
    type: 'monthly',
    label: '50 GB Oylik',
    gb: 50,
    bytes: 50 * GB,
    priceUzs: 250000,
    durationDays: 30,
    badge: 'Biznes',
    saving: '50% tejamkor',
    description: 'Maksimal hajmdagi korporativ va shaxsiy shifrlangan bulut xotirasi',
  },

  // Doimiy (Permanent / Lifetime) plans
  {
    id: 'permanent_1gb',
    type: 'permanent',
    label: '1 GB Doimiy',
    gb: 1,
    bytes: 1 * GB,
    priceUzs: 45000,
    durationDays: null,
    badge: 'Umrbod',
    saving: 'Bir martalik',
    description: "Bir marta to'lang va 1 GB shifrlangan xotiradan muddatsiz foydalaning",
  },
  {
    id: 'permanent_5gb',
    type: 'permanent',
    label: '5 GB Doimiy',
    gb: 5,
    bytes: 5 * GB,
    priceUzs: 160000,
    durationDays: null,
    badge: 'Tejamkor',
    saving: 'Oylik to\'lovsiz',
    description: "Oylik to'lovlarsiz 5 GB doimiy bulutli xotira — shaxsiy arxiv uchun qulay",
  },
  {
    id: 'permanent_10gb',
    type: 'permanent',
    label: '10 GB Doimiy',
    gb: 10,
    bytes: 10 * GB,
    priceUzs: 275000,
    durationDays: null,
    badge: 'Eng foydali',
    saving: 'Eng ko\'p tanlangan',
    description: 'Uzoq muddatli rasmlar, hujjatlar va muhim fayllar uchun abadiy bulut joyi',
  },
  {
    id: 'permanent_25gb',
    type: 'permanent',
    label: '25 GB Doimiy',
    gb: 25,
    bytes: 25 * GB,
    priceUzs: 490000,
    durationDays: null,
    badge: 'Pro Umrbod',
    saving: 'Katta tejam',
    description: '25 GB muddatsiz S3 obyekt xotirasi — bir martalik xarid bilan to\'liq erkinlik',
  },
  {
    id: 'permanent_50gb',
    type: 'permanent',
    label: '50 GB Doimiy',
    gb: 50,
    bytes: 50 * GB,
    priceUzs: 790000,
    durationDays: null,
    badge: 'Maksimal',
    saving: 'Eng yuqori qiymat',
    description: '50 GB doimiy bulut xotirasi — abadiy saqlash va zero-knowledge kafolat',
  },
];

function getPlanById(planId) {
  return PLANS.find((p) => p.id === planId) || null;
}

/**
 * Calculate live storage quota breakdown for a user.
 */
function calculateUserQuota(db, userId) {
  const nowIso = new Date().toISOString();
  const user = db
    .prepare(
      'SELECT id, bonus_bytes, bonus_expires_at, created_at FROM users WHERE id = ?'
    )
    .get(userId);

  if (!user) return null;

  const bonusActive = user.bonus_expires_at > nowIso;
  const activeBonusBytes = bonusActive ? Number(user.bonus_bytes) : 0;

  const purchases = db
    .prepare(
      `SELECT id, plan_id, plan_type, plan_label, storage_bytes, price_uzs,
              payment_method, card_last4, purchased_at, expires_at
       FROM storage_purchases
       WHERE user_id = ?
       ORDER BY purchased_at DESC`
    )
    .all(userId);

  let monthlyBytes = 0;
  let permanentBytes = 0;
  let totalSpentUzs = 0;
  const activePlans = [];

  for (const p of purchases) {
    totalSpentUzs += Number(p.price_uzs || 0);
    const isPermanent = p.plan_type === 'permanent';
    const isActive = isPermanent || (p.expires_at && p.expires_at > nowIso);

    if (isActive) {
      if (isPermanent) {
        permanentBytes += Number(p.storage_bytes);
      } else {
        monthlyBytes += Number(p.storage_bytes);
      }
      activePlans.push({ ...p, active: true });
    }
  }

  const usageRow = db
    .prepare(
      `SELECT COALESCE(SUM(size_bytes), 0) AS used_bytes, COUNT(*) AS object_count
       FROM objects
       WHERE user_id = ?`
    )
    .get(userId);

  const bucketRow = db
    .prepare('SELECT COUNT(*) AS bucket_count FROM buckets WHERE user_id = ?')
    .get(userId);

  const totalBytes = activeBonusBytes + monthlyBytes + permanentBytes;
  const usedBytes = Number(usageRow.used_bytes || 0);
  const freeBytes = Math.max(0, totalBytes - usedBytes);
  const usedPercent = totalBytes > 0 ? Math.min(100, (usedBytes / totalBytes) * 100) : 0;

  const msRemaining = bonusActive
    ? Math.max(0, new Date(user.bonus_expires_at).getTime() - Date.now())
    : 0;
  const bonusDaysRemaining = Math.ceil(msRemaining / (24 * 60 * 60 * 1000));

  return {
    bonusBytes: activeBonusBytes,
    bonusOriginalBytes: Number(user.bonus_bytes),
    bonusActive,
    bonusExpiresAt: user.bonus_expires_at,
    bonusDaysRemaining,
    monthlyBytes,
    permanentBytes,
    totalBytes,
    usedBytes,
    freeBytes,
    usedPercent: Number(usedPercent.toFixed(2)),
    objectCount: Number(usageRow.object_count || 0),
    bucketCount: Number(bucketRow.bucket_count || 0),
    totalSpentUzs: Math.round(totalSpentUzs),
    activePlans,
    purchases,
  };
}

module.exports = {
  MB,
  GB,
  BONUS_BYTES,
  BONUS_DAYS,
  PLANS,
  getPlanById,
  calculateUserQuota,
};
