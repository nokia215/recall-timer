const get = id => document.getElementById(id);
const settings = get('settings');
const templates = get('templates');
const steps = get('steps');
const toggle = get('toggle');
const reset = get('reset');

let presets = [];
let session = [];
let state = 'idle';
let index = 0;
let remaining = 0;
let deadline = 0;
let interval;
let audio;

function draw() {
  const step = session[index];
  const seconds = Math.ceil(remaining / 1000);
  const time = [Math.floor(seconds / 60), seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
  get('time').textContent = time;
  get('phase').textContent = state === 'done' ? '練習完了'
    : step ? `${index + 1} / ${session.length} · ${step.name}` : '開始前';
  get('note').textContent = state === 'done' ? 'すべての工程が終わりました。' : (step?.note ?? '');
  get('progress').value = state === 'done' ? 1 : step ? 1 - remaining / (step.seconds * 1000) : 0;
  toggle.textContent = { idle: '開始', running: '一時停止', paused: '再開', done: 'もう一度' }[state];
  reset.disabled = state === 'idle';
  settings.disabled = state === 'running' || state === 'paused';
}

function refreshRows() {
  const rows = Array.from(steps.children);
  rows.forEach((row, position) => {
    row.querySelector('.up').disabled = position === 0;
    row.querySelector('.down').disabled = position === rows.length - 1;
  });
  toggle.disabled = rows.length === 0;
}

function addRow(step = { name: '', seconds: 60, note: '' }) {
  const row = get('row').content.firstElementChild.cloneNode(true);
  row.querySelector('.name').value = step.name;
  row.querySelector('.minutes').value = Math.floor(step.seconds / 60);
  row.querySelector('.seconds').value = step.seconds % 60;
  row.querySelector('.row-note').textContent = step.note ?? '';
  steps.append(row);
  return row;
}

function selectPreset() {
  steps.replaceChildren();
  presets[Number(templates.value)].steps.forEach(addRow);
  refreshRows();
  resetTimer();
}

function readSteps() {
  const result = [];
  for (const row of steps.children) {
    const name = row.querySelector('.name');
    const minutes = row.querySelector('.minutes');
    const seconds = row.querySelector('.seconds');
    const duration = Number(minutes.value) * 60 + Number(seconds.value);
    name.setCustomValidity(name.value.trim() ? '' : '工程名を入力してください。');
    seconds.setCustomValidity(duration > 0 ? '' : '時間を1秒以上にしてください。');
    if (![name, minutes, seconds].every(input => input.reportValidity())) return null;
    result.push({ name: name.value.trim(), seconds: duration, note: row.querySelector('.row-note').textContent });
  }
  return result;
}

function enableSound() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const status = get('audio');
  const unavailable = () => { status.textContent = 'このブラウザーでは通知音を再生できません。'; };
  try {
    if (!Audio) return unavailable();
    audio ??= new Audio();
    audio.resume().then(() => { status.textContent = ''; }, unavailable);
  } catch {
    unavailable();
  }
}

function chime(finished) {
  if (audio?.state !== 'running') return;
  const notes = finished ? [660, 830, 990] : [660, 880];
  notes.forEach((frequency, i) => {
    const start = audio.currentTime + i * 0.14;
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.2);
  });
}

function tick() {
  if (state !== 'running') return;
  const now = Date.now();
  const previous = index;
  while (now >= deadline) {
    index += 1;
    if (index === session.length) {
      state = 'done';
      clearInterval(interval);
      break;
    }
    deadline += session[index].seconds * 1000;
  }
  if (index !== previous) chime(state === 'done');
  remaining = state === 'done' ? 0 : deadline - now;
  draw();
}

function resetTimer() {
  clearInterval(interval);
  state = 'idle';
  session = [];
  index = 0;
  remaining = 0;
  draw();
}

toggle.addEventListener('click', () => {
  if (state === 'running') {
    tick();
    if (state !== 'done') {
      clearInterval(interval);
      state = 'paused';
      draw();
    }
    return;
  }
  if (state !== 'paused') {
    const configured = readSteps();
    if (!configured?.length) return;
    session = configured;
    index = 0;
    remaining = session[0].seconds * 1000;
  }
  enableSound();
  state = 'running';
  deadline = Date.now() + remaining;
  interval = setInterval(tick, 100);
  draw();
});

reset.addEventListener('click', resetTimer);
templates.addEventListener('change', selectPreset);
document.addEventListener('visibilitychange', tick);
get('add').addEventListener('click', () => {
  const row = addRow();
  refreshRows();
  row.querySelector('.name').focus();
});
steps.addEventListener('input', event => {
  if (event.target instanceof HTMLInputElement) event.target.setCustomValidity('');
});
steps.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const row = button.closest('li');
  if (button.classList.contains('up') && row.previousElementSibling) {
    row.previousElementSibling.before(row);
  } else if (button.classList.contains('down') && row.nextElementSibling) {
    row.nextElementSibling.after(row);
  } else if (button.classList.contains('remove')) {
    const next = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    (next?.querySelector('.name') ?? get('add')).focus();
  }
  refreshRows();
  if (button.isConnected) (button.disabled ? row.querySelector('.name') : button).focus();
});

try {
  const response = await fetch('./templates.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  presets = await response.json();
  if (!Array.isArray(presets) || !presets.length || presets.some(preset =>
    !preset?.name || !Array.isArray(preset.steps) || !preset.steps.length || preset.steps.some(step =>
      typeof step?.name !== 'string' || !step.name.trim() ||
      !Number.isInteger(step.seconds) || step.seconds < 1 || step.seconds > 59999
    )
  )) throw new Error('Invalid template data');
  presets.forEach((preset, i) => templates.add(new Option(preset.name, String(i))));
  selectPreset();
} catch (error) {
  console.error(error);
  get('phase').textContent = 'テンプレートを読み込めませんでした';
}
