// Leads da Beninha — disparo de Web Push quando um lead novo cai na captação.
// Chamado pelo trigger do banco (pg_net) com o cabeçalho x-push-secret.
// A notificação NUNCA leva nome/telefone: só o benefício.
// Chaves VAPID e segredo vivem em variáveis de ambiente da Vercel.
const crypto = require('crypto');

const SUPABASE_URL = 'CONFIGURE_AQUI';
const SUPABASE_KEY = 'CONFIGURE_AQUI'; // chave publicável
const BENEFITS = {
  salario_maternidade: 'Salário-maternidade',
  bpc_loas: 'BPC/LOAS',
  aposentadoria: 'Aposentadoria',
  restituicao_inss: 'Restituição INSS acima do teto',
  outro: 'Outro benefício',
};

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const fromB64u = (s) => Buffer.from(s, 'base64url');

function hkdfExpand(prk, info, length) {
  const out = [];
  let t = Buffer.alloc(0);
  for (let i = 1; Buffer.concat(out).length < length; i++) {
    t = crypto.createHmac('sha256', prk).update(Buffer.concat([t, info, Buffer.from([i])])).digest();
    out.push(t);
  }
  return Buffer.concat(out).subarray(0, length);
}
const hkdfExtract = (salt, ikm) => crypto.createHmac('sha256', salt).update(ikm).digest();

// Criptografia da mensagem conforme RFC 8291 (aes128gcm).
function encryptPayload(subscription, payload) {
  const uaPublic = fromB64u(subscription.keys.p256dh);
  const authSecret = fromB64u(subscription.keys.auth);
  const ecdh = crypto.createECDH('prime256v1');
  const asPublic = ecdh.generateKeys();
  const shared = ecdh.computeSecret(uaPublic);

  const prkKey = hkdfExtract(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);

  const salt = crypto.randomBytes(16);
  const prk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0'), 12);

  const plaintext = Buffer.concat([Buffer.from(payload), Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, ciphertext]);
}

function vapidJwt(endpoint) {
  const aud = new URL(endpoint).origin;
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64u(JSON.stringify({
    aud,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: 'mailto:vanessa.vavane@gmail.com',
  }));
  const pub = fromB64u(process.env.VAPID_PUBLIC_KEY);
  const key = crypto.createPrivateKey({
    key: {
      kty: 'EC', crv: 'P-256',
      x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)),
      d: process.env.VAPID_PRIVATE_KEY,
    },
    format: 'jwk',
  });
  const sig = crypto.sign('sha256', Buffer.from(`${header}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${header}.${claims}.${b64u(sig)}`;
}

async function sendPush(subscription, payload) {
  const body = encryptPayload(subscription, payload);
  const r = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: '86400',
      Urgency: 'high',
      Authorization: `vapid t=${vapidJwt(subscription.endpoint)}, k=${process.env.VAPID_PUBLIC_KEY}`,
    },
    body,
  });
  return r.status;
}

async function rpc(name, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`rpc ${name} ${r.status}`);
  return r.json().catch(() => null);
}

module.exports = async (req, res) => {
  if (req.method === 'GET') return res.status(200).json({ ok: true });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  const given = Buffer.from(String(req.headers['x-push-secret'] || ''));
  const expected = Buffer.from(String(process.env.PUSH_NOTIFY_SECRET || ''));
  if (!expected.length || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const benefit = (req.body && req.body.benefit) || 'outro';
  const payload = JSON.stringify({
    title: 'Novo lead chegou 🐱🎀',
    body: `${BENEFITS[benefit] || 'Novo cadastro'} — abra o Leads da Beninha para ver e chamar.`,
    url: '/',
  });

  let subs = [];
  try {
    subs = (await rpc('list_push_subscriptions', { p_secret: process.env.PUSH_NOTIFY_SECRET })) || [];
  } catch (e) {
    return res.status(502).json({ error: 'subscriptions unavailable' });
  }

  let sent = 0;
  const dead = [];
  for (const row of subs) {
    const sub = row.subscription || row;
    try {
      const status = await sendPush(sub, payload);
      if (status >= 200 && status < 300) sent++;
      else if (status === 404 || status === 410) dead.push(sub.endpoint);
    } catch (_) { /* tenta o próximo aparelho */ }
  }
  for (const endpoint of dead) {
    try { await rpc('delete_push_subscription', { p_secret: process.env.PUSH_NOTIFY_SECRET, p_endpoint: endpoint }); } catch (_) {}
  }
  return res.status(200).json({ sent, removed: dead.length, total: subs.length });
};
