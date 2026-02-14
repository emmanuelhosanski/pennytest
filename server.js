require('dotenv').config();
const express = require('express');
const session = require('express-session');
const axios = require('axios');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 }
}));

const PENNYLANE_AUTH_URL = 'https://app.pennylane.com/oauth/authorize';
const PENNYLANE_TOKEN_URL = 'https://app.pennylane.com/oauth/token';
const PENNYLANE_API_BASE = 'https://app.pennylane.com/api/external/firm/v1';
const REDIRECT_URI = process.env.REDIRECT_URI || `http://localhost:${process.env.PORT || 3000}/auth/callback`;

// ── Auth: start OAuth flow ──────────────────────────────────────────────────
app.get('/auth/login', (req, res) => {
  const state = crypto.randomBytes(16).toString('hex');
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: process.env.PENNYLANE_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'firms',
    state,
  });

  res.redirect(`${PENNYLANE_AUTH_URL}?${params}`);
});

// ── Auth: OAuth callback ────────────────────────────────────────────────────
app.get('/auth/callback', async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.redirect(`/?error=${encodeURIComponent(error)}`);
  }

  if (state !== req.session.oauthState) {
    return res.redirect('/?error=invalid_state');
  }

  try {
    const response = await axios.post(PENNYLANE_TOKEN_URL, new URLSearchParams({
      client_id: process.env.PENNYLANE_CLIENT_ID,
      client_secret: process.env.PENNYLANE_CLIENT_SECRET,
      code,
      redirect_uri: REDIRECT_URI,
      grant_type: 'authorization_code',
    }), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    req.session.accessToken = response.data.access_token;
    req.session.refreshToken = response.data.refresh_token;
    req.session.tokenExpiresAt = Date.now() + (response.data.expires_in || 86400) * 1000;
    delete req.session.oauthState;

    res.redirect('/dashboard.html');
  } catch (err) {
    console.error('Token exchange error:', err.response?.data || err.message);
    res.redirect('/?error=token_exchange_failed');
  }
});

// ── Auth: logout ────────────────────────────────────────────────────────────
app.post('/auth/logout', (req, res) => {
  req.session.destroy();
  res.json({ ok: true });
});

// ── Auth: check session ─────────────────────────────────────────────────────
app.get('/auth/me', (req, res) => {
  if (!req.session.accessToken) return res.status(401).json({ authenticated: false });
  res.json({ authenticated: true });
});

// ── Middleware: require auth ────────────────────────────────────────────────
async function requireAuth(req, res, next) {
  if (!req.session.accessToken) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  // Refresh token if close to expiry (< 5 min remaining)
  if (req.session.tokenExpiresAt && Date.now() > req.session.tokenExpiresAt - 5 * 60 * 1000) {
    if (!req.session.refreshToken) {
      return res.status(401).json({ error: 'Session expired' });
    }
    try {
      const response = await axios.post(PENNYLANE_TOKEN_URL, new URLSearchParams({
        client_id: process.env.PENNYLANE_CLIENT_ID,
        client_secret: process.env.PENNYLANE_CLIENT_SECRET,
        refresh_token: req.session.refreshToken,
        grant_type: 'refresh_token',
      }), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      req.session.accessToken = response.data.access_token;
      req.session.refreshToken = response.data.refresh_token;
      req.session.tokenExpiresAt = Date.now() + (response.data.expires_in || 86400) * 1000;
    } catch (err) {
      console.error('Token refresh failed:', err.response?.data || err.message);
      return res.status(401).json({ error: 'Session expired' });
    }
  }

  next();
}

function pennylaneHeaders(req) {
  return { Authorization: `Bearer ${req.session.accessToken}` };
}

// ── API: list companies ─────────────────────────────────────────────────────
app.get('/api/companies', requireAuth, async (req, res) => {
  try {
    const allCompanies = [];
    let page = 1;
    let totalPages = 1;

    do {
      const response = await axios.get(`${PENNYLANE_API_BASE}/companies`, {
        headers: pennylaneHeaders(req),
        params: { page, per_page: 100 },
      });

      const data = response.data;
      const companies = data.companies || data.data || data || [];
      allCompanies.push(...(Array.isArray(companies) ? companies : []));

      // Handle pagination
      const meta = data.meta || data.pagination || {};
      totalPages = meta.total_pages || meta.last_page || 1;
      page++;
    } while (page <= totalPages);

    res.json({ companies: allCompanies });
  } catch (err) {
    console.error('Companies error:', err.response?.data || err.message);
    res.status(err.response?.status || 500).json({ error: err.response?.data || err.message });
  }
});

// ── API: create FEC export ──────────────────────────────────────────────────
app.post('/api/companies/:company_id/exports/fecs', requireAuth, async (req, res) => {
  const { company_id } = req.params;
  const { start_date, end_date } = req.body;

  try {
    const response = await axios.post(
      `${PENNYLANE_API_BASE}/companies/${company_id}/exports/fecs`,
      { start_date, end_date },
      { headers: { ...pennylaneHeaders(req), 'Content-Type': 'application/json' } }
    );
    res.json(response.data);
  } catch (err) {
    console.error(`FEC create error (${company_id}):`, err.response?.data || err.message);
    res.status(err.response?.status || 500).json({ error: err.response?.data || err.message });
  }
});

// ── API: get FEC export status ──────────────────────────────────────────────
app.get('/api/companies/:company_id/exports/fecs/:id', requireAuth, async (req, res) => {
  const { company_id, id } = req.params;

  try {
    const response = await axios.get(
      `${PENNYLANE_API_BASE}/companies/${company_id}/exports/fecs/${id}`,
      { headers: pennylaneHeaders(req) }
    );
    res.json(response.data);
  } catch (err) {
    console.error(`FEC status error (${company_id}/${id}):`, err.response?.data || err.message);
    res.status(err.response?.status || 500).json({ error: err.response?.data || err.message });
  }
});

// ── Start server ────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n✓ Server running at http://localhost:${PORT}`);
  console.log(`✓ Redirect URI to register: ${REDIRECT_URI}\n`);
});
