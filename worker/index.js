/**
 * Relais Cloudflare Worker : formulaire de marocpatrimoine.com -> Resend -> boîte mail.
 *
 * À définir dans Cloudflare (Settings > Variables and Secrets), JAMAIS dans ce fichier :
 *   RESEND_API_KEY    clé API Resend (permission "Sending access")
 *   TURNSTILE_SECRET  clé secrète Turnstile
 *   LEAD_TO           adresse qui reçoit les demandes
 */
const FROM = 'Maroc Patrimoine <leads@send.marocpatrimoine.com>';
const ORIGINS = ['https://marocpatrimoine.com', 'https://www.marocpatrimoine.com'];
const MAX_BYTES = 50000;
const FIELDS = {
  nom: { label: 'Nom complet', max: 150, required: true },
  pays: { label: 'Pays de résidence', max: 100, required: false },
  email: { label: 'Email', max: 254, required: true },
  situation: { label: 'Situation', max: 5000, required: true },
};

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function reply(status, body, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(body), { status, headers });
}

async function isHuman(token, ip, secret) {
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(8000),
  });
  return (await res.json()).success === true;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!ORIGINS.includes(origin)) return reply(403, { ok: false, error: 'origin' });
    if (request.method !== 'POST') return reply(405, { ok: false, error: 'method' }, origin);
    if (Number(request.headers.get('Content-Length')) > MAX_BYTES) return reply(413, { ok: false, error: 'size' }, origin);

    if (!env.RESEND_API_KEY || !env.TURNSTILE_SECRET || !env.LEAD_TO) {
      console.error('Configuration incomplète : RESEND_API_KEY, TURNSTILE_SECRET ou LEAD_TO manquant');
      return reply(500, { ok: false, error: 'config' }, origin);
    }

    let form;
    try {
      form = await request.formData();
    } catch {
      return reply(400, { ok: false, error: 'format' }, origin);
    }
    const get = (name) => {
      const value = form.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };

    // Champ piège rempli : c'est un robot. On répond "ok" sans rien envoyer.
    if (get('_honey')) return reply(200, { ok: true }, origin);

    const lead = {};
    for (const [name, rule] of Object.entries(FIELDS)) {
      lead[name] = get(name);
      if ((rule.required && !lead[name]) || lead[name].length > rule.max) {
        return reply(400, { ok: false, error: name }, origin);
      }
    }
    if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(lead.email)) return reply(400, { ok: false, error: 'email' }, origin);
    if (!get('consent')) return reply(400, { ok: false, error: 'consent' }, origin);

    try {
      const token = get('cf-turnstile-response');
      if (!token || !(await isHuman(token, request.headers.get('CF-Connecting-IP'), env.TURNSTILE_SECRET))) {
        return reply(403, { ok: false, error: 'captcha' }, origin);
      }

      const rows = Object.entries(FIELDS).map(([name, rule]) => [rule.label, lead[name] || '-']);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: FROM,
          to: [env.LEAD_TO],
          reply_to: lead.email,
          subject: 'Nouvelle demande - ' + lead.nom.replace(/\s+/g, ' '),
          text: rows.map(([label, value]) => label + ' : ' + value).join('\n\n'),
          html:
            '<table cellpadding="10" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">' +
            rows
              .map(
                ([label, value]) =>
                  '<tr><th align="left" valign="top" style="border:1px solid #ddd">' + label +
                  '</th><td style="border:1px solid #ddd;white-space:pre-wrap">' + escapeHtml(value) + '</td></tr>'
              )
              .join('') +
            '</table>',
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        // Pas de données personnelles dans les journaux.
        console.error('Resend a refusé l\'envoi, statut ' + res.status);
        return reply(502, { ok: false, error: 'send' }, origin);
      }
      return reply(200, { ok: true }, origin);
    } catch (err) {
      console.error('Erreur réseau : ' + err.name);
      return reply(502, { ok: false, error: 'network' }, origin);
    }
  },
};
