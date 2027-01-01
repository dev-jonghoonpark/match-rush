const test = require('node:test');
const assert = require('node:assert');
const { buildDeck, commonSymbol } = require('../server/deck');
const { Room, MAX_PLAYERS } = require('../server/game');

test('덱: 57장, 카드당 8개, 모든 쌍이 정확히 1개 공유', () => {
  const deck = buildDeck(7);
  assert.strictEqual(deck.length, 57);
  const all = new Set(deck.flat());
  assert.strictEqual(all.size, 57);
  for (const c of deck) assert.strictEqual(new Set(c).size, 8);
  for (let i = 0; i < deck.length; i++)
    for (let j = i + 1; j < deck.length; j++) {
      const shared = deck[i].filter((s) => deck[j].includes(s));
      assert.strictEqual(shared.length, 1, `cards ${i},${j}`);
    }
});

function setup(n = 2) {
  let t = 1000;
  const room = new Room('TEST', { revealMs: 10, penaltyMs: 500, now: () => t });
  for (let i = 0; i < n; i++) room.addPlayer(`p${i}`, `P${i}`);
  return { room, advance: (ms) => { t += ms; } };
}

test(`최대 ${MAX_PLAYERS}명`, () => {
  const { room } = setup(MAX_PLAYERS);
  assert.strictEqual(room.addPlayer('x', 'X').ok, false);
  assert.strictEqual(room.addPlayer('p0', 'P0').ok, true); // 재접속은 허용
});

test('방장만 시작, 진행 중 신규 입장 불가', () => {
  const { room } = setup();
  assert.strictEqual(room.start('p1').ok, false);
  assert.strictEqual(room.start('p0').ok, true);
  assert.strictEqual(room.remaining, undefined);
  assert.strictEqual(room.pile.length, 55);
  assert.strictEqual(room.addPlayer('new', 'N').ok, false);
});

test('오답은 잠금, 정답은 한 명만, 늦은 클릭은 stale', async () => {
  const { room, advance } = setup();
  room.start('p0');
  const [a, b] = room.players;
  const ansA = commonSymbol(a.card.symbols, room.center.symbols);
  const wrong = a.card.symbols.find((s) => s !== ansA);
  assert.strictEqual(room.claim('p0', 1, wrong).error, 'wrong');
  assert.strictEqual(room.claim('p0', 1, ansA).error, 'locked');
  advance(600);
  const center = room.center;
  const ansB = commonSymbol(b.card.symbols, center.symbols);
  assert.ok(room.claim('p1', 1, ansB).ok);
  assert.strictEqual(room.claim('p0', 1, ansA).error, 'not-playing');
  await new Promise((r) => setTimeout(r, 30));
  assert.strictEqual(room.status, 'playing');
  assert.strictEqual(room.round, 2);
  assert.strictEqual(b.card, center);
  assert.strictEqual(b.score, 1);
  assert.strictEqual(room.claim('p0', 1, ansA).error, 'stale');
});

test('덱을 다 쓰면 종료, 점수 합 = 가운데 더미 수', async () => {
  const { room } = setup(3);
  room.start('p0');
  const total = room.pile.length;
  let i = 0;
  while (room.status !== 'over') {
    const p = room.players[i++ % 3];
    assert.ok(room.claim(p.id, room.round, commonSymbol(p.card.symbols, room.center.symbols)).ok);
    await new Promise((r) => setTimeout(r, 15));
  }
  assert.strictEqual(room.players.reduce((s, p) => s + p.score, 0), total);
});
