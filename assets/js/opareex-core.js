/* ==========================================================================
   OPAREEX CORE OS — CENTRAL SCRIPT (120FPS ENGINE & UX)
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

  // Load configuration with preview support
  (async function loadConfig() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') === '1') {
      try {
        const draft = sessionStorage.getItem('opareex_preview_config');
        if (draft) {
          applySiteConfig(JSON.parse(draft));
          return;
        }
      } catch {}
    }

    try {
      const res = await fetch('assets/data/site-config.json?v=' + Math.floor(Date.now() / 15000));
      if (res.ok) {
        const cfg = await res.json();
        applySiteConfig(cfg);
      }
    } catch {}
  })();

  // Scroll Progress Hairline
  const progressBar = document.getElementById('scroll-progress');
  function updateProgress() {
    if (!progressBar) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progressBar.style.transform = `scaleX(${ratio})`;
  }
  window.addEventListener('scroll', updateProgress, { passive: true });
  updateProgress();

  // Mobile Drawer Control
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

  // Scroll Reveal Observer
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // Scramble Hover FX
  const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  document.querySelectorAll('[data-scramble]').forEach((el) => {
    const orig = el.textContent;
    let iv = null;
    el.addEventListener('pointerenter', () => {
      if (reducedMotion) return;
      let iter = 0;
      clearInterval(iv);
      iv = setInterval(() => {
        el.textContent = orig
          .split('')
          .map((ch, idx) => (ch === ' ' || idx < iter ? orig[idx] : CHARS[Math.floor(Math.random() * CHARS.length)]))
          .join('');
        iter += 0.55;
        if (iter >= orig.length) {
          clearInterval(iv);
          el.textContent = orig;
        }
      }, 22);
    });
  });

  // Magnetic 3D Card Tilt
  if (finePointer && !reducedMotion) {
    document.querySelectorAll('.tilt-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(1000px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 4).toFixed(2)}deg) translate3d(0,-3px,0)`;
      });
      card.addEventListener('pointerleave', () => {
        card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translate3d(0,0,0)';
      });
    });
  }

  // 120fps Custom Cursor + Light Ambient Particles
  const dot = document.getElementById('op-cursor-dot');
  const ring = document.getElementById('op-cursor-ring');
  const canvas = document.getElementById('op-ambient-canvas');
  const ctx = canvas ? canvas.getContext('2d', { alpha: true }) : null;

  let w = window.innerWidth, h = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.75);

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    if (canvas) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  let targetX = w * 0.5, targetY = h * 0.5;
  let dotX = targetX, dotY = targetY;
  let ringX = targetX, ringY = targetY;
  window.OPAREEX_POINTER = { x: targetX, y: targetY, active: false };

  if (finePointer) {
    window.addEventListener('pointermove', (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
      window.OPAREEX_POINTER.x = targetX;
      window.OPAREEX_POINTER.y = targetY;
      window.OPAREEX_POINTER.active = true;
    }, { passive: true });

    document.querySelectorAll('a, button, [role="button"], [data-cursor-label]').forEach((el) => {
      el.addEventListener('pointerenter', () => {
        document.body.classList.add('cursor-active');
        const lbl = el.getAttribute('data-cursor-label');
        if (lbl && ring) {
          ring.textContent = lbl;
          document.body.classList.add('cursor-labeled');
        }
      });
      el.addEventListener('pointerleave', () => {
        document.body.classList.remove('cursor-active', 'cursor-labeled');
        if (ring) ring.textContent = '';
      });
    });
  }

  const COUNT = 48;
  const px = new Float32Array(COUNT), py = new Float32Array(COUNT);
  const pvx = new Float32Array(COUNT), pvy = new Float32Array(COUNT);
  const pr = new Float32Array(COUNT), plime = new Uint8Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    px[i] = Math.random() * w; py[i] = Math.random() * h;
    pvx[i] = (Math.random() - 0.5) * 14; pvy[i] = -8 - Math.random() * 14;
    pr[i] = 0.9 + Math.random() * 1.7; plime[i] = Math.random() > 0.45 ? 1 : 0;
  }

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden || reducedMotion) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    const kDot = 1 - Math.exp(-34 * dt);
    const kRing = 1 - Math.exp(-15 * dt);
    dotX += (targetX - dotX) * kDot;
    dotY += (targetY - dotY) * kDot;
    ringX += (targetX - ringX) * kRing;
    ringY += (targetY - ringY) * kRing;

    if (finePointer && dot && ring) {
      dot.style.transform = `translate3d(${dotX}px, ${dotY}px, 0)`;
      ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
    }

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const accentHex = getComputedStyle(document.documentElement).getPropertyValue('--lime').trim() || '#c9f300';
      for (let i = 0; i < COUNT; i++) {
        px[i] += pvx[i] * dt; py[i] += pvy[i] * dt;
        if (px[i] < -10) px[i] = w + 10;
        if (px[i] > w + 10) px[i] = -10;
        if (py[i] < -10) py[i] = h + 10;
        ctx.beginPath();
        ctx.arc(px[i], py[i], pr[i], 0, Math.PI * 2);
        ctx.fillStyle = plime[i] ? accentHex + '77' : 'rgba(244, 243, 238, 0.22)';
        ctx.fill();
      }
    }
  }
  requestAnimationFrame(loop);
})();
