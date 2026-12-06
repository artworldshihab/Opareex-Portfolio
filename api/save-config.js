const { parseBody, verifySession, githubPutFile } = require('./_utils');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const session = verifySession(req);
  if (!session) return res.status(401).json({ error: 'Unauthorized' });

  const { config, commitMessage } = parseBody(req);
  if (!config || typeof config !== 'object') {
    return res.status(400).json({ error: 'Invalid site-config payload.' });
  }

  try {
    const formatted = JSON.stringify(config, null, 2) + '\n';
    const ghRes = await githubPutFile(
      'assets/data/site-config.json',
      formatted,
      commitMessage || 'Update site-config.json via Opareex Core OS'
    );
    return res.status(200).json({
      ok: true,
      commitSha: ghRes?.commit?.sha || '',
      message: 'Saved to GitHub! Vercel will rebuild & publish live in ~15 seconds.'
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
