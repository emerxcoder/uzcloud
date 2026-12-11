(function () {
  'use strict';

  const {
    apiRequest,
    formatBytes,
    formatUzs,
    formatDate,
    formatShortDate,
    escapeHtml,
    showToast,
  } = window.UzCloudAPI;

  let overviewData = null;

  const loginScreen = document.getElementById('admin-login-screen');
  const consoleScreen = document.getElementById('admin-console-screen');

  function openModal(id) {
    document.getElementById(id)?.classList.add('open');
  }
  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
  }

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.remove('open');
    });
  });

  async function loadOverview() {
    const data = await apiRequest('/api/admin/overview');
    overviewData = data;
    loginScreen.classList.add('hidden');
    consoleScreen.classList.remove('hidden');
    renderOverview();
  }

  function renderOverview() {
    const d = overviewData;
    if (!d) return;

    document.getElementById('admin-name-badge').textContent = d.admin.username;
    if (d.privacyGuarantee && d.privacyGuarantee.note) {
      document.getElementById('privacy-note-text').textContent = d.privacyGuarantee.note;
    }

    const s = d.stats;
    document.getElementById('adm-kpi-users').textContent = s.totalUsers;
    document.getElementById('adm-kpi-buckets').textContent = `${s.totalBuckets} ta bucket · ${s.totalEncryptedObjects} ta shifrlangan obyekt`;

    document.getElementById('adm-kpi-allocated').textContent = formatBytes(s.totalAllocatedBytes);
    document.getElementById('adm-kpi-alloc-breakdown').textContent =
      `Bonus: ${formatBytes(s.totalBonusBytes)} · Pullik: ${formatBytes(s.totalMonthlyBytes + s.totalPermanentBytes)}`;

    document.getElementById('adm-kpi-used').textContent = formatBytes(s.totalUsedBytes);
    document.getElementById('adm-kpi-free').textContent = `Bo'sh joy: ${formatBytes(s.totalFreeBytes)}`;

    document.getElementById('adm-kpi-revenue').textContent = formatUzs(s.totalRevenueUzs);
    document.getElementById('adm-kpi-rev-breakdown').textContent =
      `Oylik: ${formatUzs(s.monthlyRevenueUzs)} · Doimiy: ${formatUzs(s.permanentRevenueUzs)}`;

    const allocTotal = Math.max(1, s.totalAllocatedBytes);
    document.getElementById('adm-total-alloc-badge').textContent = formatBytes(s.totalAllocatedBytes);
    document.getElementById('adm-seg-bonus').style.width = `${(s.totalBonusBytes / allocTotal) * 100}%`;
    document.getElementById('adm-seg-monthly').style.width = `${(s.totalMonthlyBytes / allocTotal) * 100}%`;
    document.getElementById('adm-seg-permanent').style.width = `${(s.totalPermanentBytes / allocTotal) * 100}%`;

    document.getElementById('adm-lbl-bonus').textContent = `Bonus: ${formatBytes(s.totalBonusBytes)}`;
    document.getElementById('adm-lbl-monthly').textContent = `Oylik: ${formatBytes(s.totalMonthlyBytes)}`;
    document.getElementById('adm-lbl-permanent').textContent = `Doimiy: ${formatBytes(s.totalPermanentBytes)}`;

    const usedPct = s.totalAllocatedBytes > 0 ? (s.totalUsedBytes / s.totalAllocatedBytes) * 100 : 0;
    document.getElementById('adm-used-pct-badge').textContent = `${usedPct.toFixed(1)}% band`;
    document.getElementById('adm-seg-used').style.width = `${Math.min(100, usedPct)}%`;
    document.getElementById('adm-seg-free').style.width = `${Math.max(0, 100 - usedPct)}%`;
    document.getElementById('adm-lbl-used').textContent = formatBytes(s.totalUsedBytes);
    document.getElementById('adm-lbl-free').textContent = formatBytes(s.totalFreeBytes);

    renderUsersTable();
    renderPurchasesTable();
  }

  function renderUsersTable() {
    const tbody = document.getElementById('admin-users-tbody');
    const q = (document.getElementById('admin-user-search').value || '').trim().toLowerCase();
    const list = (overviewData.users || []).filter(
      (u) => !q || u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:28px; color:var(--ink-muted);">Ro'yxatdan o'tgan foydalanuvchilar topilmadi</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((u) => {
        const st = u.storage;
        const bonusTag = st.bonusActive
          ? `<span class="tag tag-emerald">500 MB (${st.bonusDaysRemaining} kun)</span>`
          : `<span class="tag tag-rose">Tugagan</span>`;
        return `
          <tr>
            <td>
              <div style="font-weight:700; color:var(--ink);">${escapeHtml(u.username)}</div>
              <div style="font-size:0.77rem; color:var(--ink-muted);">${escapeHtml(u.email)}</div>
            </td>
            <td class="tabular" style="white-space:nowrap;">${formatDate(u.createdAt)}</td>
            <td>${bonusTag}</td>
            <td class="tabular">${formatBytes(st.monthlyBytes)}</td>
            <td class="tabular">${formatBytes(st.permanentBytes)}</td>
            <td class="tabular"><strong>${formatBytes(st.totalBytes)}</strong></td>
            <td>
              <div class="tabular" style="font-size:0.8rem;">
                <strong>${formatBytes(st.usedBytes)}</strong>
                <span style="color:var(--ink-muted);">/ ${formatBytes(st.freeBytes)} bo'sh (${st.usedPercent}%)</span>
              </div>
              <div class="mini-progress">
                <div class="mini-progress-fill" style="width:${Math.min(100, st.usedPercent)}%"></div>
              </div>
            </td>
            <td>
              <span class="tag tag-neutral">${st.bucketCount} bucket</span>
              <span class="tag tag-emerald" style="margin-top:4px;">${st.objectCount} shifrlangan</span>
            </td>
            <td>
              <button class="btn btn-secondary btn-sm" data-inspect-user="${u.id}">Batafsil</button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-inspect-user]').forEach((btn) => {
      btn.addEventListener('click', () => inspectUser(btn.getAttribute('data-inspect-user')));
    });
  }

  function renderPurchasesTable() {
    const purchases = overviewData.recentPurchases || [];
    document.getElementById('adm-purchases-count').textContent = `${purchases.length} ta xarid`;
    const tbody = document.getElementById('admin-purchases-tbody');

    if (purchases.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--ink-muted);">Hali pullik xotira xaridlari amalga oshirilmagan</td></tr>`;
      return;
    }

    tbody.innerHTML = purchases
      .map(
        (p) => `
        <tr>
          <td>
            <strong>${escapeHtml(p.username)}</strong>
            <div style="font-size:0.75rem; color:var(--ink-muted);">${escapeHtml(p.email)}</div>
          </td>
          <td>${escapeHtml(p.plan_label)}</td>
          <td><span class="tag ${p.plan_type === 'permanent' ? 'tag-brand' : 'tag-teal'}">${p.plan_type === 'permanent' ? 'Doimiy' : 'Oylik'}</span></td>
          <td class="tabular">${formatBytes(p.storage_bytes)}</td>
          <td class="tabular"><strong style="color:var(--emerald);">${formatUzs(p.price_uzs)}</strong></td>
          <td class="tabular">${formatDate(p.purchased_at)}</td>
          <td>${p.plan_type === 'permanent' ? '<span class="tag tag-emerald">Umrbod</span>' : formatShortDate(p.expires_at)}</td>
        </tr>
      `
      )
      .join('');
  }

  async function inspectUser(userId) {
    try {
      const data = await apiRequest(`/api/admin/users/${userId}`);
      const u = data.user;
      const q = data.quota;
      const telemetry = data.encryptedTelemetry || [];

      document.getElementById('modal-admin-user-title').textContent = `${u.username} — Xotira hisoboti`;

      const purchasesHtml =
        q.purchases.length === 0
          ? `<p style="font-size:0.84rem; color:var(--ink-muted);">Hali pullik tarif sotib olmagan.</p>`
          : `<table class="admin-table">
               <thead><tr><th>Tarif</th><th>Turi</th><th>Hajm</th><th>Summa</th><th>Muddat</th></tr></thead>
               <tbody>
                 ${q.purchases
                   .map(
                     (p) => `<tr>
                       <td>${escapeHtml(p.plan_label)}</td>
                       <td>${p.plan_type === 'permanent' ? 'Doimiy' : 'Oylik'}</td>
                       <td class="tabular">${formatBytes(p.storage_bytes)}</td>
                       <td class="tabular"><strong>${formatUzs(p.price_uzs)}</strong></td>
                       <td>${p.plan_type === 'permanent' ? 'Umrbod' : formatShortDate(p.expires_at)}</td>
                     </tr>`
                   )
                   .join('')}
               </tbody>
             </table>`;

      const telemetryHtml =
        telemetry.length === 0
          ? `<p style="font-size:0.84rem; color:var(--ink-muted);">Foydalanuvchi hali shifrlangan obyekt yuklamagan.</p>`
          : `<table class="admin-table">
               <thead><tr><th>Obyekt ID</th><th>Nomi va Mazmuni</th><th>Hajmi</th><th>Sana</th></tr></thead>
               <tbody>
                 ${telemetry
                   .map(
                     (t) => `<tr>
                       <td><code style="font-family:var(--font-mono); font-size:0.76rem;">${escapeHtml(t.id.slice(0, 14))}...</code></td>
                       <td><span class="tag tag-emerald">AES-256-GCM (Yopiq)</span></td>
                       <td class="tabular">${formatBytes(t.size_bytes)}</td>
                       <td class="tabular">${formatDate(t.created_at)}</td>
                     </tr>`
                   )
                   .join('')}
               </tbody>
             </table>`;

      document.getElementById('modal-admin-user-body').innerHTML = `
        <div class="alert alert-success">
          <span>Zero-Knowledge cheklovi: Administrator foydalanuvchining fayl nomlari, tavsiflari va mazmunini ko'ra olmaydi — faqat xotira hajmi va shifrlangan blok statistikasi ko'rsatiladi.</span>
        </div>

        <div class="user-detail-grid">
          <div class="detail-box"><span>Email</span><strong>${escapeHtml(u.email)}</strong></div>
          <div class="detail-box"><span>Jami xotira</span><strong class="tabular">${formatBytes(q.totalBytes)}</strong></div>
          <div class="detail-box"><span>Band / Bo'sh</span><strong class="tabular">${formatBytes(q.usedBytes)} / ${formatBytes(q.freeBytes)}</strong></div>
          <div class="detail-box"><span>Bonus (500 MB)</span><strong>${q.bonusActive ? `Faol (${q.bonusDaysRemaining} kun)` : 'Tugagan'}</strong></div>
          <div class="detail-box"><span>Oylik / Doimiy</span><strong class="tabular">${formatBytes(q.monthlyBytes)} / ${formatBytes(q.permanentBytes)}</strong></div>
          <div class="detail-box"><span>Bucket / Obyekt</span><strong class="tabular">${q.bucketCount} / ${q.objectCount}</strong></div>
        </div>

        <h4 style="margin:14px 0 8px; font-size:0.92rem;">Xarid qilingan tariflar (UZS)</h4>
        <div class="table-wrap" style="margin-bottom:16px;">${purchasesHtml}</div>

        <h4 style="margin:14px 0 8px; font-size:0.92rem;">Shifrlangan obyektlar telemetriyasi (faqat hajm)</h4>
        <div class="table-wrap">${telemetryHtml}</div>
      `;

      openModal('modal-admin-user');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.getElementById('admin-user-search').addEventListener('input', renderUsersTable);
  document.getElementById('btn-admin-refresh').addEventListener('click', async () => {
    try {
      await loadOverview();
      showToast("Ma'lumotlar yangilandi", 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-admin-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('admin-login-error');
    errBox.classList.add('hidden');
    const username = document.getElementById('admin-username').value.trim();
    const password = document.getElementById('admin-password').value;

    const btn = document.getElementById('btn-admin-submit');
    btn.disabled = true;

    try {
      await apiRequest('/api/admin/login', {
        method: 'POST',
        body: { username, password },
      });
      await loadOverview();
      showToast('UzCloud Admin Konsoliga xush kelibsiz', 'success');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('btn-admin-logout').addEventListener('click', async () => {
    try {
      await apiRequest('/api/admin/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    overviewData = null;
    consoleScreen.classList.add('hidden');
    loginScreen.classList.remove('hidden');
    document.getElementById('form-admin-login').reset();
  });

  loadOverview().catch(() => {
    loginScreen.classList.remove('hidden');
    consoleScreen.classList.add('hidden');
  });
})();
