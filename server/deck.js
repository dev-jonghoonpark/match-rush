// 유한 사영평면(차수 n, n은 소수)으로 카드 덱을 만든다.
// 카드 n²+n+1장, 카드당 심볼 n+1개, 어떤 두 카드든 공통 심볼이 정확히 1개.
function buildDeck(n = 7) {
  const cards = [];
  // 기울기 m, 절편 b 인 직선들: n² 장
  for (let m = 0; m < n; m++) {
    for (let b = 0; b < n; b++) {
      const card = [];
      for (let x = 0; x < n; x++) card.push(x * n + ((m * x + b) % n));
      card.push(n * n + m); // 무한원점(기울기 m)
      cards.push(card);
    }
  }
  // 수직선 x = c: n 장
  for (let c = 0; c < n; c++) {
    const card = [];
    for (let y = 0; y < n; y++) card.push(c * n + y);
    card.push(n * n + n); // 수직 방향 무한원점
    cards.push(card);
  }
  // 무한원직선: 1 장
  const inf = [];
  for (let i = 0; i <= n; i++) inf.push(n * n + i);
  cards.push(inf);
  return cards;
}

function commonSymbol(a, b) {
  const set = new Set(a);
  return b.find((s) => set.has(s));
}

function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

module.exports = { buildDeck, commonSymbol, shuffle };
