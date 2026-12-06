const { parseBody, verifySession } = require('./_utils');

async function callGeminiModel(model, apiKey, bodyPayload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyPayload)
  });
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
  if (!session) return res.status(401).json({ error: 'Unauthorized. Please log in again.' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'GEMINI_API_KEY missing in Vercel.' });

  const { command, currentConfig } = parseBody(req);
  if (!command || typeof command !== 'string') {
    return res.status(400).json({ error: 'Command is required.' });
  }

  const systemInstruction = `You are OPAREEX AI ARCHITECT inside the 192.168.0.1 router-style Control OS.
The user gives commands in English, Bengali, or Banglish to edit their website configuration (site-config.json).
Exact schema of site-config.json:
- brand: { name, tagline, email, facebook, facebookUrl, instagram, instagramUrl, siteUrl }
- theme: { bg, surfaceSolid, ink, accent, accentInk }
- motion: { activeHero ("halo"|"facet"|"cube"|"valley"), animationSpeed (number 0.4..2.0), particleCount, smoothScroll, customCursor }
- adminTheme: { panelTitle, accent, bg, promptPrefix }
- hero: { badge, titleTop, morphWords (array of strings), titleBottom, lead, primaryCta, secondaryCta }
- videos: array of { title, category, aspect ("16:9"|"9:16"), type ("mp4"|"youtube"), src, poster, note }
- projects: array of { id, cat, badge, title, short, sub, img, desc, points }

RULES:
1. Return ONLY a valid JSON object: { "reply": "short helpful message", "patch": { ... } }.
2. "patch" must contain ONLY the keys to update (deep-merged on client; for arrays like "videos" or "projects", return the full updated array including existing items).
3. If the user asks to show the patch/JSON or asks a question without wanting edits, set "patch": null and answer clearly inside "reply".
4. Never fabricate client testimonials or false statistics.`;

  const payload = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `USER COMMAND: ${command}\n\nCURRENT SITE-CONFIG.JSON:\n${JSON.stringify(currentConfig || {}, null, 2)}`
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.35,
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
      }
    }
  }

  if (!response) {
    return res.status(502).json({ error: 'No compatible Gemini model found for your API key.' });
  }

  try {
    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const match = rawText.match(/\{[\s\S]*\}/);
    const cleanJson = (match ? match[0] : rawText).replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson);

    return res.status(200).json({
      model: usedModel,
      reply: parsed.reply || 'Configuration updated.',
      patch: parsed.patch || null
    });
  } catch (err) {
    return res.status(200).json({
      model: usedModel,
      reply: 'Could not parse AI JSON cleanly. Please try rephrasing.',
      patch: null,
      debug: err.message
    });
  }
};
