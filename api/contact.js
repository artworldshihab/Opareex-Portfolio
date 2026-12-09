// api/contact.js — Real-Time Lead Intake, Dispatch Alert & Telegram/Email Notifier

async function sendTelegramAlert(token, chatId, data) {
  if (!token || !chatId) return false;
  const message = `
🚀 <b>NEW OPAREEX PROJECT INTAKE</b>
━━━━━━━━━━━━━━━━━━━━
🆔 <b>Tracking ID:</b> <code>${data.id}</code>
👤 <b>Client:</b> ${data.name || 'Not provided'}
📧 <b>Email:</b> ${data.email || 'Not provided'}
🏢 <b>Handle / Brand:</b> ${data.org || 'Not provided'}
🌐 <b>Link:</b> ${data.link || 'None'}
━━━━━━━━━━━━━━━━━━━━
🛠 <b>Services:</b>\n• ${Array.isArray(data.services) && data.services.length ? data.services.join('\n• ') : 'None'}
🎯 <b>Platforms:</b> ${Array.isArray(data.platforms) && data.platforms.length ? data.platforms.join(', ') : 'Not specified'}
⏱ <b>Timeline:</b> ${data.timeline || 'Flexible'}
💰 <b>Budget:</b> ${data.budget || 'Flexible'}
━━━━━━━━━━━━━━━━━━━━
📝 <b>Project Description:</b>
<i>"${data.description || 'No description provided.'}"</i>
━━━━━━━━━━━━━━━━━━━━
🔗 <a href="https://opareex.vercel.app/track.html?id=${data.id}">View Live Tracker</a> | <a href="mailto:${data.email}">Reply via Email</a>
  `.trim();

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
        disable_web_page_preview: false
      })
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendEmailAlert(resendApiKey, notifyEmail, data) {
  if (!resendApiKey) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Opareex Studio <onboarding@resend.dev>',
        to: notifyEmail || 'opareexinfo@gmail.com',
        reply_to: data.email,
        subject: `[New Project Lead] ${data.id} — ${data.name}`,
        html: `
          <div style="font-family: monospace; background:#07080a; color:#f4f3ee; padding:24px; border-radius:12px; border:1px solid #c9f300;">
            <h2 style="color:#c9f300; margin:0 0 12px;">NEW OPAREEX PROJECT DISPATCH</h2>
            <p><strong>Tracking ID:</strong> ${data.id}</p>
            <p><strong>Client:</strong> ${data.name} (&lt;${data.email}&gt;)</p>
            <p><strong>Handle/Brand:</strong> ${data.org || '-'}</p>
            <p><strong>Timeline:</strong> ${data.timeline} | <strong>Budget:</strong> ${data.budget}</p>
            <hr style="border:0; border-top:1px dashed #444; margin:16px 0;" />
            <p><strong>Services:</strong></p>
            <ul>${(data.services || []).map(s => `<li>${s}</li>`).join('')}</ul>
            <p><strong>Platforms:</strong> ${(data.platforms || []).join(', ') || '-'}</p>
            <hr style="border:0; border-top:1px dashed #444; margin:16px 0;" />
            <p><strong>Description:</strong></p>
            <p style="background:#11141a; padding:12px; border-left:3px solid #c9f300;">${data.description}</p>
            <br />
            <a href="https://opareex.vercel.app/track.html?id=${data.id}" style="background:#c9f300; color:#101400; padding:10px 16px; font-weight:bold; text-decoration:none; border-radius:999px;">Open Live Tracker &rarr;</a>
          </div>
        `
      })
    });
    return res.ok;
  } catch {
    return false;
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
      id: id || 'OPX-2026-LEAD',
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

    // 1. Dispatch Telegram Alert (if configured)
    const tgToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID;
    const tgSent = await sendTelegramAlert(tgToken, tgChatId, leadData);

    // 2. Dispatch Email Alert (if Resend configured)
    const resendKey = process.env.RESEND_API_KEY;
    const notifyEmail = process.env.STUDIO_EMAIL || 'opareexinfo@gmail.com';
    const emailSent = await sendEmailAlert(resendKey, notifyEmail, leadData);

    // 3. Forward to internal tracking database
    try {
      const host = req.headers.host || 'opareex.vercel.app';
      const proto = req.headers['x-forwarded-proto'] || 'https';
      await fetch(`${proto}://${host}/api/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(leadData)
      });
    } catch {}

    return res.status(200).json({
      ok: true,
      message: 'Brief dispatched and studio alerted.',
      alerted: tgSent || emailSent,
      trackingId: leadData.id
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Failed to process lead intake.' });
  }
}
