const crypto = require('crypto');
const {
  parseBody,
  signSession,
  verifySession,
  setSessionCookie,
  hashPassword,
  verifyPasswordHash,
  githubGetFile,
  githubPutFile
} = require('./_utils');

async function verifyIncomingPasscode(passcode) {
  if (!passcode || typeof passcode !== 'string') return false;

  try {
    const authFile = await githubGetFile('assets/data/auth.json');
    if (authFile && authFile.content) {
      const parsed = JSON.parse(authFile.content);
      if (parsed && parsed.salt && parsed.hash) {
        return verifyPasswordHash(passcode, parsed.salt, parsed.hash);
      }
    }
  } catch {}

  const envPass = process.env.ADMIN_PASSCODE;
  if (!envPass) return false;
  const a = Buffer.from(passcode);
  const b = Buffer.from(envPass);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const session = verifySession(req);
    return res.status(200).json({
      authenticated: Boolean(session),
      hasGemini: Boolean(process.env.GEMINI_API_KEY),
      hasGitHub: Boolean(process.env.GITHUB_TOKEN),
      hasEnvPass: Boolean(process.env.ADMIN_PASSCODE)
    });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = parseBody(req);
  const action = body.action || 'login';

  if (action === 'logout') {
    setSessionCookie(res, '', 0);
    return res.status(200).json({ ok: true });
  }

  if (action === 'login') {
    if (!process.env.ADMIN_PASSCODE) {
      return res.status(500).json({ error: 'ADMIN_PASSCODE is missing in Vercel Environment Variables.' });
    }
    const ok = await verifyIncomingPasscode(body.passcode || '');
    if (!ok) return res.status(401).json({ error: 'Invalid passcode.' });

    const token = signSession({ role: 'admin', exp: Date.now() + 1000 * 60 * 60 * 24 * 7 });
    setSessionCookie(res, token);
    return res.status(200).json({ ok: true });
  }

  if (action === 'change-password') {
    const session = verifySession(req);
    if (!session) return res.status(401).json({ error: 'Unauthorized' });

    const newPass = (body.newPasscode || '').trim();
    if (newPass.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }

    const { salt, hash } = hashPassword(newPass);
    const payload = JSON.stringify({ algorithm: 'scrypt', salt, hash, updatedAt: new Date().toISOString() }, null, 2);

    try {
      await githubPutFile('assets/data/auth.json', payload, 'Update admin passcode hash via Opareex Core OS');
      return res.status(200).json({ ok: true, message: 'Admin password updated and saved securely.' });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(400).json({ error: 'Unknown action' });
};
