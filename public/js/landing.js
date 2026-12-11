(function () {
  'use strict';

  const { apiRequest, formatUzs, renderIcon, escapeHtml, showToast } = window.UzCloudAPI;
  const UzCloudCrypto = window.UzCloudCrypto;

  let allPlans = [];
  let activePlanType = 'monthly';
  let usernameCheckTimer = null;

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

  document.querySelectorAll('[data-toggle-pwd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-toggle-pwd'));
      if (!target) return;
      target.type = target.type === 'password' ? 'text' : 'password';
    });
  });

  document.getElementById('btn-open-login').addEventListener('click', () => openModal('modal-login'));
  document.getElementById('btn-open-register').addEventListener('click', () => openModal('modal-register'));
  document.getElementById('btn-hero-start').addEventListener('click', () => openModal('modal-register'));
  document.getElementById('btn-bonus-cta').addEventListener('click', () => openModal('modal-register'));
  document.getElementById('btn-open-privacy').addEventListener('click', () => openModal('modal-privacy'));
  document.getElementById('btn-footer-privacy').addEventListener('click', () => openModal('modal-privacy'));

  document.getElementById('switch-to-register').addEventListener('click', () => {
    closeModal('modal-login');
    openModal('modal-register');
  });
  document.getElementById('switch-to-login').addEventListener('click', () => {
    closeModal('modal-register');
    openModal('modal-login');
  });

  document.getElementById('btn-accept-privacy').addEventListener('click', () => {
    const cb = document.getElementById('reg-privacy');
    if (cb) cb.checked = true;
    closeModal('modal-privacy');
    showToast('Maxfiylik siyosati va shartlar tasdiqlandi', 'success');
  });

  async function checkSession() {
    try {
      const data = await apiRequest('/api/auth/me');
      if (data && data.user) {
        const authArea = document.getElementById('header-auth-area');
        authArea.innerHTML = `
          <span class="tag tag-brand">${escapeHtml(data.user.username)}</span>
          <a href="/dashboard" class="btn btn-primary">Kabinetga o'tish</a>
        `;
      }
    } catch {
      // keep Login / Register buttons
    }
  }

  async function loadPlans() {
    try {
      const data = await apiRequest('/api/plans');
      allPlans = data.plans || [];
      renderPricing();
    } catch (err) {
      console.error('Failed to load plans:', err);
    }
  }

  function renderPricing() {
    const grid = document.getElementById('landing-pricing-grid');
    const filtered = allPlans.filter((p) => p.type === activePlanType);

    grid.innerHTML = filtered
      .map((p) => {
        const isRec = p.gb === 10;
        const periodLabel = p.type === 'monthly' ? 'har 30 kunda' : "bir martalik to'lov · umrbod";
        const tagClass = isRec ? 'tag-brand' : p.type === 'monthly' ? 'tag-teal' : 'tag-neutral';
        return `
          <div class="plan-card ${isRec ? 'recommended' : ''}">
            <div class="plan-header-row">
              <span class="tag ${tagClass}">${escapeHtml(p.badge)}</span>
              ${p.saving ? `<span class="tag tag-emerald">${escapeHtml(p.saving)}</span>` : ''}
            </div>
            <div class="plan-gb tabular">${p.gb} GB</div>
            <div class="plan-price-block">
              <div class="plan-price-amount tabular">${formatUzs(p.priceUzs)}</div>
              <span class="plan-price-period">${periodLabel}</span>
            </div>
            <p class="plan-desc">${escapeHtml(p.description)}</p>
            <ul class="plan-features">
              <li>${renderIcon('check', 'icon-sm')}<span>AES-256-GCM shifrlash</span></li>
              <li>${renderIcon('check', 'icon-sm')}<span>Cheksiz S3 bucketlar</span></li>
              <li>${renderIcon('check', 'icon-sm')}<span>Har fayl uchun tavsif</span></li>
              <li>${renderIcon('check', 'icon-sm')}<span>${p.type === 'monthly' ? '30 kunlik faol muddat' : 'Muddatsiz doimiy xotira'}</span></li>
            </ul>
            <button class="btn ${isRec ? 'btn-primary' : 'btn-secondary'} btn-choose-plan" style="width:100%;">
              Tarifni tanlash
            </button>
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('.btn-choose-plan').forEach((btn) => {
      btn.addEventListener('click', () => openModal('modal-register'));
    });
  }

  document.querySelectorAll('.seg-btn[data-plan-type]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn[data-plan-type]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      activePlanType = tab.getAttribute('data-plan-type');
      renderPricing();
    });
  });

  // Live password strength + progress meter
  const regPasswordInput = document.getElementById('reg-password');
  const meterFill = document.getElementById('pwd-meter-fill');
  function evaluatePassword(val) {
    const checks = {
      length: val.length >= 8,
      upper: /[A-Z]/.test(val),
      lower: /[a-z]/.test(val),
      digit: /[0-9]/.test(val),
      special: /[^A-Za-z0-9]/.test(val),
    };
    let passed = 0;
    Object.entries(checks).forEach(([key, ok]) => {
      if (ok) passed++;
      const ruleEl = document.querySelector(`.pwd-rule[data-rule="${key}"]`);
      if (ruleEl) ruleEl.classList.toggle('met', ok);
    });
    const pct = (passed / 5) * 100;
    meterFill.style.width = `${pct}%`;
    meterFill.style.backgroundColor = passed <= 2 ? '#e11d48' : passed <= 4 ? '#d97706' : '#059669';
    return passed === 5;
  }
  regPasswordInput.addEventListener('input', (e) => evaluatePassword(e.target.value));

  // Live email check
  const regEmailInput = document.getElementById('reg-email');
  const emailHint = document.getElementById('hint-email');
  regEmailInput.addEventListener('input', () => {
    const val = regEmailInput.value.trim();
    if (!val) {
      emailHint.textContent = '';
      emailHint.className = 'form-hint';
      return;
    }
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val);
    emailHint.textContent = ok ? "Email formati to'g'ri" : "Yaroqli email manzilini kiriting";
    emailHint.className = `form-hint ${ok ? 'ok' : 'err'}`;
  });

  // Live username check
  const regUsernameInput = document.getElementById('reg-username');
  const usernameHint = document.getElementById('hint-username');
  regUsernameInput.addEventListener('input', () => {
    const val = regUsernameInput.value.trim();
    clearTimeout(usernameCheckTimer);

    if (!val) {
      usernameHint.textContent = 'Faqat lotin harflari, raqamlar va _ . - belgilari (3–32 belgi)';
      usernameHint.className = 'form-hint';
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(val)) {
      usernameHint.textContent = "Login 3–32 belgi (lotin harf, raqam, _, ., -) bo'lishi kerak";
      usernameHint.className = 'form-hint err';
      return;
    }

    usernameHint.textContent = 'Baza tekshirilmoqda...';
    usernameHint.className = 'form-hint';

    usernameCheckTimer = setTimeout(async () => {
      try {
        const res = await apiRequest(`/api/auth/check-username?username=${encodeURIComponent(val)}`);
        if (regUsernameInput.value.trim() !== val) return;
        usernameHint.textContent = res.available ? "Bu login bo'sh va foydalanish mumkin" : res.reason;
        usernameHint.className = `form-hint ${res.available ? 'ok' : 'err'}`;
      } catch {
        usernameHint.textContent = "Loginni tekshirib bo'lmadi";
        usernameHint.className = 'form-hint err';
      }
    }, 300);
  });

  // Register Submit
  document.getElementById('form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('register-error');
    const submitBtn = document.getElementById('btn-submit-register');
    errBox.classList.add('hidden');

    const email = regEmailInput.value.trim();
    const username = regUsernameInput.value.trim();
    const password = regPasswordInput.value;
    const acceptedPrivacy = document.getElementById('reg-privacy').checked;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      errBox.textContent = 'Yaroqli email manzilini kiriting';
      errBox.classList.remove('hidden');
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
      errBox.textContent = "Login noto'g'ri formatda (3–32 belgi)";
      errBox.classList.remove('hidden');
      return;
    }
    if (!evaluatePassword(password)) {
      errBox.textContent =
        "Parol kamida 8 ta belgi, katta harf, kichik harf, raqam va maxsus belgidan iborat bo'lishi kerak";
      errBox.classList.remove('hidden');
      return;
    }
    if (!acceptedPrivacy) {
      errBox.textContent =
        "Ro'yxatdan o'tish uchun Maxfiylik siyosati va shartlarga rozilik belgisini qo'ying";
      errBox.classList.remove('hidden');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Shifrlash kaliti yaratilmoqda...';

    try {
      const keyMaterial = await UzCloudCrypto.createWrappedVaultKey(password);
      await apiRequest('/api/auth/register', {
        method: 'POST',
        body: {
          email,
          username,
          password,
          acceptedPrivacy: true,
          encSalt: keyMaterial.encSalt,
          wrappedVaultKey: keyMaterial.wrappedVaultKey,
          wrapIv: keyMaterial.wrapIv,
        },
      });
      showToast("Tabriklaymiz! 500 MB bepul bonus hisobingizga qo'shildi", 'success');
      window.location.href = '/dashboard';
    } catch (err) {
      UzCloudCrypto.clearSessionVaultKey();
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Hisob yaratish va 500 MB bonus olish';
    }
  });

  // Login Submit
  document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('login-error');
    const submitBtn = document.getElementById('btn-submit-login');
    errBox.classList.add('hidden');

    const identifier = document.getElementById('login-identifier').value.trim();
    const password = document.getElementById('login-password').value;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Tekshirilmoqda...';

    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { identifier, password },
      });
      await UzCloudCrypto.unlockVaultKey(
        password,
        data.user.encSalt,
        data.user.wrappedVaultKey,
        data.user.wrapIv
      );
      showToast(`Xush kelibsiz, ${data.user.username}!`, 'success');
      window.location.href = '/dashboard';
    } catch (err) {
      errBox.textContent = err.message || 'Kirishda xatolik yuz berdi';
      errBox.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Kirish va shifrlangan xotirani ochish';
    }
  });

  checkSession();
  loadPlans();
})();
