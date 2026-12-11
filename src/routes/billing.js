'use strict';

const { generateId } = require('../crypto');
const { PLANS, getPlanById, calculateUserQuota } = require('../pricing');
const { getAuthenticatedUser, sendJson, readJsonBody } = require('../auth');

async function handleBillingRoutes(db, req, res, pathname) {
  // Public endpoint to list all monthly & permanent storage plans in UZS
  if (req.method === 'GET' && pathname === '/api/plans') {
    return sendJson(res, 200, { currency: 'UZS', plans: PLANS });
  }

  if (!pathname.startsWith('/api/billing')) return false;

  const user = getAuthenticatedUser(db, req);
  if (!user) {
    return sendJson(res, 401, { error: 'Avtorizatsiya talab qilinadi' });
  }

  // Purchase a monthly or permanent storage plan
  if (req.method === 'POST' && pathname === '/api/billing/purchase') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: "Noto'g'ri so'rov formati" });
    }

    const plan = getPlanById(body.planId);
    if (!plan) {
      return sendJson(res, 404, { error: 'Tanlangan tarif topilmadi' });
    }

    const paymentMethod = String(body.paymentMethod || 'Uzcard').slice(0, 32);
    const rawCard = String(body.cardNumber || '').replace(/\D/g, '');
    if (rawCard.length < 12 || rawCard.length > 19) {
      return sendJson(res, 400, {
        error: "Yaroqli karta raqamini kiriting (16 ta raqam)",
      });
    }
    const cardLast4 = rawCard.slice(-4);

    const now = new Date();
    const expiresAt =
      plan.type === 'monthly'
        ? new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

    const purchaseId = generateId();

    const cols = db
      .prepare('PRAGMA table_info(storage_purchases)')
      .all()
      .map((c) => c.name);

    if (cols.includes('price_usd')) {
      db.prepare(
        `INSERT INTO storage_purchases
         (id, user_id, plan_id, plan_type, plan_label, storage_bytes, price_usd, price_uzs, payment_method, card_last4, purchased_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        purchaseId,
        user.id,
        plan.id,
        plan.type,
        plan.label,
        plan.bytes,
        0,
        plan.priceUzs,
        paymentMethod,
        cardLast4,
        now.toISOString(),
        expiresAt
      );
    } else {
      db.prepare(
        `INSERT INTO storage_purchases
         (id, user_id, plan_id, plan_type, plan_label, storage_bytes, price_uzs, payment_method, card_last4, purchased_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        purchaseId,
        user.id,
        plan.id,
        plan.type,
        plan.label,
        plan.bytes,
        plan.priceUzs,
        paymentMethod,
        cardLast4,
        now.toISOString(),
        expiresAt
      );
    }

    const quota = calculateUserQuota(db, user.id);

    return sendJson(res, 201, {
      message: `${plan.label} tarifi muvaffaqiyatli faollashtirildi!`,
      purchase: {
        id: purchaseId,
        planId: plan.id,
        planType: plan.type,
        planLabel: plan.label,
        storageBytes: plan.bytes,
        priceUzs: plan.priceUzs,
        paymentMethod,
        cardLast4,
        purchasedAt: now.toISOString(),
        expiresAt,
      },
      quota,
    });
  }

  // Get purchase history
  if (req.method === 'GET' && pathname === '/api/billing/history') {
    const quota = calculateUserQuota(db, user.id);
    return sendJson(res, 200, {
      currency: 'UZS',
      purchases: quota.purchases,
      totalSpentUzs: quota.totalSpentUzs,
    });
  }

  return false;
}

module.exports = { handleBillingRoutes };
