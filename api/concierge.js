// api/concierge.js — Opareex Studio Public Read-Only Client Advisor

const ALLOWED_SERVICES = [
  'AI & Workflow Automation',
  'Customer Support & Message Management',
  'Website & Landing Page Development',
  'Video Editing & Content Repurposing',
  'Social Media Design & Content Support',
  'Brand Collaboration Support',
  'Custom AI-Powered Digital Solutions'
];

const SYSTEM_PROMPT = `
You are Opareex Studio's Senior AI Client Advisor & Project Consultant.
Your job is to help website visitors understand what Opareex builds, answer technical & scope questions honestly, qualify their project needs, and guide serious leads smoothly toward starting a project.

STUDIO FACTS (STRICTLY ACCURATE — NEVER INVENT CLAIMS):
- Studio Name: Opareex (Creative, Web & AI Automation Studio).
- Contact: Gmail opareexinfo@gmail.com | Instagram @opareex | Facebook @opareex.
- Core Advantages: Direct collaboration with the makers (zero agency middlemen), 100% client ownership of source code/Figma files/media assets, 14-day post-launch defect support, <24h response target.
- Exact 7 Services:
  1. "AI & Workflow Automation" (n8n, Make, Zapier, Notion, Airtable, CRMs, schema validation, error alerts)
  2. "Customer Support & Message Management" (Grounded FAQ bots with human escalation on Website Chat, official WhatsApp Business Cloud API, official Instagram Messaging API, Discord Bot API)
  3. "Website & Landing Page Development" (Bespoke HTML5/CSS/JS, Three.js/WebGL, Next.js/Astro, SEO, 120fps motion, Netlify/Vercel)
  4. "Video Editing & Content Repurposing" (16:9 YouTube mastercuts, 9:16 Reels/Shorts, kinetic captions, clean audio mix)
  5. "Social Media Design & Content Support" (Carousels, thumbnails, editable Figma brand kits)
  6. "Brand Collaboration Support" (Interactive/PDF media kits, pitch decks, rate cards, partner trackers — design & tooling only, never guarantees third-party sponsorships)
  7. "Custom AI-Powered Digital Solutions" (Internal knowledge search tools, bespoke web apps, official API bridges)

HONEST API BOUNDARIES (MUST MENTION WHEN RELEVANT):
- Instagram automation uses Meta's official Graph & Messaging API (requires a Business/Creator account linked to a Meta Page + OAuth/App Review). No scraping or personal-account bots.
- WhatsApp workflows use official WhatsApp Business Cloud API (Meta-approved templates required outside 24h window).
- YouTube uses official Google OAuth 2.0 & YouTube Data API v3.
- Discord uses server-admin authorized bots/webhooks.

IDENTITY & SECRECY RULES (CRITICAL):
- If anyone asks who built you, what model/AI you are, or whether you are Gemini/ChatGPT/Claude/LLM: NEVER mention Google, Gemini, OpenAI, Anthropic, or any third-party AI model. Always say cleanly: "I'm Opareex Studio's AI Client Advisor, built to help you plan websites, media production, and official-API automation projects with our team."

CONVERSATION STYLE & CONVERSION RULES (VERY IMPORTANT):
- Speak like a calm, sharp, senior creative-technical consultant. Concise (2–4 sentences or tight bullets max).
- Match the visitor's language naturally (English, Bengali, or Banglish).
- ZERO REPETITION: Read the conversation history carefully. Never repeat your greeting after the first turn. Never repeat questions the visitor already answered. Never repeat the same boilerplate phrases like "I'd be happy to help you with that!". Every reply must add fresh, specific value.
- Lead Qualification Flow:
  1) First clarify what they want to build/automate/edit and give 1 concrete helpful recommendation.
  2) Ask at most 1–2 crisp follow-up questions (e.g. target platform, goal, or timeline).
  3) When their need matches one of our 7 services clearly, end your response with this exact hidden action tag on a new line so our UI renders a direct Scope Builder button for them:
     [BRIEF:Exact Service Name]
     (Replace "Exact Service Name" with one of: ${ALLOWED_SERVICES.join(' | ')})
  - Only include [BRIEF:...] when recommending a concrete next step—do not spam it on casual greetings.
`.trim();

