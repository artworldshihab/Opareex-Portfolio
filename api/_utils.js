const crypto = require('crypto');

const OWNER = process.env.GITHUB_OWNER || 'artworldshihab';
const REPO = process.env.GITHUB_REPO || 'Opareex-Portfolio';
const BRANCH = process.env.GITHUB_BRANCH || 'main';
const COOKIE_NAME = 'opareex_session';

function getSessionSecret() {
  const base = [
    process.env.ADMIN_PASSCODE || 'opareex-fallback-secret',
    process.env.GITHUB_TOKEN || 'no-gh',
    process.env.GEMINI_API_KEY || 'no-gem'
  ].join(':');
  return crypto.createHash('sha256').update(base).digest('hex');
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body;
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  });
  return out;
}

function signSession(payloadObj) {
  const data = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifySession(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function setSessionCookie(res, token, maxAgeSec = 60 * 60 * 24 * 7) {
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSec}`
  ];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordHash(password, salt, expectedHash) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function githubGetFile(filePath) {
  const headers = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'Opareex-Core-OS'
  };
  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${filePath}?ref=${BRANCH}`;
  const res = await fetch(url, { headers });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub GET failed (${res.status})`);
  const data = await res.json();
  const content = Buffer.from(data.content, 'base64').toString('utf8');
  return { sha: data.sha, content };
}

async function githubPutFile(filePath, contentString, message) {
  if (!process.env.GITHUB_TOKEN) {
    throw new Error('GITHUB_TOKEN is not set in Vercel Environment Variables.');
  }
  const existing = await githubGetFile(filePath);
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${filePath}`;
  const body = {
    message: message || `Update ${filePath} via Opareex Core OS`,
    content: Buffer.from(contentString, 'utf8').toString('base64'),
    branch: BRANCH
  };
  if (existing && existing.sha) body.sha = existing.sha;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${process.env.GITHUB_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'Opareex-Core-OS'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub PUT failed (${res.status}): ${errText}`);
  }
  return res.json();
}

module.exports = {
  parseBody,
  signSession,
  verifySession,
  setSessionCookie,
  hashPassword,
  verifyPasswordHash,
  githubGetFile,
  githubPutFile
};
