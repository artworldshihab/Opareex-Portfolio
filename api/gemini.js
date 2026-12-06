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

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const session = verifySession(req);
  if (!session) return res.status(401).json({ error: 'Unauthorized.' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'API Key missing.' });

  const { command, currentConfig } = parseBody(req);

  const systemInstruction = `You are OPAREEX CORE AI. You must return ONLY valid JSON.
  User Command: ${command}
  Current Config: ${JSON.stringify(currentConfig)}
  
  Instructions:
  1. If the user wants to change settings, provide the update in a "patch" field.
  2. If the user wants an explanation, provide it in the "reply" field.
  3. Respond in this JSON format strictly:
  {
    "reply": "Your brief explanation here",
    "patch": { "key": "value" }
  }
  Do not include any other text outside the curly braces.`;

  const payload = {
    contents: [{ role: 'user', parts: [{ text: command }] }],
    generationConfig: { responseMimeType: "application/json" }
  };

  try {
    const response = await callGeminiModel(process.env.GEMINI_MODEL || 'gemini-1.5-flash', apiKey, payload);
    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    
    // JSON ক্লিনার: সম্ভাব্য মার্কার বা টেক্সট রিমুভাল
    const cleanJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson);
    
    return res.status(200).json({
      model: 'gemini-1.5-flash',
      reply: parsed.reply || 'Configuration updated.',
      patch: parsed.patch || null
    });
  } catch (err) {
    return res.status(500).json({ 
      error: 'Failed to process AI response',
      debug: err.message 
    });
  }
};
