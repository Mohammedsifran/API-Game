const API_URL = 'https://marcconrad.com/uob/heart/api.php';
const G1_STATE_KEY = 'g1_state';
const G2_RESULT_KEY = 'g2_result';

const LEVELS = {
  normal: 30,
  medium: 20,
  hard: 10,
};

let state = {
  username: null,
  level: 'normal',
  timeLeft: LEVELS.normal,
  totalTime: LEVELS.normal,
  score: 0,
  timerId: null,
  running: false,
  current: null, // {question, solution}
};

function updateSegmentBar() {
  const wrap = document.getElementById('segTime');
  if (!wrap) return;
  const segs = Array.from(wrap.querySelectorAll('span'));
  const totalSegs = segs.length || 12;
  let active = 0;
  if (state.totalTime > 0) {
    const ratio = Math.max(0, Math.min(1, state.timeLeft / state.totalTime));
    active = Math.ceil(ratio * totalSegs);
  }
  segs.forEach((el, idx) => {
    if (idx < active) el.classList.add('on'); else el.classList.remove('on');
  });
}

function $(id) { return document.getElementById(id); }

function initGame() {
  const session = enforceAuth();
  if (!session) return;
  state.username = session.username;

  // Read and validate level from query parameter
  const params = new URLSearchParams(window.location.search);
  const lvl = (params.get('level') || '').toLowerCase();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(G1_STATE_KEY)); } catch {}
  let chosen = LEVELS[lvl] ? lvl : (saved && LEVELS[saved.level] ? saved.level : null);
  if (!chosen) { window.location.replace('home.html'); return; }
  state.level = chosen;
  state.timeLeft = LEVELS[state.level];
  state.totalTime = LEVELS[state.level];

  const displayName = (u) => (typeof u === 'string' && u.includes('@')) ? u.split('@')[0] : u;
  $('playerName').textContent = displayName(state.username);
  $('levelName').textContent = capitalize(state.level);
  $('score').textContent = state.score;
  { const t = $('time'); if (t) t.textContent = formatTime(state.timeLeft); }
  { const tt = $('timeText'); if (tt) tt.textContent = formatTime(state.timeLeft); }
  const segInit = document.getElementById('segTime');
  if (segInit) updateSegmentBar();

  // Submit via Enter key
  $('answer').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { submitAnswer(); }
  });
  // Submit via button
  const btn = document.getElementById('submitBtn');
  if (btn) btn.addEventListener('click', submitAnswer);
  // Prevent scroll from changing the value
  $('answer').addEventListener('wheel', (e) => e.preventDefault(), { passive: false });

  let g2res = null;
  try { g2res = JSON.parse(localStorage.getItem(G2_RESULT_KEY)); } catch {}
  if (g2res && saved) {
    localStorage.removeItem(G2_RESULT_KEY);
    if (g2res.passed) {
      state.score = Number(saved.score) || 0;
      try { localStorage.removeItem(G1_STATE_KEY); } catch {}
      resumeAfterChallenge();
      return;
    } else {
      try { localStorage.removeItem(G1_STATE_KEY); } catch {}
      const finalScore = Number(saved.score) || 0;
      try { postScore(finalScore, state.level); } catch {}
      window.location.href = `result.html?score=${encodeURIComponent(finalScore)}`;
      return;
    }
  }

  {
    const bgm = document.getElementById('bgm');
    if (bgm) {
      const tryPlay = () => { try { bgm.play().catch(() => {}); } catch {} };
      tryPlay();
      const unlock = () => { tryPlay(); };
      window.addEventListener('click', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
    }
  }

  startGame();
}

function startGame() {
  if (state.running) return;
  state.running = true;
  state.score = 0;
  $('score').textContent = state.score;
  state.timeLeft = LEVELS[state.level];
  state.totalTime = LEVELS[state.level];
  { const t = $('time'); if (t) t.textContent = formatTime(state.timeLeft); }
  { const tt = $('timeText'); if (tt) tt.textContent = formatTime(state.timeLeft); }
  updateSegmentBar();
  tick();
  state.timerId = setInterval(tick, 1000);
  loadPuzzle();
}

function resumeAfterChallenge() {
  if (state.running) return;
  state.running = true;
  $('score').textContent = state.score;
  state.timeLeft = LEVELS[state.level];
  state.totalTime = LEVELS[state.level];
  { const t = $('time'); if (t) t.textContent = formatTime(state.timeLeft); }
  { const tt = $('timeText'); if (tt) tt.textContent = formatTime(state.timeLeft); }
  updateSegmentBar();
  tick();
  state.timerId = setInterval(tick, 1000);
  loadPuzzle();
}

function endGame(reason = 'time') {
  state.running = false;
  clearInterval(state.timerId);
  if (reason === 'time') {
    try { localStorage.setItem(G1_STATE_KEY, JSON.stringify({ score: state.score, level: state.level })); } catch {}
    window.location.href = 'transition.html';
    return;
  }
  try { postScore(state.score, state.level); } catch {}
  window.location.href = `result.html?score=${encodeURIComponent(state.score)}`;
  // Reflect time bar at end
  const bar = document.getElementById('timeFill');
  if (bar && state.totalTime > 0) {
    const pct = Math.max(0, Math.min(100, (state.timeLeft / state.totalTime) * 100));
    bar.style.width = pct + '%';
  }
}


function tick() {
  if (state.timeLeft <= 0) {
    endGame('time');
    return;
  }
  state.timeLeft -= 1;
  { const t = $('time'); if (t) t.textContent = formatTime(state.timeLeft); }
  { const tt = $('timeText'); if (tt) tt.textContent = formatTime(state.timeLeft); }
  const bar = document.getElementById('timeFill');
  if (bar && state.totalTime > 0) {
    const pct = Math.max(0, Math.min(100, (state.timeLeft / state.totalTime) * 100));
    bar.style.width = pct + '%';
  }
  updateSegmentBar();
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

async function loadPuzzle() {
  $('status').textContent = '';
  $('answer').value = '';
  $('answer').focus();
  $('puzzle').src = '';
  $('puzzle').alt = 'Loading...';
  try {
    const res = await fetch(API_URL, { cache: 'no-store' });
    const data = await res.json();
    state.current = { question: data.question, solution: data.solution };
    $('puzzle').src = state.current.question;
    $('puzzle').alt = 'Heart puzzle';
  } catch (e) {
    $('status').textContent = 'Failed to load puzzle. Check your connection.';
    $('status').className = 'message error';
  }
}



function submitAnswer() {
  if (!state.running || !state.current) return;
  const val = $('answer').value.trim();
  if (val === '') {
    $('status').textContent = 'Enter your answer.';
    $('status').className = 'message error';
    return;
  }
  const correct = Number(val) === Number(state.current.solution);
  if (correct) {
    state.score += 1;
    $('score').textContent = state.score;
    $('status').textContent = 'Correct!';
    $('status').className = 'message success';
    // +1 second bonus, capped at level duration
    state.timeLeft = Math.min(state.timeLeft + 1, state.totalTime);
    { const t = $('time'); if (t) t.textContent = formatTime(state.timeLeft); }
    { const tt = $('timeText'); if (tt) tt.textContent = formatTime(state.timeLeft); }
    updateSegmentBar();
    const bar = document.getElementById('timeFill');
    if (bar && state.totalTime > 0) {
      const pct = Math.max(0, Math.min(100, (state.timeLeft / state.totalTime) * 100));
      bar.style.width = pct + '%';
    }
    loadPuzzle();
  } else {
    endGame('wrong');
  }
}

window.addEventListener('DOMContentLoaded', initGame);
