// Which countries a game asks for. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { PLAN, pickRounds, isLineUp } = require('../src/rounds.js');

const page = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../data/countries.js'), 'utf8'), page);
const countries = Array.from(page.OW_COUNTRIES);

// A repeatable stand-in for Math.random.
function seeded(seed) {
  let state = seed;
  return () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
}

test('N-001: every game starts with the US and never repeats a country', () => {
  const random = seeded(1);
  for (let game = 0; game < 500; game++) {
    const picked = pickRounds(countries, random);
    assert.strictEqual(picked[0].id, 'us');
    assert.strictEqual(new Set(picked.map((c) => c.id)).size, 5);
    assert.deepStrictEqual(picked.map((c) => c.difficulty), PLAN);
    assert.ok(isLineUp(picked));
  }
});

test('N-001: the other rounds change between games and reach every country', () => {
  const random = seeded(2);
  const seen = Array.from({ length: 5 }, () => new Set());
  const lineUps = new Set();
  for (let game = 0; game < 2000; game++) {
    const ids = pickRounds(countries, random).map((c) => c.id);
    ids.forEach((id, i) => seen[i].add(id));
    lineUps.add(ids.join());
  }
  const rated = (difficulty) => countries.filter((c) => c.difficulty === difficulty).length;
  assert.deepStrictEqual(seen.map((s) => s.size), PLAN.map(rated));
  // 18,876 orderings are possible, so a few of 2,000 games repeat by chance.
  assert.ok(lineUps.size > 1800, `${lineUps.size} different games`);
});

test('N-001: the ends of the random range both pick a country', () => {
  for (const random of [() => 0, () => 0.9999999]) assert.ok(isLineUp(pickRounds(countries, random)));
});

test('N-003: a line-up no game could ask for is refused', () => {
  const good = pickRounds(countries, seeded(3));
  const [us, a, b, c, hard] = good;
  for (const bad of [
    good.slice(0, 4),
    [...good, hard],
    [a, us, b, c, hard],
    [us, a, a, c, hard],
    [us, a, b, c, a],
    [us, a, b, c, undefined],
    [us, us, b, c, hard],
  ]) assert.ok(!isLineUp(bad));
});
