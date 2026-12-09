// api/track.js — Real-Time Opareex Project Tracking API (GitHub-backed, Privacy-Filtered)

function getRepoConfig() {
  const token = process.env.GITHUB_TOKEN || '';
  const rawRepo = process.env.GITHUB_REPO || '';
  let owner = process.env.GITHUB_OWNER || process.env.VERCEL_GIT_REPO_OWNER || '';
  let repo = process.env.VERCEL_GIT_REPO_SLUG || '';

  if (rawRepo.includes('/')) {
    const parts = rawRepo.split('/');
    owner = parts[0].trim();
    repo = parts[1].trim();
  } else if (rawRepo) {
    repo = rawRepo.trim();
  }

  const branch = process.env.GITHUB_BRANCH || process.env.VERCEL_GIT_COMMIT_REF || 'main';
  return { token, owner, repo, branch };
}

const ORDERS_PATH = 'assets/data/orders.json';

// IP Rate limit for public POST registration (max 8 submissions / 5 mins)
const postRateMap = new Map();
function isPostLimited(ip) {
  const now = Date.now();
  const win = 5 * 60 * 1000;
  const entry = postRateMap.get(ip) || { count: 0, start: now };
  if (now - entry.start > win) {
    postRateMap.set(ip, { count: 1, start: now });
    return false;
  }
  entry.count += 1;
  postRateMap.set(ip, entry);
  return entry.count > 8;
}

async function readOrdersFromGitHub(cfg) {
  const url = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${ORDERS_PATH}?ref=${encodeURIComponent(cfg.branch)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'opareex-tracker'
    },
    cache: 'no-store'
  });

  if (res.status === 404) return { orders: [], sha: null };
  if (!res.ok) throw new Error(`GitHub read failed (${res.status})`);

  const json = await res.json();
  const decoded = Buffer.from(json.content || '', 'base64').toString('utf8');
  let orders = [];
  try {
    const parsed = JSON.parse(decoded);
    if (Array.isArray(parsed)) orders = parsed;
  } catch {
    orders = [];
  }
  return { orders, sha: json.sha };
}

async function writeOrdersToGitHub(cfg, orders, sha, message) {
  const url = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${ORDERS_PATH}`;
  const contentB64 = Buffer.from(JSON.stringify(orders, null, 2) + '\n', 'utf8').toString('base64');
  const body = {
    message: message || '[Opareex Tracker] Update orders.json',
    content: contentB64,
    branch: cfg.branch
  };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'opareex-tracker'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const err = new Error(`GitHub write failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function sanitizePublicOrder(o) {
  if (!o) return null;
  const fullName = String(o.clientName || 'Client').trim();
  const firstName = fullName.split(/\s+/)[0] || 'Client';
  return {
    id: String(o.id || '').toUpperCase(),
    clientLabel: o.org ? `${firstName} (${o.org})` : firstName,
    services: Array.isArray(o.services) ? o.services : [],
    platforms: Array.isArray(o.platforms) ? o.platforms : [],
    timeline: String(o.timeline || 'Not specified'),
    budget: String(o.budget || 'Flexible'),
    stage: Number.isFinite(Number(o.stage)) ? Math.max(0, Math.min(4, Number(o.stage))) : 0,
    progress: Number.isFinite(Number(o.progress)) ? Math.max(0, Math.min(100, Number(o.progress))) : 10,
    statusLabel: String(o.statusLabel || 'BRIEF RECEIVED'),
    milestones: Array.isArray(o.milestones) ? o.milestones : [],
    publicNote: String(o.publicNote || 'Brief received by Opareex Studio. Initial review & feasibility check in progress.'),
    deliverableUrl: String(o.deliverableUrl || ''),
    createdAt: o.createdAt || '',
    updatedAt: o.updatedAt || o.createdAt || ''
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const cfg = getRepoConfig();

  if (req.method === 'GET') {
    const id = String(req.query?.id || '').trim().toUpperCase();
    if (!id || !/^OPX-[A-Z0-9-]{4,24}$/.test(id)) {
      return res.status(400).json({ found: false, error: 'Please enter a valid Tracking ID (e.g. OPX-2026-1234).' });
    }

    if (!cfg.token || !cfg.owner || !cfg.repo) {
      return res.status(200).json({ found: false, offline: true, error: 'Live sync unavailable.' });
    }

    try {
      const { orders } = await readOrdersFromGitHub(cfg);
      const found = orders.find((o) => String(o.id || '').trim().toUpperCase() === id);
      if (!found) {
        return res.status(404).json({ found: false, error: `No project found for Tracking ID "${id}".` });
      }
      return res.status(200).json({ found: true, order: sanitizePublicOrder(found) });
    } catch (err) {
      return res.status(500).json({ found: false, error: 'Could not query tracking registry.' });
    }
  }

  if (req.method === 'POST') {
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    if (isPostLimited(ip)) {
      return res.status(429).json({ ok: false, error: 'Rate limit reached. Try again shortly.' });
    }

    if (!cfg.token || !cfg.owner || !cfg.repo) {
      return res.status(200).json({ ok: false, offline: true });
    }

    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const id = String(body.id || '').trim().toUpperCase();
      if (!/^OPX-[A-Z0-9-]{4,24}$/.test(id)) {
        return res.status(400).json({ ok: false, error: 'Invalid Tracking ID format.' });
      }

      const services = Array.isArray(body.services) ? body.services.slice(0, 7).map((s) => String(s).slice(0, 80)) : [];
      const platforms = Array.isArray(body.platforms) ? body.platforms.slice(0, 8).map((p) => String(p).slice(0, 60)) : [];
      const nowIso = new Date().toISOString();

      const newOrder = {
        id,
        clientName: String(body.name || 'Client').trim().slice(0, 80),
        email: String(body.email || '').trim().slice(0, 120),
        org: String(body.org || '').trim().slice(0, 80),
        referenceLink: String(body.link || '').trim().slice(0, 200),
        services,
        platforms,
        timeline: String(body.timeline || 'Not specified').slice(0, 40),
        budget: String(body.budget || 'Flexible').slice(0, 40),
        description: String(body.description || '').trim().slice(0, 1500),
        stage: 0,
        progress: 10,
        statusLabel: 'BRIEF RECEIVED',
        milestones: [
          { label: 'Brief Received & Logged', done: true },
          { label: 'Feasibility & Official API Review', done: false },
          { label: 'Design & Engineering Sprint', done: false },
          { label: 'Cross-Device QA & Client Review', done: false },
          { label: 'Final Delivery & 100% IP Handover', done: false }
        ],
        publicNote: 'Your project brief has been logged into Opareex Studio. Direct builder triage within 24 hours.',
        privateNotes: '',
        deliverableUrl: '',
        createdAt: nowIso,
        updatedAt: nowIso
      };

      // Retry once on 409 SHA conflict
      for (let attempt = 0; attempt < 2; attempt++) {
        const { orders, sha } = await readOrdersFromGitHub(cfg);
        const existingIdx = orders.findIndex((o) => String(o.id || '').toUpperCase() === id);
        if (existingIdx >= 0) {
          // Do not overwrite admin progress if order already exists
          return res.status(200).json({ ok: true, id, existing: true });
        }
        orders.unshift(newOrder);
        try {
          await writeOrdersToGitHub(cfg, orders.slice(0, 200), sha, `[Opareex Tracker] New brief ${id}`);
          return res.status(200).json({ ok: true, id });
        } catch (err) {
          if (err.status === 409 && attempt === 0) continue;
          throw err;
        }
      }
    } catch (err) {
      return res.status(500).json({ ok: false, error: 'Failed to register tracking ID.' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
