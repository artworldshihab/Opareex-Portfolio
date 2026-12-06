const { parseBody, verifySession, githubGetFile, githubPutFile } = require('./_utils');

async function callGemini(model, apiKey, payload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

// Fallback Chain: if one model is 503/busy, jump immediately to the next
const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const session = verifySession(req);
  if (!session) return res.status(401).json({ error: 'Unauthorized. Agent Kernel locked.' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'GEMINI_API_KEY missing in Vercel.' });

  const body = parseBody(req);
  const { action, command, targetFile, fileContent, commitMessage, contextData } = body;

  // 1. Direct File Read Tool
  if (action === 'read-file') {
    try {
      const file = await githubGetFile(targetFile || 'assets/data/site-config.json');
      if (!file) return res.status(404).json({ error: `File ${targetFile} not found on GitHub repository.` });
      return res.status(200).json({ path: targetFile, content: file.content, sha: file.sha });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  // 2. Direct File Write Tool
  if (action === 'write-file') {
    if (!process.env.GITHUB_TOKEN) return res.status(500).json({ error: 'GITHUB_TOKEN is required for direct commits.' });
    if (!targetFile || fileContent === undefined) return res.status(400).json({ error: 'targetFile and fileContent required.' });
    try {
      const result = await githubPutFile(targetFile, fileContent, commitMessage || `[Opareex Agent] Update ${targetFile}`);
      return res.status(200).json({ ok: true, path: targetFile, commitSha: result?.commit?.sha || '' });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  // 3. Autonomous AI Command Execution
  if (!command || typeof command !== 'string') {
    return res.status(400).json({ error: 'Command prompt required.' });
  }

  const systemInstruction = `You are OPAREEX AGENT — an ultra-advanced Autonomous Full-Stack AI Engineer for Opareex Studio.
You have direct read/write access to the entire repository:
- HTML pages: index.html, services.html, work.html, about.html, contact.html, 404.html, admin.html
- Styles: assets/css/opareex.css
- Engines: assets/js/opareex-core.js, assets/js/hero-engines.js
- Central Config: assets/data/site-config.json

CAPABILITIES:
1. If the user asks for a theme, text, video, or hero 3D change, update "configPatch" targeting assets/data/site-config.json.
2. If the user asks for layout, HTML structure, CSS styling, or script logic changes, you can provide "fileEdits" array:
   [{ "path": "filename.ext", "mode": "replace"|"diff", "content": "full updated content or replacement block" }]
3. Respond STRICTLY in this JSON format with no markdown wrappers outside the JSON:
{
  "reply": "Clear, professional explanation of your changes in concise English or Banglish",
  "configPatch": null | { ...deep-partial config updates... },
  "fileEdits": null | [ { "path": "...", "content": "..." } ]
}`;

  const payload = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `USER INSTRUCTION: ${command}\n\nCONTEXT (CURRENT CONFIG & FILE STATES):\n${JSON.stringify(contextData || {}, null, 2)}`
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json'
    }
  };

  let response = null;
  let activeModel = '';

  for (const model of MODELS) {
    try {
      const r = await callGemini(model, apiKey, payload);
      if (r.ok) {
        response = r;
        activeModel = model;
        break;
      }
      if (r.status !== 503 && r.status !== 429) {
        const errText = await r.text();
        return res.status(r.status).json({ error: `Gemini error (${model}): ${errText}` });
      }
    } catch {
      // Continue to next model in fallback chain
    }
  }

  if (!response) {
    return res.status(503).json({ error: 'All Gemini model tiers are temporarily busy. Please retry in 10 seconds.' });
  }

  try {
    const data = await response.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const clean = raw.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(clean);

    return res.status(200).json({
      model: activeModel,
      reply: parsed.reply || 'Execution completed.',
      configPatch: parsed.configPatch || null,
      fileEdits: parsed.fileEdits || null
    });
  } catch (err) {
    return res.status(200).json({
      model: activeModel,
      reply: 'Executed command, but response required fallback format.',
      configPatch: null,
      fileEdits: null,
      debug: err.message
    });
  }
};
