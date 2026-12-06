const { parseBody, verifySession, githubGetFile, githubPutFile } = require('./_utils');

async function callGemini(model, apiKey, payload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

const PRIMARY_MODELS = [
  process.env.GEMINI_MODEL,
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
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
  const { action, command, targetFile, fileContent, commitMessage, contextData, imageBase64, mimeType } = body;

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

  // 3. Autonomous AI Command Execution (Text + Vision Support)
  if (!command && !imageBase64) {
    return res.status(400).json({ error: 'Command prompt or screenshot image required.' });
  }

  const systemInstruction = `You are OPAREEX AGENT — an ultra-advanced Autonomous Full-Stack AI Engineer for Opareex Studio.
You have direct read/write authority across the repository.
The user may provide text instructions, a screenshot/image of a UI bug or design issue, or both.
Analyze the user's instructions and visual evidence (screenshot). 
If fixes are needed in site-config.json, provide a "configPatch".
If structural HTML/CSS fixes are needed, provide "fileEdits" targeting the appropriate file (e.g. assets/css/opareex.css, index.html, etc.).
Always respond STRICTLY in this JSON format with no markdown wrappers outside the JSON:
{
  "reply": "Clear, professional explanation of your diagnosis and visual fixes in English or Banglish",
  "configPatch": null | { ...updates... },
  "fileEdits": null | [ { "path": "filename", "content": "..." } ]
}`;

  const userParts = [];
  if (imageBase64) {
    const cleanB64 = imageBase64.replace(/^data:image\/[a-z]+;base64,/, '');
    userParts.push({
      inlineData: {
        mimeType: mimeType || 'image/png',
        data: cleanB64
      }
    });
  }
  userParts.push({
    text: `USER INSTRUCTION: ${command || 'Analyze this screenshot and fix any visual or design issues.'}\n\nCURRENT CONFIG:\n${JSON.stringify(contextData || {}, null, 2)}`
  });

  const payload = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: userParts }],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json'
    }
  };

  let response = null;
  let activeModel = '';

  for (const model of PRIMARY_MODELS) {
    try {
      const r = await callGemini(model, apiKey, payload);
      if (r.ok) {
        response = r;
        activeModel = model;
        break;
      }
    } catch {}
  }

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
    return res.status(503).json({ error: 'All Gemini vision model tiers are busy. Retry in a moment.' });
  }

  try {
    const data = await response.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const clean = raw.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(clean);

    return res.status(200).json({
      model: activeModel,
      reply: parsed.reply || 'Visual analysis completed.',
      configPatch: parsed.configPatch || null,
      fileEdits: parsed.fileEdits || null
    });
  } catch (err) {
    return res.status(200).json({
      model: activeModel,
      reply: 'Analyzed screenshot, but response required fallback format.',
      configPatch: null,
      fileEdits: null
    });
  }
};
