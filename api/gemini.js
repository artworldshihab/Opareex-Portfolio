const { parseBody, verifySession } = require('./_utils');

async function callGeminiModel(model, apiKey, bodyPayload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyPayload)
  });
  return res;
}

async function discoverFallbackModel(apiKey) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
  if (!res.ok) return null;
  const data = await res.json();
  const candidates = (data.models || []).filter(
    (m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent')
  );
  const flash = candidates.find((m) => /flash/i.test(m.name));
  const chosen = flash || candidates[0];
  return chosen ? chosen.name.replace(/^models\//, '') : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const session = verifySession(req);
  if (!session) return res.status(401).json({ error: 'Unauthorized. Please log into Opareex Core OS.' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is missing in Vercel Environment Variables.' });
  }

  const { command, currentConfig, mode } = parseBody(req);
  if (!command || typeof command !== 'string') {
    return res.status(400).json({ error: 'Command prompt is required.' });
  }

  const systemInstruction = `You are OPAREEX AI ARCHITECT inside the private 192.168.0.1 router-style Control OS for Opareex (Creative, Web & AI Automation Studio).
You receive the user's natural-language command (in English, Bengali, or Banglish) and the current site-config.json.
Your job:
1. If the user asks to change colors, hero 3D engine ("halo", "facet", "cube", "valley"), typography/copy, brand info, animation speeds, admin terminal theme, services, videos, or projects: return a valid JSON object containing:
   - "reply": short clear explanation of what you changed (in friendly concise English/Banglish matching the user)
   - "patch": a deep-partial JSON object matching the exact keys of site-config.json that should be updated.
2. Never invent fake client testimonials, fake statistics, or illegal/unofficial social scraping claims.
3. Always return strictly valid JSON with shape: { "reply": "...", "patch": { ... } } (use "patch": null if no config edit is needed).`;

  const payload = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `MODE: ${mode || 'edit'}\nUSER COMMAND: ${command}\n\nCURRENT CONFIG JSON:\n${JSON.stringify(currentConfig || {}, null, 2)}`
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: 'application/json'
    }
  };

  const tryModels = [
    process.env.GEMINI_MODEL,
    'gemini-2.5-flash',
    'gemini-3.5-flash',
    'gemini-2.0-flash'
  ].filter(Boolean);

  let response = null;
  let usedModel = '';

  for (const model of tryModels) {
    const r = await callGeminiModel(model, apiKey, payload);
    if (r.ok) {
      response = r;
      usedModel = model;
      break;
    }
    if (r.status !== 404) {
      const errTxt = await r.text();
      return res.status(r.status).json({ error: `Gemini error (${model}): ${errTxt}` });
    }
  }

  if (!response) {
    const discovered = await discoverFallbackModel(apiKey);
    if (discovered) {
      const r = await callGeminiModel(discovered, apiKey, payload);
      if (r.ok) {
        response = r;
        usedModel = discovered;
      } else {
        const errTxt = await r.text();
        return res.status(r.status).json({ error: `Gemini error (${discovered}): ${errTxt}` });
      }
    }
  }

  if (!response) {
    return res.status(502).json({ error: 'No available Gemini generateContent model found for this API key.' });
  }

  const result = await response.json();
  const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

  try {
    const parsed = JSON.parse(rawText);
    return res.status(200).json({
      model: usedModel,
      reply: parsed.reply || 'Updated configuration.',
      patch: parsed.patch || null
    });
  } catch {
    return res.status(200).json({
      model: usedModel,
      reply: rawText,
      patch: null
    });
  }
};
