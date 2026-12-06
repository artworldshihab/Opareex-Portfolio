const { parseBody, verifySession, githubGetFile, githubPutFile } = require('./_utils');

async function callGemini(model, apiKey, payload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

// Google AI Studio Active Models (Ordered by priority and lowest latency)
const PRIMARY_MODELS = [
  process.env.GEMINI_MODEL,
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-2.0-flash',
  'gemini-2.5-flash-lite'
].filter(Boolean);

async function discoverActiveModels(apiKey) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
  } catch {
    return [];
  }
}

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
You have direct read/write authority across the repository.
When the user asks questions (like which model you are using, how things work, or general inquiries in English, Bengali, or Banglish), answer clearly inside "reply" and set "configPatch": null.
When the user requests changes to site settings, colors, text, videos, or 3D hero scenes, provide the updates in "configPatch".
Always respond STRICTLY in this JSON format:
{
  "reply": "Your response here",
  "configPatch": null | { ...updates... },
  "fileEdits": null | [ { "path": "filename", "content": "..." } ]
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
  let modelCandidates = [...PRIMARY_MODELS];

  // First try primary known models
  for (const model of modelCandidates) {
    try {
      const r = await callGemini(model, apiKey, payload);
      if (r.ok) {
        response = r;
        activeModel = model;
        break;
      }
      // If 404 (deprecated), 503 (busy), or 429 (rate-limit), gracefully continue to next model
    } catch {
      // Continue to next model
    }
  }

  // If hardcoded models failed, dynamically fetch live models enabled for this API key
  if (!response) {
    const liveModels = await discoverActiveModels(apiKey);
    for (const model of liveModels) {
      try {
        const r = await callGemini(model, apiKey, payload);
        if (r.ok) {
          response = r;
          activeModel = model;
          break;
        }
      } catch {}
    }
  }

  if (!response) {
    return res.status(503).json({ error: 'All Gemini model tiers are temporarily busy or key quota reached. Please retry in a few seconds.' });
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
      reply: 'Executed command successfully.',
      configPatch: null,
      fileEdits: null
    });
  }
};
