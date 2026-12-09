// api/contact.js — Ultra-Reliable Lead Alert (Telegram + Resend Email)

async function sendTelegramAlert(token, chatId, data) {
  if (!token || !chatId) {
    return { ok: false, reason: 'TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is missing in Vercel Env' };
  }

  // Clean strings
  const cleanToken = token.trim();
  const cleanChatId = chatId.trim();

  const text = `🚀 <b>NEW PROJECT BRIEF RECEIVED!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🆔 <b>Tracking ID:</b> <code>${data.id}</code>\n` +
    `👤 <b>Client:</b> ${data.name}\n` +
    `📧 <b>Email:</b> ${data.email}\n` +
    `🏢 <b>Handle/Org:</b> ${data.org || 'None'}\n` +
    `🌐 <b>Link:</b> ${data.link || 'None'}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🛠 <b>Services:</b> ${(data.services || []).join(', ') || 'None'}\n` +
    `🎯 <b>Platforms:</b> ${(data.platforms || []).join(', ') || 'Not specified'}\n` +
    `⏱ <b>Timeline:</b> ${data.timeline}\n` +
    `💰 <b>Budget:</b> ${data.budget}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `📝 <b>Description:</b>\n<i>${data.description}</i>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🔗 <a href="https://opareex.vercel.app/track.html?id=${data.id}">Open Live Tracker</a>`;

  try {
    const res = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cleanChatId,
        text: text,
        parse_mode: 'HTML',
        disable_web_page_preview: false
      })
    });
    const resJson = await res.json();
    if (!res.ok) {
      console.error('Telegram API Error:', resJson);
      return { ok: false, reason: resJson.description || 'Telegram rejected message' };
    }
    return { ok: true };
  } catch (err) {
    console.error('Telegram Fetch Exception:', err);
    return { ok: false, reason: err.message };
  }
}

async function sendResendEmail(apiKey, data) {
  if (!apiKey) {
    return { ok: false, reason: 'RESEND_API_KEY is missing in Vercel Env' };
  }

  const cleanKey = apiKey.trim();
  // Resend free tier sends strictly to the verified account owner email
  const targetEmail = (process.env.STUDIO_EMAIL || 'personalworkmake@gmail.com').trim();

  const html = `
    <div style="background:#07080a; color:#f4f3ee; padding:28px; border-radius:12px; font-family:monospace; border:1px solid #c9f300; max-width:600px; margin:0 auto;">
      <h2 style="color:#c9f300; margin:0 0 12px;">NEW OPAREEX INTAKE DISPATCH</h2>
      <p><strong>Tracking ID:</strong> <span style="color:#c9f300;">${data.id}</span></p>
      <p><strong>Client:</strong> ${data.name} (&lt;${data.email}&gt;)</p>
      <p><strong>Handle/Brand:</strong> ${data.org || 'None'}</p>
      <p><strong>Timeline:</strong> ${data.timeline} | <strong>Budget:</strong> ${data.budget}</p>
      <hr style="border:0; border-top:1px dashed #333; margin:16px 0;" />
      <p><strong>Services:</strong></p>
      <ul>${(data.services || []).map(s => `<li>${s}</li>`).join('')}</ul>
      <p><strong>Platforms:</strong> ${(data.platforms || []).join(', ') || 'Not specified'}</p>
      <hr style="border:0; border-top:1px dashed #333; margin:16px 0;" />
      <p><strong>Description:</strong></p>
      <p style="background:#11141b; padding:12px; border-left:3px solid #c9f300; white-space:pre-wrap;">${data.description}</p>
      <br/>
      <a href="https://opareex.vercel.app/track.html?id=${data.id}" style="background:#c9f300; color:#101400; padding:10px 18px; text-decoration:none; font-weight:bold; border-radius:999px;">Open Live Tracker &rarr;</a>
    </div>
  `;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cleanKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Opareex Intake <onboarding@resend.dev>',
        to: [targetEmail],
        reply_to: data.email,
        subject: `[New Lead ${data.id}] ${data.name}`,
        html: html
      })
    });
    const resJson = await res.json();
    if (!res.ok) {
      console.error('Resend API Error:', resJson);
      return { ok: false, reason: resJson.message || 'Resend error' };
    }
    return { ok: true };
  } catch (err) {
    console.error('Resend Fetch Exception:', err);
    return { ok: false, reason: err.message };
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { id, name, email, org, link, services, platforms, timeline, budget, description } = body;

    if (!name || !email || !description) {
      return res.status(400).json({ ok: false, error: 'Name, email, and description are required.' });
    }

    const leadData = {
      id: id || ('OPX-2026-' + Math.floor(1000 + Math.random() * 9000)),
      name: String(name).slice(0, 80),
      email: String(email).slice(0, 100),
      org: String(org || '').slice(0, 80),
      link: String(link || '').slice(0, 200),
      services: Array.isArray(services) ? services : [],
      platforms: Array.isArray(platforms) ? platforms : [],
      timeline: String(timeline || 'Not specified'),
      budget: String(budget || 'Flexible'),
      description: String(description).slice(0, 2000),
      timestamp: new Date().toISOString()
    };

    // Trigger Telegram
    const tgResult = await sendTelegramAlert(process.env.TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_CHAT_ID, leadData);

    // Trigger Resend
    const resendResult = await sendResendEmail(process.env.RESEND_API_KEY, leadData);

    // Also register in orders database (non-blocking)
    try {
      const host = req.headers.host || 'opareex.vercel.app';
      const proto = req.headers['x-forwarded-proto'] || 'https';
      fetch(`${proto}://${host}/api/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(leadData)
      }).catch(() => {});
    } catch {}

    const anySuccess = tgResult.ok || resendResult.ok;

    return res.status(200).json({
      ok: true,
      alerted: anySuccess,
      telegram: tgResult,
      email: resendResult,
      trackingId: leadData.id
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
