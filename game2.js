const OPENTDB_URL = 'https://opentdb.com/api.php?amount=10&category=18&difficulty=easy&type=boolean';
const G1_STATE_KEY = 'g1_state';
const G2_RESULT_KEY = 'g2_result';
const TIMER_TOTAL = 30;

let quiz = {
  questions: [],
  index: 0,
  score: 0,
  username: null,
  timeLeft: TIMER_TOTAL,
  timerId: null,
};

function $(id) { return document.getElementById(id); }

function decodeHtml(s) {
  const el = document.createElement('textarea');
  el.innerHTML = s;
  return el.value;
}
//Randomizes the answer buttons
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function initTrivia() {
  const session = enforceAuth();
  quiz.username = session.username;
  const displayName = (u) => (typeof u === 'string' && u.includes('@')) ? u.split('@')[0] : u;
  $('playerName').textContent = displayName(quiz.username);
  $('score').textContent = quiz.score;
  $('qpos').textContent = '0/10';
  const timeEl = $('time');
  if (timeEl) timeEl.textContent = String(quiz.timeLeft);

  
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

  try {
    const res = await fetch(OPENTDB_URL, { cache: 'no-store' });
    const data = await res.json();
    if (data.response_code !== 0 || !Array.isArray(data.results)) {
      $('question').textContent = 'Failed to load questions.';
      $('status').textContent = '';
      return;
    }
    quiz.questions = data.results.map(q => ({
      category: q.category,
      difficulty: q.difficulty,
      question: decodeHtml(q.question),
      correct: decodeHtml(q.correct_answer),
      answers: shuffle([q.correct_answer, ...q.incorrect_answers].map(decodeHtml)),
    }));
    startTimer();
    renderQuestion();
  } catch (e) {
    $('question').textContent = 'Failed to load questions.';
  }
}
//Checks if the quiz is finished
function renderQuestion() {
  if (quiz.index >= quiz.questions.length) {
    $('question').textContent = `Finished! Your score: ${quiz.score}/10`;
    $('answers').innerHTML = '';
    $('qpos').textContent = '10/10';
    try { postScore(quiz.score, 'trivia'); } catch {}
    return;
  }
  const q = quiz.questions[quiz.index];
  $('question').textContent = q.question;
  $('qpos').textContent = `${quiz.index + 1}/10`;
  $('status').textContent = '';

  const wrap = $('answers');
  wrap.innerHTML = '';
  q.answers.forEach(ans => {
    const btn = document.createElement('button');
    btn.className = 'button';
    btn.type = 'button';
    btn.textContent = ans;
    btn.addEventListener('click', () => chooseAnswer(ans));
    wrap.appendChild(btn);
  });
}
//Compares the selected answer with the correct one
function chooseAnswer(ans) {
  const q = quiz.questions[quiz.index];
  const correct = ans === q.correct;
  //blink buttons
  const wrap = $('answers');
  const buttons = Array.from(wrap.querySelectorAll('button'));
  buttons.forEach(b => b.disabled = true);
  const correctBtn = buttons.find(b => b.textContent === q.correct);
  const clickedBtn = buttons.find(b => b.textContent === ans);
  if (correct && correctBtn) correctBtn.classList.add('blink-green');
  if (!correct && clickedBtn) clickedBtn.classList.add('blink-red');

  if (correct) {
    quiz.score += 1;
    $('score').textContent = quiz.score;
    $('status').textContent = `Correct! (${quiz.score}/10)`;
    $('status').className = 'message success';
  } else {
    $('status').textContent = `Wrong! (${quiz.score}/10)`;
    $('status').className = 'message error';
  }
  quiz.index += 1;
  if (quiz.index >= quiz.questions.length) {
    // finished early; decide pass/fail now
    setTimeout(() => endTrivia(), 800);
  } else {
    setTimeout(renderQuestion, 900);
  }
}

window.addEventListener('DOMContentLoaded', initTrivia);
//Resets timer to 30 seconds
function startTimer() {
  quiz.timeLeft = TIMER_TOTAL;
  if (quiz.timerId) clearInterval(quiz.timerId);
  const timeEl = $('time');
  if (timeEl) timeEl.textContent = String(quiz.timeLeft);
  quiz.timerId = setInterval(() => {
    quiz.timeLeft -= 1;
    const el = $('time');
    if (el) el.textContent = String(Math.max(quiz.timeLeft, 0));
    if (quiz.timeLeft <= 0) {
      clearInterval(quiz.timerId);
      endTrivia();
    }
  }, 1000);
}
//Stops the timer
function endTrivia() {
  if (quiz.timerId) clearInterval(quiz.timerId);
  // Determine pass/fail: need 5 or more correct
  const passed = quiz.score >= 5;
  try {
    localStorage.setItem(G2_RESULT_KEY, JSON.stringify({ passed, score: quiz.score }));
  } catch {}
  window.location.href = 'game.html';
}
//Ensures the timer stops if the user leaves or reloads the page to prevent memory leaks
window.addEventListener('beforeunload', () => { if (quiz.timerId) clearInterval(quiz.timerId); });
