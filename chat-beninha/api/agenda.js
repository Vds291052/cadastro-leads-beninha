// Agendamento de videochamada da Beninha — rota de servidor (Vercel).
// Credenciais do Google vivem SOMENTE em variáveis de ambiente da Vercel:
// GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN.
// Sem essas variáveis a rota responde 503 e o chat volta para registrar preferência.
const TZ = 'America/Sao_Paulo';
const OWNER = 'vanessa.vavane@gmail.com';
const VACATION_START = '2026-12-22';
const VACATION_END = '2027-01-10'; // inclusive; retorno 11/01/2027
const SLOT_MIN = 30, LEAD_MIN = 120, DAY_START = 8, DAY_END = 20;
const hits = new Map();
function rateLimit(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (arr.length >= 12) return false;
  arr.push(now); hits.set(ip, arr); return true;
}
async function accessToken() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN) return null;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, refresh_token: GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token' })
  });
  if (!r.ok) return null;
  return (await r.json()).access_token;
}
// Data/hora de parede em America/Sao_Paulo -> instante UTC (offset fixo -03:00 desde 2019, sem horário de verão)
function spToUtc(y, m, d, hh, mm) { return new Date(Date.UTC(y, m - 1, d, hh + 3, mm)); }
function spParts(date) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(date);
  const o = {}; p.forEach(x => o[x.type] = x.value); return o;
}
function candidateSlots(now) {
  const slots = [];
  for (let add = 0; add < 35 && slots.length < 60; add++) {
    const base = new Date(now.getTime() + add * 86400e3);
    const p = spParts(base);
    const y = +p.year, m = +p.month, d = +p.day;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 dom, 6 sáb
    if (dow === 0 || dow === 6) continue; // nunca sábado nem domingo
    const iso = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    if (iso >= VACATION_START && iso <= VACATION_END) continue; // férias
    for (let hh = DAY_START; hh < DAY_END; hh++) for (const mm of [0, 30]) {
      const start = spToUtc(y, m, d, hh, mm);
      if (start.getTime() < now.getTime() + LEAD_MIN * 60e3) continue;
      slots.push(start);
    }
  }
  return slots;
}
async function busyPeriods(token, timeMin, timeMax) {
  const r = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ timeMin: timeMin.toISOString(), timeMax: timeMax.toISOString(), timeZone: TZ, items: [{ id: 'primary' }] })
  });
  if (!r.ok) throw new Error('freebusy');
  const j = await r.json();
  return (j.calendars && j.calendars.primary && j.calendars.primary.busy) || [];
}
function isFree(start, busy) {
  const end = start.getTime() + SLOT_MIN * 60e3;
  return !busy.some(b => start.getTime() < Date.parse(b.end) && end > Date.parse(b.start));
}
function label(start) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(start);
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ip = (req.headers['x-forwarded-for'] || 'local').split(',')[0].trim();
  if (!rateLimit(ip)) return res.status(429).json({ error: 'muitas_tentativas' });
  const token = await accessToken();
  if (!token) return res.status(503).json({ error: 'agenda_nao_conectada' });
  try {
    if (req.method === 'GET') {
      const now = new Date();
      const cands = candidateSlots(now);
      if (!cands.length) return res.json({ slots: [] });
      const busy = await busyPeriods(token, cands[0], new Date(cands[cands.length - 1].getTime() + SLOT_MIN * 60e3));
      const free = cands.filter(s => isFree(s, busy)).slice(0, 3);
      return res.json({ slots: free.map(s => ({ start: s.toISOString(), label: label(s) })) });
    }
    if (req.method === 'POST') {
      const { start, nome, email } = req.body || {};
      if (!start || !nome || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email || '')) return res.status(400).json({ error: 'dados_invalidos' });
      const startDate = new Date(start);
      const p = spParts(startDate);
      const dow = new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).getUTCDay();
      const iso = `${p.year}-${p.month}-${p.day}`;
      const hour = +p.hour;
      if (isNaN(startDate) || dow === 0 || dow === 6 || (iso >= VACATION_START && iso <= VACATION_END) ||
          hour < DAY_START || hour >= DAY_END || startDate.getTime() < Date.now() + LEAD_MIN * 60e3)
        return res.status(400).json({ error: 'horario_invalido' });
      // Reconferir disponibilidade e duplicidade antes de criar
      const endDate = new Date(startDate.getTime() + SLOT_MIN * 60e3);
      const busy = await busyPeriods(token, startDate, endDate);
      if (!isFree(startDate, busy)) return res.status(409).json({ error: 'horario_ocupado' });
      const evRes = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: 'Consulta previdenciária Doutora Vanessa',
          description: 'Videochamada agendada pelo chat da Beninha. A Doutora Vanessa entra pelo link do Meet neste horário. A Beninha confirma antes: agendamento da tarde é confirmado pela manhã do mesmo dia; agendamento da manhã é confirmado na véspera à tarde. Se precisar cancelar ou reagendar, responda ao convite.',
          start: { dateTime: startDate.toISOString(), timeZone: TZ },
          end: { dateTime: endDate.toISOString(), timeZone: TZ },
          attendees: [{ email: OWNER }, { email }],
          conferenceData: { createRequest: { requestId: 'beninha-' + startDate.getTime() + '-' + Buffer.from(email).toString('hex').slice(0, 12), conferenceSolutionKey: { type: 'hangoutsMeet' } } },
          reminders: { useDefault: false, overrides: [{ method: 'email', minutes: 720 }, { method: 'email', minutes: 60 }, { method: 'popup', minutes: 15 }] }
        })
      });
      if (!evRes.ok) return res.status(502).json({ error: 'falha_ao_agendar' });
      const ev = await evRes.json();
      return res.json({ ok: true, label: label(startDate), meet: ev.hangoutLink || null });
    }
    return res.status(405).json({ error: 'metodo' });
  } catch (e) { return res.status(502).json({ error: 'falha_agenda' }); }
};
