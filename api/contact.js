javascript
// api/contact.js — Real-Time Lead Intake & Resend Email Notifier

async function sendEmailAlert(resendApiKey, data) {
  if (!resendApiKey) {
    console.error('RESEND_API_KEY is missing.');
    return { ok: false, error: 'API key missing' };
  }

  // Resend free tier sends strictly to the account owner's email
  const targetEmail = process.env.STUDIO_EMAIL || 'personalworkmake@gmail.com';

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background:#07080a; color:#f4f3ee; padding:32px 24px; border-radius:14px; max-width:600px; margin:0 auto; border:1px solid #c9f300;">
      <div style="border-bottom:1px solid rgba(244,243,238,0.15); padding-bottom:16px; margin-bottom:20px;">
        <span style="background:rgba(201,243,0,0.15); color:#c9f300; font-size:11px; font-weight:bold; padding:4px 10px; border-radius:999px; text-transform:uppercase; letter-spacing:0.1em; border:1px solid rgba(201,243,0,0.4);">New Project Lead</span>
        <h2 style="color:#ffffff; margin:14px 0 4px; font-size:24px;">NEW CLIENT BRIEF RECEIVED</h2>
        <p style="color:#a0a5b0; margin:0; font-size:13px;">Opareex Studio Dispatch Manifest</p>
      </div>

      <div style="margin-bottom:20px;">
        <table style="width:100%; border-collapse:collapse; font-size:14px;">
          <tr>
            <td style="padding:6px 0; color:#888;">Tracking ID:</td>
            <td style="padding:6px 0; color:#c9f300; font-weight:bold; font-family:monospace;">${data.id}</td>
          </tr>
          <tr>
            <td style="padding:6px 0; color:#888;">Client Name:</td>
            <td style="padding:6px 0; color:#fff; font-weight:bold;">${data.name}</td>
          </tr>
          <tr>
            <td style="padding:6px 0; color:#888;">Email:</td>
            <td style="padding:6px 0; color:#fff;"><a href="mailto:${data.email}" style="color:#c9f300; text-decoration:none;">${data.email}</a></td>
          </tr>
          <tr>
            <td style="padding:6px 0; color:#888;">Organization/Handle:</td>
            <td style="padding:6px 0; color:#fff;">${data.org || 'None'}</td>
          </tr>
          <tr>
            <td style="padding:6px 0; color:#888;">Reference Link:</td>
            <td style="padding:6px 0; color:#fff;">${data.link ? `<a href="${data.link}" style="color:#c9f300;">${data.link}</a>` : 'None'}</td>
          </tr>
          <tr>
            <td style="padding:6px 0; color:#888;">Timeline:</td>
            <td style="padding:6px 0; color:#fff;">${data.timeline}</td>
          </tr>
          <tr>
            <td style="padding:6px 0; color:#888;">Budget:</td>
            <td style="padding:6px 0; color:#fff;">${data.budget}</td>
          </tr>
        </table>
      </div>

      <div style="background:#11141c; border-left:3px solid #c9f300; padding:14px 16px; border-radius:6px; margin-bottom:24px;">
        <div style="color:#c9f300; font-size:11px; text-transform:uppercase; letter-spacing:0.1em; margin-bottom:6px; font-weight:bold;">Project Description:</div>
        <div style="color:#e0e4ec; font-size:14px; line-height:1.6; white-space:pre-wrap;">${data.description}</div>
      </div>

      <div style="background:#0e1118; padding:14px 16px; border-radius:8px; margin-bottom:24px; border:1px solid rgba(255,255,255,0.06);">
        <div style="color:#a0a5b0; font-size:11px; text-transform:uppercase; letter-spacing:0.1em; margin-bottom:8px; font-weight:bold;">Selected Services:</div>
        <ul style="margin:0; padding-left:18px; color:#fff; font-size:13px; line-height:1.7;">
          ${(data.services || []).map(s => `<li>${s}</li>`).join('')}
        </ul>
      </div>

      <div style="text-align:center; padding-top:10px;">
        <a href="https://opareex.vercel.app/track.html?id=${data.id}" style="display:inline-block; background:#c9f300; color:#101400; padding:12px 24px; border-radius:999px; font-weight:bold; font-size:13px; text-decoration:none; margin-right:8px;">Open Live Tracker &rarr;</a>
        <a href="mailto:${data.email}" style="display:inline-block; background:rgba(255,255,255,0.08); color:#fff; padding:12px 20px; border-radius:999px; font-size:13px; text-decoration:none; border:1px solid rgba(255,255,255,0.15);">Reply to Client</a>
      </div>
    </div>
  `;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey.trim()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Opareex Intake <onboarding@resend.dev>',
        to: [targetEmail],
        reply_to: data.email,
        subject: `[New Project Intake] ${data.id} - ${data.name}`,
        html: htmlContent
      })
    });

    const resJson = await res.json();
    if (!res.ok) {
      console.error('Resend Error:', resJson);
      return { ok: false, error: resJson };
    }
    return { ok: true, id: resJson.id };
  } catch (err) {
    console.error('Fetch exception on Resend:', err);
    return { ok: false, error: err.message };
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
      id: id || 'OPX-2026-' + Math.floor(1000 + Math.random() * 9000),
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

    // 1. Send Resend Email Alert
    const resendKey = process.env.RESEND_API_KEY;
    const emailResult = await sendEmailAlert(resendKey, leadData);

    // 2. Also forward to internal tracking database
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
      alerted: emailResult.ok,
      trackingId: leadData.id
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Failed to process lead intake.' });
  }
}
