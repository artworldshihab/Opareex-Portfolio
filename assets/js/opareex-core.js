/* ==========================================================================
   OPAREEX CORE OS — CENTRAL SCRIPT (240HZ ENGINE, SLIDING NAV & BRANDED AI)
   ========================================================================== */
(function () {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  function applySiteConfig(cfg) {
    if (!cfg) return;
    window.OPAREEX_CONFIG = cfg;

    const r = document.documentElement.style;
    if (cfg.theme) {
      if (cfg.theme.bg) r.setProperty('--bg', cfg.theme.bg);
      if (cfg.theme.surfaceSolid) r.setProperty('--surface-solid', cfg.theme.surfaceSolid);
      if (cfg.theme.ink) r.setProperty('--ink', cfg.theme.ink);
      if (cfg.theme.accent) {
        r.setProperty('--lime', cfg.theme.accent);
        r.setProperty('--lime-border', cfg.theme.accent + '66');
        r.setProperty('--lime-soft', cfg.theme.accent + '1c');
      }
      if (cfg.theme.accentInk) r.setProperty('--lime-ink', cfg.theme.accentInk);
    }

    document.querySelectorAll('[data-cfg]').forEach((el) => {
      const path = el.getAttribute('data-cfg').split('.');
      let val = cfg;
      for (const k of path) val = val && val[k];
      if (typeof val === 'string') el.textContent = val;
    });

    window.dispatchEvent(new CustomEvent('opareex:config', { detail: cfg }));
  }

  (async function loadConfig() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') === '1') {
      try {
        const draft = sessionStorage.getItem('opareex_preview_config');
        if (draft) { applySiteConfig(JSON.parse(draft)); return; }
      } catch {}
    }
    try {
      const res = await fetch('assets/data/site-config.json?v=' + Math.floor(Date.now() / 15000));
      if (res.ok) applySiteConfig(await res.json());
    } catch {}
  })();

  // SLIDING MAGNETIC NAV PILL (FOLLOWS HOVER & RETURNS HOME ON LEAVE)
  (function initSlidingNavPill() {
    const bar = document.querySelector('.nav-pill-bar');
    if (!bar) return;
    const links = Array.from(bar.querySelectorAll('a'));
    if (!links.length) return;
    const activeLink = bar.querySelector('a[aria-current="page"]') || links[0];

    const slider = document.createElement('span');
    slider.className = 'nav-pill-slider';
    slider.setAttribute('aria-hidden', 'true');
    bar.prepend(slider);

    function movePill(target, instant) {
      if (!target) return;
      if (instant) slider.style.transition = 'none';
      slider.style.width = `${target.offsetWidth}px`;
      slider.style.transform = `translate3d(${target.offsetLeft}px, 0, 0)`;
      slider.style.opacity = '1';
      links.forEach((a) => a.classList.toggle('pill-lit', a === target));
      if (instant) {
        void slider.offsetWidth;
        slider.style.transition = '';
      }
    }

    movePill(activeLink, true);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => movePill(activeLink, true));
    }
    window.addEventListener('resize', () => movePill(activeLink, true), { passive: true });

    links.forEach((a) => {
      a.addEventListener('pointerenter', () => movePill(a, false));
      a.addEventListener('focus', () => movePill(a, false));
    });
    bar.addEventListener('pointerleave', () => movePill(activeLink, false));
    bar.addEventListener('focusout', (e) => {
      if (!bar.contains(e.relatedTarget)) movePill(activeLink, false);
    });
  })();

  const progressBar = document.getElementById('scroll-progress');
  let progressTicking = false;
  function updateProgress() {
    progressTicking = false;
    if (!progressBar) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progressBar.style.transform = `scaleX(${ratio})`;
  }
  window.addEventListener('scroll', () => {
    if (!progressTicking) { progressTicking = true; requestAnimationFrame(updateProgress); }
  }, { passive: true });
  updateProgress();

  const burger = document.getElementById('burger-btn');
  const drawer = document.getElementById('mobile-drawer');
  const drawerClose = document.getElementById('drawer-close');
  function toggleDrawer(open) {
    if (!drawer || !burger) return;
    drawer.classList.toggle('open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    burger.setAttribute('aria-expanded', String(open));
  }
  if (burger) burger.addEventListener('click', () => toggleDrawer(true));
  if (drawerClose) drawerClose.addEventListener('click', () => toggleDrawer(false));
  if (drawer) drawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => toggleDrawer(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleDrawer(false); });

  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
    });
  }, { threshold: 0.06 });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  document.querySelectorAll('[data-scramble]').forEach((el) => {
    const orig = el.textContent;
    let iv = null;
    el.addEventListener('pointerenter', () => {
      if (reducedMotion) return;
      let iter = 0; clearInterval(iv);
      iv = setInterval(() => {
        el.textContent = orig.split('').map((ch, idx) => (ch === ' ' || idx < iter ? orig[idx] : CHARS[Math.floor(Math.random() * CHARS.length)])).join('');
        iter += 0.55;
        if (iter >= orig.length) { clearInterval(iv); el.textContent = orig; }
      }, 22);
    });
  });

  if (finePointer && !reducedMotion) {
    document.querySelectorAll('.tilt-card').forEach((card) => {
      let rect = null, rafId = 0, tx = 0, ty = 0;
      card.addEventListener('pointerenter', () => { rect = card.getBoundingClientRect(); card.classList.remove('is-resetting'); });
      card.addEventListener('pointermove', (e) => {
        if (!rect) rect = card.getBoundingClientRect();
        tx = (e.clientX - rect.left) / rect.width - 0.5;
        ty = (e.clientY - rect.top) / rect.height - 0.5;
        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            card.style.transform = `perspective(1000px) rotateX(${(-ty * 4).toFixed(2)}deg) rotateY(${(tx * 4).toFixed(2)}deg) translate3d(0,-3px,0)`;
          });
        }
      }, { passive: true });
      card.addEventListener('pointerleave', () => {
        rect = null;
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        card.classList.add('is-resetting');
        card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translate3d(0,0,0)';
      });
    });
  }

  const dot = document.getElementById('op-cursor-dot');
  const ring = document.getElementById('op-cursor-ring');
  const canvas = document.getElementById('op-ambient-canvas');
  const ctx = canvas ? canvas.getContext('2d', { alpha: true }) : null;

  let w = window.innerWidth, h = window.innerHeight;
  function resize() {
    w = window.innerWidth; h = window.innerHeight;
    if (canvas) { canvas.width = w; canvas.height = h; }
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  let targetX = w * 0.5, targetY = h * 0.5;
  let dotX = targetX, dotY = targetY, ringX = targetX, ringY = targetY;
  window.OPAREEX_POINTER = { x: targetX, y: targetY, active: false };

  function bindCursorHover(root) {
    if (!finePointer) return;
    (root || document).querySelectorAll('a, button, [role="button"], [data-cursor-label]').forEach((el) => {
      if (el.dataset.curBound) return;
      el.dataset.curBound = '1';
      el.addEventListener('pointerenter', () => {
        document.body.classList.add('cursor-active');
        const lbl = el.getAttribute('data-cursor-label');
        if (lbl && ring) { ring.textContent = lbl; document.body.classList.add('cursor-labeled'); }
      });
      el.addEventListener('pointerleave', () => {
        document.body.classList.remove('cursor-active', 'cursor-labeled');
        if (ring) ring.textContent = '';
      });
    });
  }

  if (finePointer) {
    window.addEventListener('pointermove', (e) => {
      targetX = e.clientX; targetY = e.clientY;
      window.OPAREEX_POINTER.x = targetX; window.OPAREEX_POINTER.y = targetY; window.OPAREEX_POINTER.active = true;
    }, { passive: true });
    bindCursorHover(document);

    const noaStage = document.getElementById('noa-showcase');
    if (noaStage) {
      noaStage.addEventListener('pointerenter', () => { if (noaStage.dataset.phase === 'ready') document.body.classList.add('cursor-hidden-stage'); });
      noaStage.addEventListener('pointermove', () => { document.body.classList.toggle('cursor-hidden-stage', noaStage.dataset.phase === 'ready'); }, { passive: true });
      noaStage.addEventListener('pointerleave', () => { document.body.classList.remove('cursor-hidden-stage'); });
    }
  }

  const COUNT = ctx ? 30 : 0;
  const px = new Float32Array(COUNT), py = new Float32Array(COUNT);
  const pvx = new Float32Array(COUNT), pvy = new Float32Array(COUNT);
  const pr = new Float32Array(COUNT), plime = new Uint8Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    px[i] = Math.random() * w; py[i] = Math.random() * h;
    pvx[i] = (Math.random() - 0.5) * 14; pvy[i] = -8 - Math.random() * 14;
    pr[i] = 0.9 + Math.random() * 1.5; plime[i] = Math.random() > 0.45 ? 1 : 0;
  }

  let cachedAccent = '#c9f300';
  window.addEventListener('opareex:config', (e) => { if (e.detail?.theme?.accent) cachedAccent = e.detail.theme.accent; });

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden || reducedMotion) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    if (finePointer && dot && ring) {
      const kDot = 1 - Math.exp(-36 * dt);
      const kRing = 1 - Math.exp(-16 * dt);
      dotX += (targetX - dotX) * kDot; dotY += (targetY - dotY) * kDot;
      ringX += (targetX - ringX) * kRing; ringY += (targetY - ringY) * kRing;
      dot.style.transform = `translate3d(${dotX.toFixed(2)}px, ${dotY.toFixed(2)}px, 0)`;
      ring.style.transform = `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0)`;
    }

    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = cachedAccent + '70';
      for (let i = 0; i < COUNT; i++) {
        px[i] += pvx[i] * dt; py[i] += pvy[i] * dt;
        if (px[i] < -10) px[i] = w + 10; else if (px[i] > w + 10) px[i] = -10;
        if (py[i] < -10) py[i] = h + 10;
        if (plime[i]) { ctx.beginPath(); ctx.arc(px[i], py[i], pr[i], 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.fillStyle = 'rgba(244, 243, 238, 0.2)';
      for (let i = 0; i < COUNT; i++) {
        if (!plime[i]) { ctx.beginPath(); ctx.arc(px[i], py[i], pr[i], 0, Math.PI * 2); ctx.fill(); }
      }
    }
  }
  requestAnimationFrame(loop);

  // BRANDED DRAGGABLE OPAREEX LOGO AI BUTTON + CLIENT ADVISOR
  (function initClientAdvisor() {
    const isPreview = window.location.search.includes('preview=1');
    const isAdmin = /admin\.html/i.test(window.location.pathname);
    if (isPreview || isAdmin) return;

    const CHAT_KEY = 'opareex_advisor_chat_v1';
    const POS_KEY = 'opareex_fab_pos_v1';
    const WELCOME_TEXT = 'Welcome to Opareex. Need a bespoke website, motion edit, or official-API AI workflow? Tell me what you are building and I will map the right scope.';

    const style = document.createElement('style');
    style.id = 'opareex-advisor-style';
    style.textContent = `
      .op-adv-fab {
        position: fixed; left: 0; top: 0; z-index: 76;
        display: inline-flex; align-items: center; gap: 10px;
        height: 50px; padding: 0 16px 0 9px; border-radius: 999px;
        background: linear-gradient(145deg, #161b24 0%, #090b10 100%);
        color: var(--ink, #f4f3ee);
        border: 1px solid var(--lime-border, rgba(201,243,0,0.5));
        box-shadow: 0 14px 38px rgba(0,0,0,0.78), 0 0 24px rgba(201,243,0,0.18), inset 0 1px 0 rgba(255,255,255,0.1);
        font-family: 'DM Mono', monospace; font-size: 11.5px; font-weight: 500;
        cursor: grab; touch-action: none; user-select: none; will-change: transform;
        transition: border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .op-adv-fab:hover { border-color: var(--lime, #c9f300); box-shadow: 0 18px 46px rgba(0,0,0,0.88), 0 0 32px rgba(201,243,0,0.36); }
      .op-adv-fab.dragging { cursor: grabbing; border-color: var(--lime, #c9f300); box-shadow: 0 24px 54px rgba(0,0,0,0.92), 0 0 40px rgba(201,243,0,0.48); }
      .op-adv-orb {
        position: relative; width: 32px; height: 32px; border-radius: 50%;
        display: grid; place-items: center; flex-shrink: 0;
        background: radial-gradient(circle, rgba(201,243,0,0.22), #0b0e14 76%);
        border: 1px solid rgba(201,243,0,0.42);
      }
      .op-adv-orb-ring {
        position: absolute; inset: -3px; border-radius: 50%;
        border: 1.5px dashed rgba(201,243,0,0.72);
        animation: opOrbSpin 8s linear infinite;
      }
      .op-adv-logo {
        width: 20px; height: 20px; object-fit: contain; border-radius: 5px;
        pointer-events: none; position: relative; z-index: 2;
        filter: drop-shadow(0 0 8px rgba(201,243,0,0.55));
      }
      @keyframes opOrbSpin { to { transform: rotate(360deg); } }
      .op-adv-tag { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.1; }
      .op-adv-tag strong { font-size: 11.5px; letter-spacing: 0.06em; color: var(--ink, #f4f3ee); }
      .op-adv-tag span { font-size: 9px; letter-spacing: 0.1em; color: var(--lime, #c9f300); text-transform: uppercase; }
      .op-adv-grip { opacity: 0.38; font-size: 12px; letter-spacing: -1px; margin-left: 2px; }
      .op-adv-panel {
        position: fixed; left: 0; top: 0; z-index: 78;
        width: min(390px, calc(100vw - 24px)); height: min(520px, calc(100svh - 108px));
        background: #0b0d12; color: var(--ink, #f4f3ee);
        border: 1px solid var(--lime-border, rgba(201,243,0,0.42));
        border-radius: 22px;
        box-shadow: 0 28px 80px rgba(0,0,0,0.88), 0 0 32px rgba(201,243,0,0.14);
        display: flex; flex-direction: column; overflow: hidden;
        opacity: 0; pointer-events: none; will-change: transform, opacity;
        transition: opacity 0.2s ease;
      }
      .op-adv-panel.open { opacity: 1; pointer-events: auto; }
      .op-adv-head {
        padding: 14px 16px; border-bottom: 1px solid var(--border, rgba(244,243,238,0.12));
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
      }
      .op-adv-head-brand { display: flex; align-items: center; gap: 10px; }
      .op-adv-head-brand img { width: 24px; height: 24px; border-radius: 6px; }
      .op-adv-title { font-family: 'DM Mono', monospace; font-size: 11.5px; color: var(--lime, #c9f300); letter-spacing: 0.08em; text-transform: uppercase; }
      .op-adv-sub { font-size: 11px; color: var(--muted, rgba(244,243,238,0.68)); margin-top: 2px; }
      .op-adv-head-btns { display: flex; gap: 6px; }
      .op-adv-icon-btn {
        padding: 5px 10px; border-radius: 999px; border: 1px solid var(--border, rgba(244,243,238,0.14));
        font-family: 'DM Mono', monospace; font-size: 10.5px; color: var(--muted, rgba(244,243,238,0.7));
        cursor: pointer; background: rgba(255,255,255,0.03);
      }
      .op-adv-icon-btn:hover { border-color: var(--lime, #c9f300); color: var(--lime, #c9f300); }
      .op-adv-msgs { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; font-size: 13.5px; line-height: 1.55; }
      .op-adv-msg { max-width: 88%; padding: 10px 13px; border-radius: 14px; white-space: pre-wrap; word-break: break-word; }
      .op-adv-msg.bot { align-self: flex-start; background: rgba(255,255,255,0.05); border: 1px solid rgba(244,243,238,0.1); border-bottom-left-radius: 4px; }
      .op-adv-msg.user { align-self: flex-end; background: var(--lime, #c9f300); color: var(--lime-ink, #111500); font-weight: 500; border-bottom-right-radius: 4px; }
      .op-adv-brief-cta {
        display: inline-flex; align-items: center; gap: 6px; margin-top: 8px;
        padding: 7px 13px; border-radius: 999px;
        background: var(--lime, #c9f300); color: var(--lime-ink, #111500);
        font-family: 'DM Mono', monospace; font-size: 11px; font-weight: 700; text-decoration: none;
      }
      .op-adv-quick { padding: 0 14px 10px; display: flex; flex-wrap: wrap; gap: 6px; }
      .op-adv-chip { padding: 5px 11px; border-radius: 999px; font-size: 11.5px; background: rgba(201,243,0,0.08); border: 1px solid var(--lime-border, rgba(201,243,0,0.35)); color: var(--lime, #c9f300); cursor: pointer; }
      .op-adv-chip:hover { background: var(--lime, #c9f300); color: var(--lime-ink, #111500); }
      .op-adv-form { padding: 12px; border-top: 1px solid var(--border, rgba(244,243,238,0.12)); display: flex; gap: 8px; align-items: center; background: #07080a; }
      .op-adv-input { flex: 1; padding: 10px 13px; border-radius: 999px; border: 1px solid var(--border, rgba(244,243,238,0.16)); background: #0d1016; color: var(--ink, #f4f3ee); font-size: 13.5px; outline: none; }
      .op-adv-input:focus { border-color: var(--lime, #c9f300); }
      .op-adv-send { height: 38px; padding: 0 15px; border-radius: 999px; background: var(--lime, #c9f300); color: var(--lime-ink, #111500); font-weight: 700; font-size: 12.5px; cursor: pointer; flex-shrink: 0; }
      .op-adv-send:disabled { opacity: 0.5; cursor: not-allowed; }
    `;
    document.head.appendChild(style);

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'op-adv-fab';
    fab.setAttribute('aria-label', 'Drag or click to open Opareex AI Advisor');
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('data-cursor-label', 'AI');
    fab.innerHTML = `
      <span class="op-adv-orb">
        <span class="op-adv-orb-ring"></span>
        <img class="op-adv-logo" src="assets/images/opareex-mark.svg" alt="" />
      </span>
      <span class="op-adv-tag"><strong>OPAREEX AI</strong><span>Client Advisor</span></span>
      <span class="op-adv-grip" aria-hidden="true">⋮⋮</span>
    `;

    const panel = document.createElement('section');
    panel.className = 'op-adv-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Opareex Studio Client Advisor');
    panel.innerHTML = `
      <div class="op-adv-head">
        <div class="op-adv-head-brand">
          <img src="assets/images/opareex-mark.svg" alt="" />
          <div>
            <div class="op-adv-title">OPAREEX // ADVISOR</div>
            <div class="op-adv-sub">Drag logo anywhere · Instant scope help</div>
          </div>
        </div>
        <div class="op-adv-head-btns">
          <button type="button" class="op-adv-icon-btn" id="op-adv-clear">Clear</button>
          <button type="button" class="op-adv-icon-btn" id="op-adv-close" aria-label="Close">✕</button>
        </div>
      </div>
      <div class="op-adv-msgs" id="op-adv-msgs"></div>
      <div class="op-adv-quick" id="op-adv-quick">
        <button type="button" class="op-adv-chip" data-q="I need a custom website for my brand">Website Build</button>
        <button type="button" class="op-adv-chip" data-q="Can you automate Instagram & WhatsApp support?">AI / WhatsApp Bot</button>
        <button type="button" class="op-adv-chip" data-q="How does video editing & reel repurposing work?">Video Editing</button>
      </div>
      <form class="op-adv-form" id="op-adv-form">
        <input class="op-adv-input" id="op-adv-input" type="text" placeholder="Ask about websites, AI, or pricing..." maxlength="600" autocomplete="off" />
        <button class="op-adv-send" id="op-adv-send" type="submit">Send</button>
      </form>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);
    bindCursorHover(fab);
    bindCursorHover(panel);

    let pos = { x: window.innerWidth - 208, y: window.innerHeight - 72 };
    try {
      const savedPos = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
      if (savedPos && Number.isFinite(savedPos.x) && Number.isFinite(savedPos.y)) pos = savedPos;
    } catch {}

    function clampPos(x, y) {
      const fw = fab.offsetWidth || 184;
      const fh = fab.offsetHeight || 50;
      return {
        x: Math.max(12, Math.min(window.innerWidth - fw - 12, x)),
        y: Math.max(84, Math.min(window.innerHeight - fh - 12, y))
      };
    }

    function placePanelNearFab() {
      const fw = fab.offsetWidth || 184;
      const fh = fab.offsetHeight || 50;
      const pw = Math.min(390, window.innerWidth - 24);
      const ph = Math.min(520, window.innerHeight - 108);
      let pxPos = (pos.x + pw <= window.innerWidth - 12) ? pos.x : (pos.x + fw - pw);
      pxPos = Math.max(12, Math.min(window.innerWidth - pw - 12, pxPos));
      let pyPos = (pos.y - ph - 12 >= 84) ? (pos.y - ph - 12) : (pos.y + fh + 12);
      pyPos = Math.max(84, Math.min(window.innerHeight - ph - 12, pyPos));
      panel.style.transform = `translate3d(${Math.round(pxPos)}px, ${Math.round(pyPos)}px, 0)`;
    }

    function applyFabPos() {
      pos = clampPos(pos.x, pos.y);
      fab.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`;
      if (panel.classList.contains('open')) placePanelNearFab();
    }
    applyFabPos();
    window.addEventListener('resize', applyFabPos, { passive: true });

    let dragging = false, moved = false, startPtrX = 0, startPtrY = 0, baseX = 0, baseY = 0, dragRaf = 0;

    fab.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      dragging = true; moved = false;
      startPtrX = e.clientX; startPtrY = e.clientY;
      baseX = pos.x; baseY = pos.y;
      fab.classList.add('dragging');
      fab.setPointerCapture(e.pointerId);
    });

    fab.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startPtrX, dy = e.clientY - startPtrY;
      if (!moved && Math.hypot(dx, dy) > 6) moved = true;
      if (!moved) return;
      pos = clampPos(baseX + dx, baseY + dy);
      if (!dragRaf) { dragRaf = requestAnimationFrame(() => { dragRaf = 0; applyFabPos(); }); }
    });

    function endFabDrag() {
      if (!dragging) return;
      dragging = false;
      fab.classList.remove('dragging');
      if (moved) { try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch {} }
      else setOpen(!panel.classList.contains('open'));
    }
    fab.addEventListener('pointerup', endFabDrag);
    fab.addEventListener('pointercancel', endFabDrag);

    const msgsEl = panel.querySelector('#op-adv-msgs');
    const quickEl = panel.querySelector('#op-adv-quick');
    const formEl = panel.querySelector('#op-adv-form');
    const inputEl = panel.querySelector('#op-adv-input');
    const sendBtn = panel.querySelector('#op-adv-send');

    let history = [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(CHAT_KEY) || '[]');
      if (Array.isArray(saved) && saved.length) history = saved;
    } catch {}

    function saveHistory() { try { sessionStorage.setItem(CHAT_KEY, JSON.stringify(history.slice(-14))); } catch {} }

    function appendMessage(role, text, suggestedService) {
      const wrap = document.createElement('div');
      wrap.className = 'op-adv-msg ' + (role === 'user' ? 'user' : 'bot');
      wrap.textContent = text;
      if (role !== 'user' && suggestedService) {
        const br = document.createElement('br');
        const link = document.createElement('a');
        link.className = 'op-adv-brief-cta';
        link.href = 'contact.html?service=' + encodeURIComponent(suggestedService);
        link.textContent = `Open Scope Builder: ${suggestedService} →`;
        wrap.appendChild(br); wrap.appendChild(link);
      }
      msgsEl.appendChild(wrap);
      msgsEl.scrollTop = msgsEl.scrollHeight;
      return wrap;
    }

    function renderInitial() {
      msgsEl.innerHTML = '';
      if (!history.length) {
        appendMessage('model', WELCOME_TEXT, null);
        quickEl.style.display = 'flex';
      } else {
        quickEl.style.display = 'none';
        history.forEach((m) => appendMessage(m.role, m.text, m.suggestedService || null));
      }
    }
    renderInitial();

    function setOpen(open) {
      if (open) placePanelNearFab();
      panel.classList.toggle('open', open);
      fab.setAttribute('aria-expanded', String(open));
      if (open) setTimeout(() => inputEl.focus(), 100);
    }

    panel.querySelector('#op-adv-close').addEventListener('click', () => setOpen(false));
    panel.querySelector('#op-adv-clear').addEventListener('click', () => { history = []; saveHistory(); renderInitial(); });

    async function sendQuery(text) {
      const clean = text.trim();
      if (!clean) return;
      quickEl.style.display = 'none';
      appendMessage('user', clean, null);

      const priorHistory = history.slice();
      history.push({ role: 'user', text: clean });
      saveHistory();

      sendBtn.disabled = true; inputEl.disabled = true;
      const typingNode = appendMessage('model', 'Thinking...', null);

      try {
        const res = await fetch('/api/concierge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: clean, history: priorHistory, page: window.location.pathname })
        });
        const data = await res.json();
        typingNode.remove();
        const replyText = data.reply || 'Feel free to send your project scope on contact.html or email opareexinfo@gmail.com.';
        const svc = data.suggestedService || null;
        appendMessage('model', replyText, svc);
        history.push({ role: 'model', text: replyText, suggestedService: svc });
        saveHistory();
      } catch {
        typingNode.remove();
        appendMessage('model', 'I could not reach the live studio line right now. Please share your project brief on contact.html or email opareexinfo@gmail.com.', null);
      } finally {
        sendBtn.disabled = false; inputEl.disabled = false; inputEl.focus();
      }
    }

    formEl.addEventListener('submit', (e) => { e.preventDefault(); const val = inputEl.value; inputEl.value = ''; sendQuery(val); });
    quickEl.querySelectorAll('.op-adv-chip').forEach((chip) => chip.addEventListener('click', () => sendQuery(chip.getAttribute('data-q'))));
