const { buildDeck, commonSymbol, shuffle } = require('./deck');

const MAX_PLAYERS = 4;
const MIN_PLAYERS = 1; // 혼자서도 연습 가능
const PENALTY_MS = 1500;
const REVEAL_MS = 1200;

class Room {
  constructor(code, { rand = Math.random, revealMs = REVEAL_MS, penaltyMs = PENALTY_MS, now = Date.now } = {}) {
    this.code = code;
    this.players = []; // { id, name, connected, card, score, lockedUntil }
    this.hostId = null;
    this.status = 'lobby'; // lobby | playing | reveal | over
    this.pile = [];
    this.round = 0;
    this.lastWin = null;
    this.rand = rand;
    this.revealMs = revealMs;
    this.penaltyMs = penaltyMs;
    this.now = now;
    this.timer = null;
    this.onChange = () => {};
  }

  addPlayer(id, name) {
    const existing = this.players.find((p) => p.id === id);
    if (existing) {
      existing.connected = true;
      if (name) existing.name = name;
      return { ok: true, player: existing };
    }
    if (this.status !== 'lobby') return { ok: false, error: '이미 게임이 진행 중입니다.' };
    if (this.players.length >= MAX_PLAYERS) return { ok: false, error: `방이 가득 찼습니다 (최대 ${MAX_PLAYERS}명).` };
    const player = { id, name, connected: true, card: null, score: 0, lockedUntil: 0 };
    this.players.push(player);
    if (!this.hostId) this.hostId = id;
    return { ok: true, player };
  }

  setConnected(id, connected) {
    const p = this.players.find((x) => x.id === id);
    if (!p) return;
    p.connected = connected;
    this.ensureHost();
  }

  removePlayer(id) {
    this.players = this.players.filter((p) => p.id !== id);
    if (this.players.length === 0) this.clearTimer();
    this.ensureHost();
  }

  ensureHost() {
    const host = this.players.find((p) => p.id === this.hostId);
    if (!host || !host.connected) {
      const next = this.players.find((p) => p.connected) || this.players[0];
      this.hostId = next ? next.id : null;
    }
  }

  get isEmpty() {
    return this.players.every((p) => !p.connected);
  }

  start(byId) {
    if (byId !== this.hostId) return { ok: false, error: '방장만 시작할 수 있습니다.' };
    if (this.status === 'playing' || this.status === 'reveal') return { ok: false, error: '이미 진행 중입니다.' };
    const active = this.players.filter((p) => p.connected);
    if (active.length < MIN_PLAYERS) return { ok: false, error: '플레이어가 부족합니다.' };
    // 끊긴 사람은 새 게임에서 제외
    this.players = active;
    const deck = shuffle(buildDeck(7), this.rand).map((syms, i) => ({ id: i, symbols: shuffle(syms, this.rand) }));
    for (const p of this.players) {
      p.card = deck.pop();
      p.score = 0;
      p.lockedUntil = 0;
    }
    this.pile = deck;
    this.round = 1;
    this.lastWin = null;
    this.status = 'playing';
    return { ok: true };
  }

  get center() {
    return this.pile[this.pile.length - 1] || null;
  }

  // 플레이어가 심볼을 눌렀다. 서버가 판정한다.
  claim(playerId, round, symbol) {
    const p = this.players.find((x) => x.id === playerId);
    if (!p) return { ok: false, error: 'not-in-room' };
    if (this.status !== 'playing') return { ok: false, error: 'not-playing' };
    if (round !== this.round) return { ok: false, error: 'stale' }; // 이미 다른 사람이 가져간 라운드
    const t = this.now();
    if (p.lockedUntil > t) return { ok: false, error: 'locked', lockedUntil: p.lockedUntil };

    const answer = commonSymbol(p.card.symbols, this.center.symbols);
    if (symbol !== answer) {
      p.lockedUntil = t + this.penaltyMs;
      return { ok: false, error: 'wrong', lockedUntil: p.lockedUntil };
    }

    // 정답: 공개 연출 후 nextRound에서 가운데 카드를 가져간다
    p.score += 1;
    this.lastWin = { playerId: p.id, name: p.name, symbol, round: this.round };
    this.status = 'reveal';
    this.clearTimer();
    this.timer = setTimeout(() => this.nextRound(), this.revealMs);
    return { ok: true };
  }

  nextRound() {
    this.timer = null;
    const winner = this.lastWin && this.players.find((x) => x.id === this.lastWin.playerId);
    const won = this.pile.pop();
    if (winner) winner.card = won;
    if (this.pile.length === 0) {
      this.status = 'over';
    } else {
      this.round += 1;
      this.status = 'playing';
      for (const p of this.players) p.lockedUntil = 0;
    }
    this.onChange();
  }

  backToLobby(byId) {
    if (byId !== this.hostId) return { ok: false, error: '방장만 할 수 있습니다.' };
    if (this.status !== 'over') return { ok: false, error: '게임이 끝나지 않았습니다.' };
    this.status = 'lobby';
    this.players = this.players.filter((p) => p.connected);
    for (const p of this.players) { p.card = null; p.score = 0; }
    this.pile = [];
    return { ok: true };
  }

  clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  // 모든 정보가 공개 정보라 전원에게 같은 상태를 보낸다
  snapshot() {
    return {
      code: this.code,
      status: this.status,
      hostId: this.hostId,
      maxPlayers: MAX_PLAYERS,
      round: this.round,
      remaining: this.pile.length,
      center: this.status === 'over' ? null : this.center,
      lastWin: this.lastWin,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, connected: p.connected, score: p.score, card: p.card, lockedUntil: p.lockedUntil,
      })),
      serverNow: this.now(),
    };
  }
}

module.exports = { Room, MAX_PLAYERS, PENALTY_MS, REVEAL_MS };
