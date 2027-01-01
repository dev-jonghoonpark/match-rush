/* global io */
const SYMBOLS = [
  '🍎','🍌','🍇','🍉','🍓','🍒','🥕','🌽','🍄','🧀','🍕','🍩','🍦','☕','🎂',
  '🐶','🐱','🐭','🐰','🦊','🐻','🐼','🐸','🐷','🐵','🐔','🐧','🐢','🐙','🦋',
  '🐝','🐞','🌵','🌻','🍀','🌙','⭐','☀️','⚡','❄️','🔥','💧','🌈','⚽','🎈',
  '🎸','🎲','🔑','🔔','💡','✏️','⏰','🚗','🚀','⛵','🏠','❤️',
];

const socket = io();
const $ = (id) => document.getElementById(id);
const store = {
  get token() { return sessionStorage.getItem('mr-token'); },
  set token(v) { v ? sessionStorage.setItem('mr-token', v) : sessionStorage.removeItem('mr-token'); },
  get code() { return sessionStorage.getItem('mr-code'); },
  set code(v) { v ? sessionStorage.setItem('mr-code', v) : sessionStorage.removeItem('mr-code'); },
};
let myId = null;
let state = null;
let clockOffset = 0; // serverNow - Date.now()
let lockTimer = null;

$('name').value = localStorage.getItem('mr-name') || '';
const urlRoom = new URLSearchParams(location.search).get('room');
if (urlRoom) $('code').value = urlRoom.toUpperCase();

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
}

function onEntered(res) {
  if (!res.ok) {
    $('home-err').textContent = res.error;
    store.token = null; store.code = null;
    show('home');
    return;
  }
  store.token = res.token; store.code = res.code; myId = res.playerId;
  history.replaceState(null, '', `?room=${res.code}`);
  $('home-err').textContent = '';
  render(); // state가 ack보다 먼저 도착했을 수 있다
}

function saveName() {
  const name = $('name').value.trim();
  localStorage.setItem('mr-name', name);
  return name;
}

$('create').onclick = () => socket.emit('room:create', { name: saveName() }, onEntered);
$('join').onclick = () => {
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) { $('home-err').textContent = '방 코드 4자리를 입력하세요.'; return; }
  socket.emit('room:join', { code, name: saveName(), token: store.code === code ? store.token : null }, onEntered);
};
$('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('join').click(); });
$('start').onclick = () => socket.emit('game:start', null, (r) => { if (!r.ok) alert(r.error); });
$('again').onclick = () => socket.emit('game:lobby', null, () => {});
$('leave').onclick = () => {
  socket.emit('room:leave');
  store.token = null; store.code = null; state = null;
  history.replaceState(null, '', location.pathname);
  show('home');
};
$('copy').onclick = async () => {
  const url = `${location.origin}${location.pathname}?room=${state.code}`;
  try { await navigator.clipboard.writeText(url); $('copy').textContent = '복사됨!'; }
  catch { prompt('링크를 복사하세요', url); }
  setTimeout(() => { $('copy').textContent = '초대 링크 복사'; }, 1500);
};

// 새로고침·재연결 시 같은 자리로 복귀
socket.on('connect', () => {
  if (store.token && store.code) {
    socket.emit('room:join', { code: store.code, token: store.token }, onEntered);
  }
});

socket.on('state', (s) => {
  state = s;
  clockOffset = s.serverNow - Date.now();
  render();
});

function render() {
  const s = state;
  if (!s || !myId) return;
  const me = s.players.find((p) => p.id === myId);
  if (!me) return;
  const isHost = s.hostId === myId;

  if (s.status === 'lobby') {
    show('lobby');
    $('lobby-code').textContent = s.code;
    $('lobby-players').innerHTML = s.players.map((p) =>
      `<li class="${p.connected ? '' : 'off'}"><span>${esc(p.name)}${p.id === myId ? ' (나)' : ''}</span>` +
      `<span class="tag">${p.id === s.hostId ? '방장' : ''}${p.connected ? '' : ' 연결 끊김'}</span></li>`).join('');
    $('lobby-hint').textContent = `${s.players.length} / ${s.maxPlayers}명` + (isHost ? '' : ' · 방장이 시작하길 기다리는 중');
    $('start').hidden = !isHost;
    return;
  }

  if (s.status === 'over') {
    show('over');
    const ranked = s.players.slice().sort((a, b) => b.score - a.score);
    $('ranking').innerHTML = ranked.map((p, i) =>
      `<li><span>${i + 1}. ${esc(p.name)}${p.id === myId ? ' (나)' : ''}</span><span>${p.score}장</span></li>`).join('');
    $('again').hidden = !isHost;
    $('over-hint').textContent = isHost ? '' : '방장이 로비로 돌아가길 기다리는 중';
    return;
  }

  show('game');
  $('remaining').textContent = s.remaining;
  const now = Date.now() + clockOffset;
  $('scores').innerHTML = s.players.map((p) =>
    `<li class="${p.id === myId ? 'me' : ''} ${p.lockedUntil > now ? 'locked' : ''} ${p.connected ? '' : 'off'}">` +
    `${esc(p.name)} ${p.score}</li>`).join('');

  const reveal = s.status === 'reveal' ? s.lastWin : null;
  drawCard($('center'), s.center, reveal && reveal.symbol);
  drawCard($('mine'), me.card, reveal && reveal.playerId === myId ? reveal.symbol : null);
  $('banner').textContent = reveal
    ? (reveal.playerId === myId ? `획득! ${SYMBOLS[reveal.symbol]}` : `${reveal.name} 획득 ${SYMBOLS[reveal.symbol]}`)
    : '';
  updateLock(me.lockedUntil);
}

function updateLock(until) {
  clearTimeout(lockTimer);
  const left = until - (Date.now() + clockOffset);
  $('lock').hidden = !(left > 0 && state.status === 'playing');
  if (left > 0) lockTimer = setTimeout(() => { $('lock').hidden = true; render(); }, left);
}

// 카드 id로 시드를 고정해 같은 카드는 항상 같은 배치로 보인다
function rng(seed) {
  let x = seed * 2654435761 >>> 0 || 1;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
}

function drawCard(el, card, highlight) {
  for (const b of el.querySelectorAll('.sym')) b.remove();
  if (!card) return;
  const r = rng(card.id + 1);
  const n = card.symbols.length;
  const offset = r() * Math.PI * 2;
  card.symbols.forEach((sym, i) => {
    let x = 50, y = 50, size;
    if (i === 0) {
      size = 20 + r() * 6;
    } else {
      const a = offset + ((i - 1) / (n - 1)) * Math.PI * 2 + (r() - 0.5) * 0.35;
      const rad = 31 + (r() - 0.5) * 5;
      x = 50 + Math.cos(a) * rad; y = 50 + Math.sin(a) * rad;
      size = 11 + r() * 8;
    }
    const b = document.createElement('button');
    b.className = 'sym' + (highlight === sym ? ' hit' : '');
    b.textContent = SYMBOLS[sym];
    b.style.left = `${x}%`; b.style.top = `${y}%`;
    b.style.setProperty('--s', size.toFixed(1));
    b.style.setProperty('--r', `${Math.floor(r() * 360)}deg`);
    b.onpointerdown = (e) => { e.preventDefault(); claim(sym, b); };
    el.appendChild(b);
  });
}

function claim(sym, btn) {
  if (!state || state.status !== 'playing') return;
  socket.emit('game:claim', { round: state.round, symbol: sym }, (res) => {
    if (res.error === 'wrong') { btn.classList.remove('wrong'); void btn.offsetWidth; btn.classList.add('wrong'); }
  });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