// Liquid Sliding Nav Pill (Glides to hovered link, returns cleanly to active page)
  (function initNavPillSlider() {
    const nav = document.querySelector('.nav-pill-bar');
    if (!nav) return;
    const links = Array.from(nav.querySelectorAll('a'));
    if (!links.length) return;

    const slider = document.createElement('span');
    slider.className = 'nav-pill-slider';
    slider.setAttribute('aria-hidden', 'true');
    nav.prepend(slider);

    const activeLink = nav.querySelector('a[aria-current="page"]') || links[0];

    function moveTo(target, instant) {
      if (!target) return;
      links.forEach((a) => a.classList.toggle('pill-lit', a === target));
      const x = target.offsetLeft;
      const w = target.offsetWidth;
      if (instant) {
        const prev = slider.style.transition;
        slider.style.transition = 'none';
        slider.style.width = w + 'px';
        slider.style.transform = `translate3d(${x}px, 0, 0)`;
        slider.style.opacity = '1';
        void slider.offsetWidth;
        slider.style.transition = prev;
      } else {
        slider.style.width = w + 'px';
        slider.style.transform = `translate3d(${x}px, 0, 0)`;
        slider.style.opacity = '1';
      }
    }

    moveTo(activeLink, true);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => moveTo(activeLink, true));
    }
    window.addEventListener('resize', () => moveTo(activeLink, true), { passive: true });

    links.forEach((a) => {
      a.addEventListener('pointerenter', () => moveTo(a, false));
      a.addEventListener('focus', () => moveTo(a, false));
    });
    nav.addEventListener('pointerleave', () => moveTo(activeLink, false));
    nav.addEventListener('focusout', (e) => {
      if (!nav.contains(e.relatedTarget)) moveTo(activeLink, false);
    });
  })();
