// api/contact.js — Bulletproof Studio Lead Intake (Resend Email + Tracker Sync)

async function sendResendEmail(apiKey, data) {
  if (!apiKey) {
    console.warn('RESEND_API_KEY is not set in Vercel environment variables.');
    return { ok: false, reason: 'RESEND_API_KEY missing' };
  }

  const cleanKey = apiKey.trim();
  const targetEmail = (process.env.STUDIO_EMAIL || 'personalworkmake@gmail.com').trim();

  const html = `
    <div style="background:#07080a; color:#f4f3ee; padding:32px; border-radius:14px; font-family:monospace; border:1px solid #c9f300; max-width:600px; margin:0 auto;">
      <h2 style="color:#c9f300; margin:0 0 12px;">🚨 NEW OPAREEX INTAKE DISPATCH</h2>
      <p><strong>Tracking ID:</strong> <span style="color:#c9f300; font-size:16px;">${data.id}</span></p>
      <p><strong>Client Name:</strong> ${data.name}</p>
      <p><strong>Client Email:</strong> <a href="mailto:${data.email}" style="color:#c9f300;">${data.email}</a></p>
      <p><strong>Organization/Handle:</strong> ${data.org || 'None'}</p>
      <p><strong>Reference Link:</strong> ${data.link ? `<a href="${data.link}" style="color:#c9f300;">${data.link}</a>` : 'None'}</p>
      <p><strong>Timeline:</strong> ${data.timeline} | <strong>Budget:</strong> ${data.budget}</p>
      <hr style="border:0; border-top:1px dashed #333; margin:16px 0;" />
      <p><strong>Selected Services:</strong></p>
      <ul style="color:#c9f300;">${(data.services || []).map(s => `<li>${s}</li>`).join('')}</ul>
      <p><strong>Target Platforms:</strong> ${(data.platforms || []).join(', ') || 'Not specified'}</p>
      <hr style="border:0; border-top:1px dashed #333; margin:16px 0;" />
      <p><strong>Project Description:</strong></p>
      <p style="background:#11141b; padding:14px; border-left:3px solid #c9f300; white-space:pre-wrap; color:#e0e4ec;">${data.description}</p>
      <br/>
      <a href="https://opareex.vercel.app/track.html?id=${data.id}" style="display:inline-block; background:#c9f300; color:#101400; padding:12px 22px; text-decoration:none; font-weight:bold; border-radius:999px;">Open Live Tracker &rarr;</a>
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
      console.error('Resend API Error Response:', resJson);
      return { ok: false, reason: resJson.message || 'Resend error' };
    }
    return { ok: true, id: resJson.id };
  } catch (err) {
    console.error('Resend Fetch Exception:', err);
    return { ok: false, reason: err.message };
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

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

    // 1. Send Email via Resend
    const resendKey = process.env.RESEND_API_KEY;
    const emailResult = await resendEmailAlert ? await sendResendEmail(resendKey, leadData) : { ok: false };

    // 2. Register into live tracking orders database
    try {
      const host = req.headers.host || 'opareex.vercel.app';
      const proto = req.headers['x-forwarded-proto'] || 'https';
      await fetch(`${proto}://${host}/api/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(leadData)
      });
    } catch (dbErr) {
      console.error('Tracker DB sync error:', dbErr);
    }

    return res.status(200).json({
      ok: true,
      alerted: emailResult.ok,
      emailDebug: emailResult,
      trackingId: leadData.id
    });
  } catch (err) {
    console.error('Contact API unhandled exception:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}