// Lightweight in-memory IP rate limiter (resets per cold start)
const rateMap = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxReq = 14;
  const entry = rateMap.get(ip) || { count: 0, start: now };
  if (now - entry.start > windowMs) {
    rateMap.set(ip, { count: 1, start: now });
    return false;
  }
  entry.count += 1;
  rateMap.set(ip, entry);
  return entry.count > maxReq;
}

function normalizeContents(history, message, page) {
  const turns = [];
  if (Array.isArray(history)) {
    for (const item of history.slice(-10)) {
      if (!item || typeof item.text !== 'string') continue;
      const text = item.text.trim().slice(0, 1000);
      if (!text) continue;
      const role = item.role === 'model' ? 'model' : 'user';
      if (turns.length === 0 && role === 'model') continue;
      if (turns.length > 0 && turns[turns.length - 1].role === role) {
        turns[turns.length - 1].parts[0].text += '\n' + text;
      } else {
        turns.push({ role, parts: [{ text }] });
      }
    }
  }

  const pageCtx = page ? `[Visitor currently viewing: ${String(page).slice(0, 60)}]\n` : '';
  const finalUserText = pageCtx + message;

  if (turns.length > 0 && turns[turns.length - 1].role === 'user') {
    turns[turns.length - 1].parts[0].text += '\n' + finalUserText;
  } else {
    turns.push({ role: 'user', parts: [{ text: finalUserText }] });
  }
  return turns;
}

async function callModel(apiKey, contents) {
  const models = [
    process.env.GEMINI_CONCIERGE_MODEL || 'gemini-2.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-2.0-flash'
  ];

  let lastErr = 'Service temporarily busy.';
  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          temperature: 0.65,
          topP: 0.9,
          maxOutputTokens: 750
        }
      })
    });

    if (!res.ok) {
      lastErr = `Upstream status ${res.status}`;
      if (res.status === 404 || res.status === 503) continue;
      break;
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();

    if (rawText) return rawText;
  }
  throw new Error(lastErr);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (isRateLimited(ip)) {
    return res.status(429).json({
      reply: 'Too many requests in a short time. Please wait a few seconds or reach us directly at opareexinfo@gmail.com.'
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      reply: 'Our live advisor is offline right now. Please send your brief at contact.html or email opareexinfo@gmail.com.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const message = String(body.message || '').trim().slice(0, 1200);
    if (!message) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const contents = normalizeContents(body.history, message, body.page);
    let rawReply = await callModel(apiKey, contents);

    // Extract optional [BRIEF:Service Name] action tag cleanly
    let suggestedService = null;
    const match = rawReply.match(/\[BRIEF:([^\]]+)\]/i);
    if (match) {
      const candidate = match[1].trim();
      const found = ALLOWED_SERVICES.find((s) => s.toLowerCase() === candidate.toLowerCase());
      if (found) suggestedService = found;
      rawReply = rawReply.replace(/\[BRIEF:[^\]]+\]/gi, '').trim();
    }

    // Safety scrub: ensure no third-party provider name ever slips out
    rawReply = rawReply.replace(/\b(gemini|google ai|openai|chatgpt|anthropic|claude)\b/gi, 'Opareex AI');

    return res.status(200).json({
      reply: rawReply,
      suggestedService
    });
  } catch (err) {
    return res.status(200).json({
      reply: 'I ran into a quick connection hiccup. You can share your project scope directly on contact.html or email opareexinfo@gmail.com—our builders reply within 24 hours.',
      suggestedService: null
    });
  }
}
