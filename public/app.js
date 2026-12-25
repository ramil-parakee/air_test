const CIRCUMFERENCE = 2 * Math.PI * 116;

const MODE_LABELS = {
  focus: { idle: 'Готов к фокусу', running: 'Время фокуса', paused: 'На паузе' },
  shortBreak: { idle: 'Короткий отдых', running: 'Перерыв идёт', paused: 'На паузе' },
  longBreak: { idle: 'Длинный отдых', running: 'Восстановление сил', paused: 'На паузе' },
};

const state = {
  mode: 'focus',
  durations: { focus: 25, shortBreak: 5, longBreak: 15 },
  remainingSeconds: 25 * 60,
  totalSeconds: 25 * 60,
  isRunning: false,
  endTime: null,
  timerId: null,
  completedToday: 0,
  soundEnabled: true,
};

const els = {
  timeDisplay: document.getElementById('timeDisplay'),
  statusLabel: document.getElementById('statusLabel'),
  ringProgress: document.getElementById('ringProgress'),
  startPauseBtn: document.getElementById('startPauseBtn'),
  resetBtn: document.getElementById('resetBtn'),
  skipBtn: document.getElementById('skipBtn'),
  sessionCount: document.getElementById('sessionCount'),
  soundToggle: document.getElementById('soundToggle'),
  soundIcon: document.getElementById('soundIcon'),
  modeBtns: document.querySelectorAll('.mode-btn'),
  focusInput: document.getElementById('focusInput'),
  shortInput: document.getElementById('shortInput'),
  longInput: document.getElementById('longInput'),
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function loadSavedState() {
  try {
    const saved = JSON.parse(localStorage.getItem('pomodoro_v1') || '{}');
    if (saved.durations) {
      state.durations = { ...state.durations, ...saved.durations };
    }
    if (typeof saved.soundEnabled === 'boolean') {
      state.soundEnabled = saved.soundEnabled;
    }
    if (saved.statsDate === todayKey() && typeof saved.completedToday === 'number') {
      state.completedToday = saved.completedToday;
    }
  } catch (_) {
    // Ignore storage errors
  }

  els.focusInput.value = state.durations.focus;
  els.shortInput.value = state.durations.shortBreak;
  els.longInput.value = state.durations.longBreak;
  state.totalSeconds = state.durations[state.mode] * 60;
  state.remainingSeconds = state.totalSeconds;
}

function saveState() {
  try {
    localStorage.setItem(
      'pomodoro_v1',
      JSON.stringify({
        durations: state.durations,
        soundEnabled: state.soundEnabled,
        statsDate: todayKey(),
        completedToday: state.completedToday,
      })
    );
  } catch (_) {
    // Ignore storage errors
  }
}

function playChime() {
  if (!state.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.48);
    });
  } catch (_) {
    // Ignore audio errors if blocked
  }
}

function formatTime(totalSec) {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function render() {
  const formatted = formatTime(state.remainingSeconds);
  els.timeDisplay.textContent = formatted;
  document.title = `${formatted} • Pomodoro`;

  const progress = state.totalSeconds > 0 ? 1 - state.remainingSeconds / state.totalSeconds : 0;
  els.ringProgress.style.strokeDasharray = `${CIRCUMFERENCE}`;
  els.ringProgress.style.strokeDashoffset = `${CIRCUMFERENCE * progress}`;

  els.startPauseBtn.textContent = state.isRunning ? 'Пауза' : 'Старт';

  const statusKey = state.isRunning
    ? 'running'
    : state.remainingSeconds < state.totalSeconds
      ? 'paused'
      : 'idle';
  els.statusLabel.textContent = MODE_LABELS[state.mode][statusKey];
  els.sessionCount.textContent = String(state.completedToday);
  els.soundIcon.textContent = state.soundEnabled ? '🔔' : '🔕';

  document.body.dataset.mode = state.mode;
  els.modeBtns.forEach((btn) => {
    const active = btn.dataset.mode === state.mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function switchMode(nextMode) {
  pauseTimer();
  state.mode = nextMode;
  state.totalSeconds = state.durations[nextMode] * 60;
  state.remainingSeconds = state.totalSeconds;
  render();
}

function completeSession() {
  pauseTimer();
  playChime();

  if (state.mode === 'focus') {
    state.completedToday += 1;
    saveState();
    const nextBreak = state.completedToday % 4 === 0 ? 'longBreak' : 'shortBreak';
    switchMode(nextBreak);
  } else {
    switchMode('focus');
  }
}

function tick() {
  if (!state.isRunning || !state.endTime) return;
  const remaining = Math.max(0, Math.ceil((state.endTime - Date.now()) / 1000));
  state.remainingSeconds = remaining;
  render();
  if (remaining <= 0) {
    completeSession();
  }
}

function startTimer() {
  if (state.isRunning) return;
  state.isRunning = true;
  state.endTime = Date.now() + state.remainingSeconds * 1000;
  state.timerId = setInterval(tick, 250);
  render();
}

function pauseTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
  if (state.isRunning && state.endTime) {
    state.remainingSeconds = Math.max(0, Math.ceil((state.endTime - Date.now()) / 1000));
  }
  state.isRunning = false;
  state.endTime = null;
  render();
}

function resetTimer() {
  pauseTimer();
  state.totalSeconds = state.durations[state.mode] * 60;
  state.remainingSeconds = state.totalSeconds;
  render();
}

els.startPauseBtn.addEventListener('click', () => {
  if (state.isRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
});

els.resetBtn.addEventListener('click', resetTimer);

els.skipBtn.addEventListener('click', () => {
  if (state.mode === 'focus') {
    const nextBreak = (state.completedToday + 1) % 4 === 0 ? 'longBreak' : 'shortBreak';
    switchMode(nextBreak);
  } else {
    switchMode('focus');
  }
});

els.modeBtns.forEach((btn) => {
  btn.addEventListener('click', () => switchMode(btn.dataset.mode));
});

els.soundToggle.addEventListener('click', () => {
  state.soundEnabled = !state.soundEnabled;
  saveState();
  render();
});

[
  ['focus', els.focusInput, 120],
  ['shortBreak', els.shortInput, 60],
  ['longBreak', els.longInput, 90],
].forEach(([key, input, max]) => {
  input.addEventListener('change', () => {
    const val = Math.min(max, Math.max(1, parseInt(input.value, 10) || state.durations[key]));
    input.value = val;
    state.durations[key] = val;
    saveState();
    if (state.mode === key && !state.isRunning) {
      state.totalSeconds = val * 60;
      state.remainingSeconds = val * 60;
      render();
    }
  });
});

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    state.isRunning ? pauseTimer() : startTimer();
  } else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') {
    resetTimer();
  }
});

loadSavedState();
render();
