const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookie = require('cookie');
const { createClient } = require('@supabase/supabase-js');

const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  SESSION_SECRET,
  RESEND_API_KEY,
  RESEND_FROM = 'Caja Rincon <onboarding@resend.dev>',
  PORT = 3000
} = process.env;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.');
}
if (!SESSION_SECRET) {
  console.error('Falta SESSION_SECRET en las variables de entorno.');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const COOKIE_NAME = 'caja_session';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signSession(email) {
  return jwt.sign({ email }, SESSION_SECRET, { expiresIn: '30d' });
}

function readSession(req) {
  const raw = req.headers.cookie ? cookie.parse(req.headers.cookie) : {};
  const token = raw[COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, SESSION_SECRET);
    return payload.email;
  } catch (e) {
    return null;
  }
}

function setSessionCookie(res, email) {
  const token = signSession(email);
  res.setHeader('Set-Cookie', cookie.serialize(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30
  }));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', cookie.serialize(COOKIE_NAME, '', {
    httpOnly: true, path: '/', maxAge: 0
  }));
}

function requireAuth(req, res, next) {
  const email = readSession(req);
  if (!email) return res.status(401).json({ error: 'No autenticado.' });
  req.email = email;
  next();
}

async function sendConfirmationEmail(toEmail) {
  if (!RESEND_API_KEY) return { sent: false, note: 'RESEND_API_KEY no configurada.' };
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: RESEND_FROM,
        to: [toEmail],
        subject: 'Bienvenido a Café Rincón — cuenta creada',
        html: `<p>Hola,</p><p>Tu cuenta de caja para <strong>Café Rincón</strong> se ha creado correctamente con este correo (<strong>${toEmail}</strong>).</p><p>Ya puedes iniciar sesión y empezar a cobrar. ☕</p>`
      })
    });
    const data = await resp.json();
    if (!resp.ok) return { sent: false, note: data && data.message ? data.message : `HTTP ${resp.status}` };
    return { sent: true, id: data.id };
  } catch (e) {
    return { sent: false, note: String(e) };
  }
}

/* ---------- Auth ---------- */

app.post('/api/register', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Correo no válido.' });
  if (password.length < 6) return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });

  const { data: existing } = await supabase.from('accounts').select('email').eq('email', email).maybeSingle();
  if (existing) return res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' });

  const password_hash = await bcrypt.hash(password, 10);
  const { error: insertError } = await supabase.from('accounts').insert({ email, password_hash });
  if (insertError) return res.status(500).json({ error: 'No se pudo crear la cuenta.' });

  const emailResult = await sendConfirmationEmail(email);

  setSessionCookie(res, email);
  res.json({ ok: true, email, emailSent: emailResult.sent, emailNote: emailResult.note || null });
});

app.post('/api/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const { data: account } = await supabase.from('accounts').select('email,password_hash').eq('email', email).maybeSingle();
  if (!account) return res.status(401).json({ error: 'No existe una cuenta con ese correo.' });

  const ok = await bcrypt.compare(password, account.password_hash);
  if (!ok) return res.status(401).json({ error: 'Contraseña incorrecta.' });

  setSessionCookie(res, email);
  res.json({ ok: true, email });
});

app.post('/api/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/session', (req, res) => {
  const email = readSession(req);
  res.json({ email });
});

/* ---------- Ventas ---------- */

app.post('/api/sales', requireAuth, async (req, res) => {
  const { items, subtotal, discount, tax, total, paymentMethod } = req.body;
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Ticket vacío.' });

  const { error } = await supabase.from('sales').insert({
    account_email: req.email,
    items,
    subtotal, discount, tax, total,
    payment_method: paymentMethod
  });
  if (error) return res.status(500).json({ error: 'No se pudo guardar la venta.' });
  res.json({ ok: true });
});

app.get('/api/sales/today', requireAuth, async (req, res) => {
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const { data, error } = await supabase
    .from('sales')
    .select('total, created_at')
    .eq('account_email', req.email)
    .gte('created_at', startOfDay.toISOString())
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'No se pudieron leer las ventas.' });
  const count = data.length;
  const revenue = data.reduce((s, r) => s + Number(r.total), 0);
  res.json({ count, revenue });
});

app.listen(PORT, () => console.log(`Caja Rincón escuchando en :${PORT}`));
