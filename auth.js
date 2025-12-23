const STORAGE_KEYS = {
  session: 'game_session',
  token: 'game_token',
};

const API_BASE = 'http://localhost:3001/api';

async function registerUser({ username, password }) {
  const res = await fetch(`${API_BASE}/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  if (!res.ok) {
    const data = await safeJson(res);
    throw new Error(data?.error || 'Register failed');
  }
  return true;
}

async function loginUser({ username, password }) {
  const res = await fetch(`${API_BASE}/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  if (!res.ok) return false;
  const data = await res.json();
  localStorage.setItem(STORAGE_KEYS.session, JSON.stringify({ username: data.username }));
  localStorage.setItem(STORAGE_KEYS.token, data.token);
  return true;
}

function getSession() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEYS.session));
    const token = localStorage.getItem(STORAGE_KEYS.token);
    if (!s || !token) return null;
    return { ...s, token };
  } catch { return null; }
}

function logout() {
  localStorage.removeItem(STORAGE_KEYS.session);
  localStorage.removeItem(STORAGE_KEYS.token);
  location.href = 'index.html';
}

function enforceAuth() {
  const session = getSession();
  if (!session) {
    location.href = 'index.html';
  }
  return session;
}

function navigate(to) { window.location.href = to; }

async function safeJson(res) {
  try { return await res.json(); } catch { return null; }
}

async function postScore(score, level) {
  const session = getSession();
  if (!session) return;
  try {
    await fetch(`${API_BASE}/score`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.token}`
      },
      body: JSON.stringify({ score, level })
    });
  } catch {}
}

async function fetchLeaderboard(limit = 10) {
  const res = await fetch(`${API_BASE}/leaderboard?limit=${limit}`);
  if (!res.ok) return [];
  return res.json();
}
