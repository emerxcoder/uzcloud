(function () {
  'use strict';

  const {
    apiRequest,
    renderIcon,
    formatBytes,
    formatUzs,
    formatDate,
    formatShortDate,
    escapeHtml,
    showToast,
  } = window.UzCloudAPI;
  const UzCloudCrypto = window.UzCloudCrypto;

  const BUCKET_ICON_KEYS = ['folder', 'image', 'file', 'video', 'music', 'shield', 'briefcase', 'archive'];

  const state = {
    user: null,
    vaultKey: null,
    quota: null,
    buckets: [],
    objects: [],
    plans: [],
    activeView: 'overview',
    selectedBucketId: null,
    activeBillingTab: 'monthly',
    bucketIcon: 'folder',
    bucketColor: '#1d4ed8',
    previewObject: null,
    previewBlobUrl: null,
  };

  function openModal(id) {
    document.getElementById(id)?.classList.add('open');
  }
  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
    if (id === 'modal-preview' && state.previewBlobUrl) {
      URL.revokeObjectURL(state.previewBlobUrl);
      state.previewBlobUrl = null;
    }
  }

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd && bd.id !== 'modal-unlock') closeModal(bd.id);
    });
  });

  function getFileIconKey(mime, name) {
    const m = (mime || '').toLowerCase();
    const n = (name || '').toLowerCase();
    if (m.startsWith('image/')) return 'image';
    if (m.startsWith('video/')) return 'video';
    if (m.startsWith('audio/')) return 'music';
    if (m.includes('zip') || m.includes('tar') || n.endsWith('.zip') || n.endsWith('.rar')) return 'archive';
    return 'file';
  }

  // Build SVG icon picker options in Bucket modal
  function initIconPicker() {
    const picker = document.getElementById('bucket-icon-picker');
    picker.innerHTML = BUCKET_ICON_KEYS.map(
      (key) => `<button type="button" class="preset-chip" data-icon="${key}" title="${key}">${renderIcon(key)}</button>`
    ).join('');
    picker.querySelectorAll('[data-icon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bucketIcon = btn.getAttribute('data-icon');
        syncBucketPickerUI();
      });
    });
  }

  function switchView(view) {
    state.activeView = view;
    ['overview', 'storage', 'billing'].forEach((v) => {
      document.getElementById(`view-${v}`).classList.toggle('hidden', v !== view);
    });
    document.querySelectorAll('.rail-link[data-view]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-view') === view);
    });
    const titles = {
      overview: ['Bulut Xotira Boshqaruvi', "Band va bo'sh joy diagrammasi hamda faol tariflaringiz"],
      storage: ['S3 Bucketlar va Shifrlangan Fayllar', "Har bir fayl va tavsif qurilmangizda AES-256-GCM bilan shifrlanadi"],
      billing: ["Tariflar va To'lov (O'zbek so'mida)", 'Oylik arzonroq yoki umrbod doimiy bulut xotirasi'],
    };
    document.getElementById('page-title').textContent = titles[view][0];
    document.getElementById('page-subtitle').textContent = titles[view][1];
  }

  document.querySelectorAll('.rail-link[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.getAttribute('data-view')));
  });
  document.getElementById('btn-go-billing').addEventListener('click', () => switchView('billing'));
  document.getElementById('btn-view-all-storage').addEventListener('click', () => {
    state.selectedBucketId = null;
    switchView('storage');
    renderBuckets();
    renderFiles();
  });

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    UzCloudCrypto.clearSessionVaultKey();
    window.location.href = '/';
  }
  document.getElementById('btn-logout').addEventListener('click', handleLogout);
  document.getElementById('btn-unlock-logout').addEventListener('click', handleLogout);

  async function decryptVaultData(rawBuckets, rawObjects) {
    const key = state.vaultKey;
    const buckets = [];
    for (const b of rawBuckets) {
      const name = await UzCloudCrypto.decryptText(key, b.encrypted_name, b.name_iv);
      const description = b.encrypted_description
        ? await UzCloudCrypto.decryptText(key, b.encrypted_description, b.desc_iv)
        : '';
      buckets.push({
        id: b.id,
        name,
        description,
        icon: b.icon || 'folder',
        color: b.color || '#1d4ed8',
        createdAt: b.created_at,
        objectCount: Number(b.object_count || 0),
        usedBytes: Number(b.used_bytes || 0),
      });
    }

    const objects = [];
    for (const o of rawObjects) {
      const name = await UzCloudCrypto.decryptText(key, o.encrypted_name, o.name_iv);
      const description = o.encrypted_description
        ? await UzCloudCrypto.decryptText(key, o.encrypted_description, o.desc_iv)
        : '';
      const mime = await UzCloudCrypto.decryptText(key, o.encrypted_mime, o.mime_iv);
      objects.push({
        id: o.id,
        bucketId: o.bucket_id,
        name,
        description,
        mime,
        fileIv: o.file_iv,
        sizeBytes: Number(o.size_bytes),
        ciphertextBytes: Number(o.ciphertext_bytes),
        checksum: o.checksum_sha256,
        createdAt: o.created_at,
        updatedAt: o.updated_at,
      });
    }

    state.buckets = buckets;
    state.objects = objects;
  }

  async function refreshAll() {
    const [overview, plansRes] = await Promise.all([
      apiRequest('/api/storage/overview'),
      apiRequest('/api/plans'),
    ]);
    state.quota = overview.quota;
    state.plans = plansRes.plans || [];
    await decryptVaultData(overview.buckets || [], overview.objects || []);
    renderAll();
  }

  function renderAll() {
    renderSidebarAndKPIs();
    renderCharts();
    renderBuckets();
    renderFiles();
    renderPlans();
    renderBillingHistory();
  }

  function renderSidebarAndKPIs() {
    const q = state.quota;
    const u = state.user;
    if (!q || !u) return;

    document.getElementById('user-avatar').textContent = (u.username[0] || 'U').toUpperCase();
    document.getElementById('sidebar-username').textContent = u.username;
    document.getElementById('sidebar-email').textContent = u.email;
    document.getElementById('nav-obj-count').textContent = q.objectCount;

    document.getElementById('sidebar-quota-pct').textContent = `${q.usedPercent}%`;
    document.getElementById('sidebar-quota-bar').style.width = `${Math.min(100, q.usedPercent)}%`;
    document.getElementById('sidebar-quota-text').textContent = `${formatBytes(q.usedBytes)} / ${formatBytes(q.totalBytes)}`;

    const bonusBanner = document.getElementById('welcome-bonus-banner');
    if (!u.bonusNoticeSeen && q.bonusActive) {
      bonusBanner.classList.remove('hidden');
      document.getElementById('welcome-bonus-text').textContent =
        `500 MB bepul bonus xotirangiz ${formatShortDate(q.bonusExpiresAt)} gacha (${q.bonusDaysRemaining} kun) faol. Birinchi bucket yaratib fayllaringizni xavfsiz saqlashni boshlang.`;
    } else {
      bonusBanner.classList.add('hidden');
    }

    document.getElementById('kpi-total').textContent = formatBytes(q.totalBytes);
    document.getElementById('kpi-total-sub').textContent = `${q.bucketCount} ta bucket · ${q.activePlans.length} ta faol tarif`;

    document.getElementById('kpi-used').textContent = formatBytes(q.usedBytes);
    document.getElementById('kpi-used-sub').textContent = `${q.objectCount} ta shifrlangan obyekt`;

    document.getElementById('kpi-free').textContent = formatBytes(q.freeBytes);
    document.getElementById('kpi-free-sub').textContent = `${(100 - q.usedPercent).toFixed(1)}% bo'sh joy mavjud`;

    if (q.bonusActive) {
      document.getElementById('kpi-bonus').textContent = '500 MB Faol';
      document.getElementById('kpi-bonus').style.color = 'var(--emerald)';
      document.getElementById('kpi-bonus-sub').textContent = `${q.bonusDaysRemaining} kun qoldi (${formatShortDate(q.bonusExpiresAt)})`;
    } else {
      document.getElementById('kpi-bonus').textContent = 'Muddati tugagan';
      document.getElementById('kpi-bonus').style.color = 'var(--rose)';
      document.getElementById('kpi-bonus-sub').textContent = 'Yangi tarif tanlang';
    }
  }

  function renderCharts() {
    const q = state.quota;
    if (!q) return;

    const circumference = 2 * Math.PI * 48;
    const pct = Math.min(100, Math.max(0, q.usedPercent));
    const offset = circumference * (1 - pct / 100);

    document.getElementById('donut-used-arc').style.strokeDashoffset = offset.toFixed(2);
    document.getElementById('donut-pct').textContent = `${pct.toFixed(pct > 0 && pct < 1 ? 1 : 0)}%`;
    document.getElementById('chart-total-badge').textContent = formatBytes(q.totalBytes);

    document.getElementById('legend-used').textContent = formatBytes(q.usedBytes);
    document.getElementById('legend-free').textContent = formatBytes(q.freeBytes);
    document.getElementById('legend-total').textContent = formatBytes(q.totalBytes);

    const total = Math.max(1, q.totalBytes);
    document.getElementById('seg-bonus').style.width = `${(q.bonusBytes / total) * 100}%`;
    document.getElementById('seg-monthly').style.width = `${(q.monthlyBytes / total) * 100}%`;
    document.getElementById('seg-permanent').style.width = `${(q.permanentBytes / total) * 100}%`;

    document.getElementById('comp-bonus').textContent = `Bonus: ${formatBytes(q.bonusBytes)}`;
    document.getElementById('comp-monthly').textContent = `Oylik: ${formatBytes(q.monthlyBytes)}`;
    document.getElementById('comp-permanent').textContent = `Doimiy: ${formatBytes(q.permanentBytes)}`;

    const barsEl = document.getElementById('overview-bucket-bars');
    if (state.buckets.length === 0) {
      barsEl.innerHTML = `<div style="font-size:0.83rem; color:var(--ink-muted); padding:8px 0;">Hali bucket yaratilmagan. Birinchi bucketni yarating.</div>`;
      return;
    }

    const maxBase = Math.max(q.usedBytes, 1);
    barsEl.innerHTML = state.buckets
      .slice(0, 6)
      .map((b) => {
        const w = q.usedBytes > 0 ? Math.max(3, (b.usedBytes / maxBase) * 100) : 0;
        return `
          <div>
            <div class="bucket-bar-head">
              <span style="display:flex; align-items:center; gap:7px; font-weight:500;">
                <span style="color:${escapeHtml(b.color)};">${renderIcon(b.icon, 'icon-sm')}</span>
                <span>${escapeHtml(b.name)}</span>
                <span style="color:var(--ink-muted);">(${b.objectCount})</span>
              </span>
              <strong class="tabular">${formatBytes(b.usedBytes)}</strong>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${w}%; background:${escapeHtml(b.color)};"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderBucketCardHtml(b) {
    const isSel = state.selectedBucketId === b.id;
    return `
      <div class="bucket-card ${isSel ? 'selected' : ''}" style="border-top-color:${escapeHtml(b.color)};" data-open-bucket="${escapeHtml(b.id)}">
        <div class="bucket-card-top">
          <div class="bucket-icon-box" style="background:${escapeHtml(b.color)}18; color:${escapeHtml(b.color)};">
            ${renderIcon(b.icon)}
          </div>
          <div style="display:flex; gap:4px;">
            <button class="btn btn-ghost btn-icon" data-edit-bucket="${escapeHtml(b.id)}" title="Tahrirlash">${renderIcon('edit', 'icon-sm')}</button>
            <button class="btn btn-ghost btn-icon" data-delete-bucket="${escapeHtml(b.id)}" title="O'chirish">${renderIcon('trash', 'icon-sm')}</button>
          </div>
        </div>
        <h3>${escapeHtml(b.name)}</h3>
        <p>${escapeHtml(b.description || 'Shifrlangan S3 bucket')}</p>
        <div class="bucket-card-foot">
          <span>${b.objectCount} ta fayl</span>
          <strong class="tabular" style="color:var(--ink);">${formatBytes(b.usedBytes)}</strong>
        </div>
      </div>
    `;
  }

  function renderBuckets() {
    const sbList = document.getElementById('sidebar-buckets-list');
    if (state.buckets.length === 0) {
      sbList.innerHTML = `<div style="font-size:0.78rem; color:#64748b; padding:6px 10px;">Bucketlar mavjud emas</div>`;
    } else {
      sbList.innerHTML = state.buckets
        .map(
          (b) => `
          <button class="rail-bucket-btn ${state.selectedBucketId === b.id && state.activeView === 'storage' ? 'active' : ''}"
                  data-sb-bucket="${escapeHtml(b.id)}">
            <span style="display:flex; align-items:center; gap:8px; min-width:0;">
              <span class="bucket-dot" style="background:${escapeHtml(b.color)};"></span>
              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(b.name)}</span>
            </span>
            <span class="tabular" style="font-size:0.73rem; color:#64748b;">${b.objectCount}</span>
          </button>`
        )
        .join('');
    }

    const emptyHtml = `
      <div class="empty-state" style="grid-column:1 / -1;">
        <div style="margin-bottom:8px; color:var(--ink-muted);">${renderIcon('folder', 'icon-lg')}</div>
        <div style="font-weight:700; color:var(--ink); margin-bottom:4px;">Hali bucket yaratilmagan</div>
        <p style="font-size:0.84rem; margin-bottom:14px;">Masalan: "Mening rasmlarim" yoki "Mening fayllarim" bucketini yarating</p>
        <button class="btn btn-primary btn-sm" data-quick-new-bucket>+ Yangi bucket yaratish</button>
      </div>
    `;

    const overviewGrid = document.getElementById('overview-buckets-grid');
    const storageGrid = document.getElementById('storage-buckets-grid');

    if (state.buckets.length === 0) {
      overviewGrid.innerHTML = emptyHtml;
      storageGrid.innerHTML = emptyHtml;
    } else {
      const cardsHtml = state.buckets.map(renderBucketCardHtml).join('');
      overviewGrid.innerHTML = cardsHtml;
      storageGrid.innerHTML =
        `<div class="bucket-card ${state.selectedBucketId === null ? 'selected' : ''}" style="border-top-color:#0f172a;" data-open-bucket="ALL">
           <div class="bucket-card-top">
             <div class="bucket-icon-box" style="background:var(--bg-subtle); color:var(--ink);">${renderIcon('cloud')}</div>
           </div>
           <h3>Barcha fayllar</h3>
           <p>Barcha bucketlardagi shifrlangan obyektlar</p>
           <div class="bucket-card-foot">
             <span>${state.objects.length} ta fayl</span>
             <strong class="tabular" style="color:var(--ink);">${formatBytes(state.quota.usedBytes)}</strong>
           </div>
         </div>` + cardsHtml;
    }

    document.querySelectorAll('[data-quick-new-bucket]').forEach((btn) => {
      btn.addEventListener('click', () => openBucketModal());
    });

    document.querySelectorAll('[data-sb-bucket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedBucketId = btn.getAttribute('data-sb-bucket');
        switchView('storage');
        renderBuckets();
        renderFiles();
      });
    });

    document.querySelectorAll('[data-open-bucket]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-edit-bucket]') || e.target.closest('[data-delete-bucket]')) return;
        const id = card.getAttribute('data-open-bucket');
        state.selectedBucketId = id === 'ALL' ? null : id;
        switchView('storage');
        renderBuckets();
        renderFiles();
      });
    });

    document.querySelectorAll('[data-edit-bucket]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = state.buckets.find((x) => x.id === btn.getAttribute('data-edit-bucket'));
        if (b) openBucketModal(b);
      });
    });

    document.querySelectorAll('[data-delete-bucket]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-delete-bucket');
        const b = state.buckets.find((x) => x.id === id);
        if (!b) return;
        if (!confirm(`"${b.name}" bucketini va ichidagi barcha (${b.objectCount} ta) fayllarni o'chirishni tasdiqlaysizmi?`)) return;
        try {
          await apiRequest(`/api/storage/buckets/${id}`, { method: 'DELETE' });
          if (state.selectedBucketId === id) state.selectedBucketId = null;
          showToast(`"${b.name}" bucketi o'chirildi`, 'success');
          await refreshAll();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  function renderFiles() {
    const bucketMap = new Map(state.buckets.map((b) => [b.id, b]));
    const activeBucket = state.selectedBucketId ? bucketMap.get(state.selectedBucketId) : null;

    document.getElementById('current-bucket-title').textContent = activeBucket
      ? activeBucket.name
      : 'Barcha shifrlangan fayllar';
    document.getElementById('current-bucket-subtitle').textContent = activeBucket
      ? activeBucket.description || `${activeBucket.objectCount} ta shifrlangan obyekt · ${formatBytes(activeBucket.usedBytes)}`
      : "Har bir fayl, nomi va tavsifi AES-256-GCM algoritmi bilan himoyalangan";

    const query = (document.getElementById('file-search-input').value || '').trim().toLowerCase();
    let list = state.objects;
    if (state.selectedBucketId) {
      list = list.filter((o) => o.bucketId === state.selectedBucketId);
    }
    if (query) {
      list = list.filter(
        (o) =>
          o.name.toLowerCase().includes(query) ||
          (o.description && o.description.toLowerCase().includes(query))
      );
    }

    const container = document.getElementById('files-table-container');
    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div style="margin-bottom:8px;">${renderIcon('lock', 'icon-lg')}</div>
          <div style="font-weight:700; color:var(--ink); margin-bottom:4px;">${query ? "Qidiruv bo'yicha fayl topilmadi" : "Bu yerda hali fayllar mavjud emas"}</div>
          <p style="font-size:0.84rem;">"Fayl yuklash" tugmasini bosing — fayllaringiz shifrlangan holda UzCloud'ga saqlanadi.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Fayl nomi</th>
            <th>Tavsif</th>
            <th>Hajm</th>
            <th>Yuklangan sana</th>
            <th style="text-align:right;">Amallar</th>
          </tr>
        </thead>
        <tbody>
          ${list
            .map((o) => {
              const b = bucketMap.get(o.bucketId);
              const iconKey = getFileIconKey(o.mime, o.name);
              return `
                <tr>
                  <td>
                    <div class="file-cell">
                      <div class="file-ic-box">${renderIcon(iconKey)}</div>
                      <div>
                        <div class="file-title">${escapeHtml(o.name)}</div>
                        <div class="file-sub-tags">
                          ${b ? `<span class="tag tag-neutral" style="font-size:0.7rem;">${escapeHtml(b.name)}</span>` : ''}
                          <span class="tag tag-emerald" style="font-size:0.7rem;">AES-256</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="desc-text ${o.description ? '' : 'desc-empty'}">
                      ${o.description ? escapeHtml(o.description) : 'Tavsif kiritilmagan'}
                    </div>
                  </td>
                  <td class="tabular" style="white-space:nowrap; font-weight:600;">${formatBytes(o.sizeBytes)}</td>
                  <td class="tabular" style="white-space:nowrap; color:var(--ink-secondary);">${formatDate(o.createdAt)}</td>
                  <td>
                    <div class="row-actions" style="justify-content:flex-end;">
                      <button class="btn btn-secondary btn-icon" data-preview-obj="${escapeHtml(o.id)}" title="Ko'rish">${renderIcon('eye', 'icon-sm')}</button>
                      <button class="btn btn-secondary btn-icon" data-edit-obj="${escapeHtml(o.id)}" title="Tavsifni tahrirlash">${renderIcon('edit', 'icon-sm')}</button>
                      <button class="btn btn-primary btn-icon" data-download-obj="${escapeHtml(o.id)}" title="Yuklab olish">${renderIcon('download', 'icon-sm')}</button>
                      <button class="btn btn-danger btn-icon" data-delete-obj="${escapeHtml(o.id)}" title="O'chirish">${renderIcon('trash', 'icon-sm')}</button>
                    </div>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;

    container.querySelectorAll('[data-preview-obj]').forEach((btn) => {
      btn.addEventListener('click', () => previewObject(btn.getAttribute('data-preview-obj')));
    });
    container.querySelectorAll('[data-edit-obj]').forEach((btn) => {
      btn.addEventListener('click', () => openEditFileModal(btn.getAttribute('data-edit-obj')));
    });
    container.querySelectorAll('[data-download-obj]').forEach((btn) => {
      btn.addEventListener('click', () => downloadObject(btn.getAttribute('data-download-obj')));
    });
    container.querySelectorAll('[data-delete-obj]').forEach((btn) => {
      btn.addEventListener('click', () => deleteObject(btn.getAttribute('data-delete-obj')));
    });
  }

  document.getElementById('file-search-input').addEventListener('input', renderFiles);

  async function fetchAndDecryptBlob(obj) {
    const cipherBuf = await apiRequest(`/api/storage/objects/${obj.id}/blob`, {
      responseType: 'arrayBuffer',
    });
    const plainBuf = await UzCloudCrypto.decryptBuffer(state.vaultKey, cipherBuf, obj.fileIv);
    return new Blob([plainBuf], { type: obj.mime || 'application/octet-stream' });
  }

  async function downloadObject(objectId) {
    const obj = state.objects.find((o) => o.id === objectId);
    if (!obj) return;
    try {
      showToast('Fayl shifrdan chiqarilmoqda...', 'info');
      const blob = await fetchAndDecryptBlob(obj);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = obj.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`"${obj.name}" yuklab olindi`, 'success');
    } catch (err) {
      showToast(err.message || 'Faylni yuklab olishda xatolik', 'error');
    }
  }

  async function previewObject(objectId) {
    const obj = state.objects.find((o) => o.id === objectId);
    if (!obj) return;
    state.previewObject = obj;
    document.getElementById('preview-title').textContent = obj.name;
    const body = document.getElementById('preview-body');
    body.innerHTML = `<div style="padding:28px; color:var(--ink-muted);">Shifrdan chiqarilmoqda...</div>`;
    openModal('modal-preview');

    try {
      const blob = await fetchAndDecryptBlob(obj);
      const url = URL.createObjectURL(blob);
      state.previewBlobUrl = url;
      const m = (obj.mime || '').toLowerCase();

      let contentHtml = '';
      if (m.startsWith('image/')) {
        contentHtml = `<img src="${url}" alt="${escapeHtml(obj.name)}" />`;
      } else if (m.startsWith('video/')) {
        contentHtml = `<video src="${url}" controls style="max-width:100%; max-height:56vh; border-radius:10px;"></video>`;
      } else if (m.startsWith('audio/')) {
        contentHtml = `<audio src="${url}" controls style="width:100%;"></audio>`;
      } else if (m === 'application/pdf') {
        contentHtml = `<iframe src="${url}" style="width:100%; height:54vh; border:1px solid var(--border); border-radius:10px;"></iframe>`;
      } else if (m.startsWith('text/') || m.includes('json') || m.includes('xml') || obj.sizeBytes < 200000) {
        const text = await blob.text();
        contentHtml = `<pre class="preview-code">${escapeHtml(text.slice(0, 50000))}</pre>`;
      } else {
        contentHtml = `<div style="padding:24px; text-align:center; color:var(--ink-secondary);">
          Ushbu formatni brauzerda bevosita ochib bo'lmaydi. Uni yuklab olib ko'rishingiz mumkin.
        </div>`;
      }

      body.innerHTML = `
        ${contentHtml}
        <div style="width:100%; background:var(--bg-canvas); border:1px solid var(--border); border-radius:10px; padding:13px 15px; font-size:0.83rem;">
          <div><strong>Tavsif:</strong> ${escapeHtml(obj.description || 'Kiritilmagan')}</div>
          <div style="margin-top:6px; color:var(--ink-muted); display:flex; gap:14px; flex-wrap:wrap;">
            <span>Hajm: <strong class="tabular" style="color:var(--ink);">${formatBytes(obj.sizeBytes)}</strong></span>
            <span>Format: <strong style="color:var(--ink);">${escapeHtml(obj.mime || "noma'lum")}</strong></span>
            <span>Shifrlash: <strong style="color:var(--emerald);">AES-256-GCM</strong></span>
            <span>SHA-256: <code style="font-family:var(--font-mono); font-size:0.75rem;">${escapeHtml(obj.checksum.slice(0, 16))}...</code></span>
          </div>
        </div>
      `;
    } catch (err) {
      body.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message || "Shifrdan chiqarib bo'lmadi")}</div>`;
    }
  }

  document.getElementById('btn-preview-download').addEventListener('click', () => {
    if (state.previewObject) downloadObject(state.previewObject.id);
  });

  async function deleteObject(objectId) {
    const obj = state.objects.find((o) => o.id === objectId);
    if (!obj) return;
    if (!confirm(`"${obj.name}" faylini UzCloud'dan butunlay o'chirishni tasdiqlaysizmi?`)) return;
    try {
      await apiRequest(`/api/storage/objects/${objectId}`, { method: 'DELETE' });
      showToast(`"${obj.name}" o'chirildi`, 'success');
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openBucketModal(existing = null) {
    document.getElementById('modal-bucket-title').textContent = existing
      ? 'Bucketni tahrirlash'
      : 'Yangi Bucket yaratish';
    document.getElementById('bucket-edit-id').value = existing ? existing.id : '';
    document.getElementById('bucket-name').value = existing ? existing.name : '';
    document.getElementById('bucket-desc').value = existing ? existing.description : '';
    document.getElementById('bucket-presets').classList.toggle('hidden', Boolean(existing));

    state.bucketIcon = existing && BUCKET_ICON_KEYS.includes(existing.icon) ? existing.icon : 'folder';
    state.bucketColor = existing ? existing.color : '#1d4ed8';
    syncBucketPickerUI();
    openModal('modal-bucket');
  }

  function syncBucketPickerUI() {
    document.querySelectorAll('#bucket-icon-picker [data-icon]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-icon') === state.bucketIcon);
    });
    document.querySelectorAll('#bucket-color-picker [data-color]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-color') === state.bucketColor);
    });
  }

  document.querySelectorAll('#bucket-presets [data-preset-name]').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.getElementById('bucket-name').value = chip.getAttribute('data-preset-name');
      state.bucketIcon = chip.getAttribute('data-preset-icon');
      state.bucketColor = chip.getAttribute('data-preset-color');
      syncBucketPickerUI();
    });
  });

  document.querySelectorAll('#bucket-color-picker [data-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bucketColor = btn.getAttribute('data-color');
      syncBucketPickerUI();
    });
  });

  ['btn-sidebar-new-bucket', 'btn-top-new-bucket', 'btn-storage-new-bucket', 'btn-bonus-create-bucket'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => openBucketModal());
  });

  document.getElementById('form-bucket').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('bucket-edit-id').value;
    const name = document.getElementById('bucket-name').value.trim();
    const desc = document.getElementById('bucket-desc').value.trim();
    if (!name) return;

    const btn = document.getElementById('btn-save-bucket');
    btn.disabled = true;

    try {
      const encName = await UzCloudCrypto.encryptText(state.vaultKey, name);
      const encDesc = desc ? await UzCloudCrypto.encryptText(state.vaultKey, desc) : null;

      const payload = {
        encryptedName: encName.ciphertext,
        nameIv: encName.iv,
        encryptedDescription: encDesc ? encDesc.ciphertext : null,
        descIv: encDesc ? encDesc.iv : null,
        icon: state.bucketIcon,
        color: state.bucketColor,
      };

      if (editId) {
        await apiRequest(`/api/storage/buckets/${editId}`, { method: 'PATCH', body: payload });
        showToast('Bucket yangilandi', 'success');
      } else {
        const res = await apiRequest('/api/storage/buckets', { method: 'POST', body: payload });
        state.selectedBucketId = res.bucket.id;
        showToast(`"${name}" bucketi yaratildi`, 'success');
      }

      closeModal('modal-bucket');
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  function openUploadModal(preselectedFile = null) {
    if (state.buckets.length === 0) {
      showToast('Avval kamida bitta bucket yarating', 'warning');
      openBucketModal();
      return;
    }
    const sel = document.getElementById('upload-bucket');
    sel.innerHTML = state.buckets
      .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`)
      .join('');
    if (state.selectedBucketId) sel.value = state.selectedBucketId;

    document.getElementById('upload-error').classList.add('hidden');
    document.getElementById('upload-desc').value = '';
    const fileInput = document.getElementById('upload-file');
    fileInput.value = '';
    const hint = document.getElementById('upload-file-hint');
    hint.textContent = `Bo'sh joy: ${formatBytes(state.quota.freeBytes)}`;
    hint.className = 'form-hint';

    if (preselectedFile) {
      const dt = new DataTransfer();
      dt.items.add(preselectedFile);
      fileInput.files = dt.files;
      hint.textContent = `Tanlandi: ${preselectedFile.name} (${formatBytes(preselectedFile.size)}) · Bo'sh joy: ${formatBytes(state.quota.freeBytes)}`;
    }
    openModal('modal-upload');
  }

  document.getElementById('btn-top-upload').addEventListener('click', () => openUploadModal());
  document.getElementById('btn-open-upload-modal').addEventListener('click', () => openUploadModal());

  document.getElementById('upload-file').addEventListener('change', (e) => {
    const f = e.target.files[0];
    const hint = document.getElementById('upload-file-hint');
    if (!f) return;
    const fits = f.size <= state.quota.freeBytes;
    hint.textContent = `Tanlandi: ${f.name} (${formatBytes(f.size)}) — ${fits ? 'Joy yetarli' : 'Xotira yetarli emas!'}`;
    hint.className = `form-hint ${fits ? 'ok' : 'err'}`;
  });

  const dropzone = document.getElementById('quick-dropzone');
  dropzone.addEventListener('click', () => openUploadModal());
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) openUploadModal(file);
  });

  document.getElementById('form-upload').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('upload-error');
    errBox.classList.add('hidden');

    const bucketId = document.getElementById('upload-bucket').value;
    const file = document.getElementById('upload-file').files[0];
    const description = document.getElementById('upload-desc').value.trim();

    if (!file) {
      errBox.textContent = 'Yuklash uchun fayl tanlang';
      errBox.classList.remove('hidden');
      return;
    }

    if (file.size > state.quota.freeBytes) {
      errBox.textContent = `Xotirada yetarli joy yo'q (Kerak: ${formatBytes(file.size)}, Bo'sh: ${formatBytes(state.quota.freeBytes)}). Yangi tarif sotib oling.`;
      errBox.classList.remove('hidden');
      return;
    }

    const btn = document.getElementById('btn-submit-upload');
    btn.disabled = true;
    btn.textContent = 'Brauzerda shifrlanmoqda...';

    try {
      const arrayBuf = await file.arrayBuffer();
      const [encFile, encName, encMime, encDesc] = await Promise.all([
        UzCloudCrypto.encryptBuffer(state.vaultKey, arrayBuf),
        UzCloudCrypto.encryptText(state.vaultKey, file.name),
        UzCloudCrypto.encryptText(state.vaultKey, file.type || 'application/octet-stream'),
        description ? UzCloudCrypto.encryptText(state.vaultKey, description) : Promise.resolve(null),
      ]);

      btn.textContent = 'Shifrlangan blok yuklanmoqda...';

      const metaObj = {
        encryptedName: encName.ciphertext,
        nameIv: encName.iv,
        encryptedDescription: encDesc ? encDesc.ciphertext : null,
        descIv: encDesc ? encDesc.iv : null,
        encryptedMime: encMime.ciphertext,
        mimeIv: encMime.iv,
        fileIv: encFile.iv,
        originalSize: file.size,
      };
      const metaHeader = UzCloudCrypto.bytesToBase64(new TextEncoder().encode(JSON.stringify(metaObj)));

      await apiRequest(`/api/storage/buckets/${bucketId}/objects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Object-Meta': metaHeader,
        },
        body: encFile.ciphertextBuffer,
      });

      closeModal('modal-upload');
      showToast(`"${file.name}" shifrlanib yuklandi`, 'success');
      state.selectedBucketId = bucketId;
      switchView('storage');
      await refreshAll();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = "Shifrlash va UzCloud'ga yuklash";
    }
  });

  function openEditFileModal(objectId) {
    const obj = state.objects.find((o) => o.id === objectId);
    if (!obj) return;
    document.getElementById('edit-file-id').value = obj.id;
    document.getElementById('edit-file-name').value = obj.name;
    document.getElementById('edit-file-desc').value = obj.description || '';

    const sel = document.getElementById('edit-file-bucket');
    sel.innerHTML = state.buckets
      .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`)
      .join('');
    sel.value = obj.bucketId;
    openModal('modal-edit-file');
  }

  document.getElementById('form-edit-file').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-file-id').value;
    const name = document.getElementById('edit-file-name').value.trim();
    const desc = document.getElementById('edit-file-desc').value.trim();
    const bucketId = document.getElementById('edit-file-bucket').value;
    if (!name) return;

    const btn = document.getElementById('btn-save-edit-file');
    btn.disabled = true;

    try {
      const encName = await UzCloudCrypto.encryptText(state.vaultKey, name);
      const encDesc = desc ? await UzCloudCrypto.encryptText(state.vaultKey, desc) : null;

      await apiRequest(`/api/storage/objects/${id}`, {
        method: 'PATCH',
        body: {
          bucketId,
          encryptedName: encName.ciphertext,
          nameIv: encName.iv,
          encryptedDescription: encDesc ? encDesc.ciphertext : null,
          descIv: encDesc ? encDesc.iv : null,
        },
      });

      closeModal('modal-edit-file');
      showToast("Fayl ma'lumotlari va tavsifi yangilandi", 'success');
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  function renderPlans() {
    const grid = document.getElementById('dashboard-plans-grid');
    const filtered = state.plans.filter((p) => p.type === state.activeBillingTab);

    grid.innerHTML = filtered
      .map((p) => {
        const isRec = p.gb === 10;
        const periodLabel = p.type === 'monthly' ? '30 kunlik tarif' : "bir martalik · umrbod";
        const tagCls = isRec ? 'tag-brand' : p.type === 'monthly' ? 'tag-teal' : 'tag-neutral';
        return `
          <div class="plan-card ${isRec ? 'recommended' : ''}">
            <div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;">
              <span class="tag ${tagCls}">${escapeHtml(p.badge)}</span>
              ${p.saving ? `<span class="tag tag-emerald">${escapeHtml(p.saving)}</span>` : ''}
            </div>
            <div class="plan-gb tabular">${p.gb} GB</div>
            <div class="plan-uzs tabular">${formatUzs(p.priceUzs)}</div>
            <div class="plan-period">${periodLabel}</div>
            <p class="plan-desc">${escapeHtml(p.description)}</p>
            <button class="btn ${isRec ? 'btn-primary' : 'btn-secondary'}" data-buy-plan="${escapeHtml(p.id)}" style="width:100%;">
              Sotib olish
            </button>
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-buy-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const plan = state.plans.find((x) => x.id === btn.getAttribute('data-buy-plan'));
        if (!plan) return;
        document.getElementById('checkout-plan-id').value = plan.id;
        document.getElementById('checkout-error').classList.add('hidden');
        document.getElementById('checkout-plan-summary').innerHTML = `
          <div>
            <strong>${escapeHtml(plan.label)}</strong> (${plan.gb} GB) — <strong class="tabular">${formatUzs(plan.priceUzs)}</strong>
            <div style="font-size:0.79rem; margin-top:2px;">${
              plan.type === 'monthly' ? '30 kunlik faol oylik tarif' : 'Umrbod muddatsiz doimiy xotira'
            }</div>
          </div>
        `;
        openModal('modal-checkout');
      });
    });
  }

  document.querySelectorAll('[data-billing-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-billing-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      state.activeBillingTab = tab.getAttribute('data-billing-tab');
      renderPlans();
    });
  });

  document.getElementById('checkout-card').addEventListener('input', (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 16);
    e.target.value = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  });

  document.getElementById('form-checkout').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('checkout-error');
    errBox.classList.add('hidden');

    const planId = document.getElementById('checkout-plan-id').value;
    const paymentMethod = document.getElementById('checkout-method').value;
    const cardNumber = document.getElementById('checkout-card').value;

    const btn = document.getElementById('btn-confirm-checkout');
    btn.disabled = true;
    btn.textContent = "To'lov qayta ishlanmoqda...";

    try {
      const res = await apiRequest('/api/billing/purchase', {
        method: 'POST',
        body: { planId, paymentMethod, cardNumber },
      });
      closeModal('modal-checkout');
      document.getElementById('form-checkout').reset();
      showToast(res.message, 'success');
      await refreshAll();
      switchView('overview');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = "To'lovni tasdiqlash va xotirani faollashtirish";
    }
  });

  function renderBillingHistory() {
    const q = state.quota;
    if (!q) return;
    document.getElementById('billing-total-spent').textContent = `Jami to'lov: ${formatUzs(q.totalSpentUzs)}`;
    const tbody = document.getElementById('billing-history-body');

    if (!q.purchases || q.purchases.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--ink-muted); padding:26px;">Hali tarif sotib olinmagan. Hozirda 500 MB bepul bonusdan foydalanmoqdasiz.</td></tr>`;
      return;
    }

    tbody.innerHTML = q.purchases
      .map(
        (p) => `
        <tr>
          <td><strong>${escapeHtml(p.plan_label)}</strong></td>
          <td><span class="tag ${p.plan_type === 'permanent' ? 'tag-brand' : 'tag-teal'}">${p.plan_type === 'permanent' ? 'Doimiy' : 'Oylik'}</span></td>
          <td class="tabular">${formatBytes(p.storage_bytes)}</td>
          <td class="tabular"><strong>${formatUzs(p.price_uzs)}</strong></td>
          <td>${escapeHtml(p.payment_method)} ·••• ${escapeHtml(p.card_last4 || '****')}</td>
          <td class="tabular">${formatDate(p.purchased_at)}</td>
          <td>${p.plan_type === 'permanent' ? '<span class="tag tag-emerald">Umrbod</span>' : formatShortDate(p.expires_at)}</td>
        </tr>
      `
      )
      .join('');
  }

  document.getElementById('btn-dismiss-bonus').addEventListener('click', async () => {
    try {
      await apiRequest('/api/auth/ack-bonus', { method: 'POST' });
      state.user.bonusNoticeSeen = true;
      document.getElementById('welcome-bonus-banner').classList.add('hidden');
    } catch {
      document.getElementById('welcome-bonus-banner').classList.add('hidden');
    }
  });

  document.getElementById('form-unlock').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('unlock-error');
    errBox.classList.add('hidden');
    const pwd = document.getElementById('unlock-password').value;

    try {
      state.vaultKey = await UzCloudCrypto.unlockVaultKey(
        pwd,
        state.user.encSalt,
        state.user.wrappedVaultKey,
        state.user.wrapIv
      );
      closeModal('modal-unlock');
      await refreshAll();
    } catch {
      errBox.textContent = "Parol noto'g'ri — shifrlash kalitini ochib bo'lmadi";
      errBox.classList.remove('hidden');
    }
  });

  async function init() {
    initIconPicker();
    try {
      const me = await apiRequest('/api/auth/me');
      state.user = me.user;
      state.quota = me.quota;
    } catch {
      window.location.href = '/';
      return;
    }

    const key = await UzCloudCrypto.getSessionVaultKey();
    if (!key) {
      openModal('modal-unlock');
      return;
    }
    state.vaultKey = key;
    await refreshAll();
  }

  init();
})();
