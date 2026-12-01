// Checks of the countries on offer, the scoring rules, the ranks and the line after each
// round. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const S = require('../src/scoring.js');
const animals = require('../src/animals.js');
const { RANKS, rankFor, verdictFor } = require('../src/ranks.js');
const { PLAN } = require('../src/rounds.js');

// Load the browser builds and data exactly as index.html does.
const page = vm.createContext({});
for (const file of ['vendor/d3-array.min.js', 'vendor/d3-geo.min.js', 'data/countries.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), page);
}
const geo = page.d3;
const countries = page.OW_COUNTRIES;
const ringOf = (c) => S.projectedRing(geo, c.geometry, S.countryProjection(geo, c.geometry).scale(1000).translate([0, 0]));
const move = (ring, { scale = 1, dx = 0, dy = 0, turn = 0 }) => ring.map(([x, y]) => [
  dx + scale * (x * Math.cos(turn) - y * Math.sin(turn)),
  dy + scale * (x * Math.sin(turn) + y * Math.cos(turn)),
]);
const circle = Array.from({ length: 90 }, (_, i) => [Math.cos(i / 45 * Math.PI) * 100, Math.sin(i / 45 * Math.PI) * 100]);

const rated = (difficulty) => Array.from(countries).filter((c) => c.difficulty === difficulty).map((c) => c.id);

test('N-001: the US is the only easy country, with a wide medium and hard choice', () => {
  assert.deepStrictEqual(rated('Easy'), ['us']);
  assert.deepStrictEqual(rated('Medium'), [
    'china', 'brazil', 'france', 'india', 'canada', 'australia', 'italy', 'japan',
    'great-britain', 'mexico', 'egypt', 'spain', 'germany',
  ]);
  assert.deepStrictEqual(rated('Hard'), [
    'south-africa', 'argentina', 'turkey', 'thailand', 'vietnam', 'peru', 'colombia',
    'madagascar', 'mongolia', 'kazakhstan', 'paraguay',
  ]);
});

test('N-001: each country has its own id and name, a coverage note and one outline', () => {
  for (const key of ['id', 'name']) assert.strictEqual(new Set(countries.map((c) => c[key])).size, countries.length);
  for (const c of countries) {
    assert.ok(c.note, c.name);
    assert.strictEqual(c.geometry.type, 'Polygon', c.name);
    assert.strictEqual(c.geometry.coordinates.length, 1, c.name);
    // A ring wound the wrong way would mean the whole globe except the country.
    assert.ok(geo.geoArea(c.geometry) < 1, c.name);
  }
  assert.strictEqual(new Set(animals.map((a) => a.id)).size, 10);
});

for (const country of countries) {
  test(`N-002: ${country.name} ignores position and size, counts rotation, scores a circle low`, () => {
    const ring = ringOf(country);
    assert.strictEqual(S.shapeScore([ring], ring).score, 100);
    assert.ok(S.shapeScore([move(ring, { scale: 3.7, dx: 900, dy: -400 })], ring).score >= 90);
    const slight = S.shapeScore([move(ring, { turn: 0.1 })], ring).score;
    const upsideDown = S.shapeScore([move(ring, { turn: Math.PI })], ring).score;
    assert.ok(slight > upsideDown, `slight ${slight} vs upside down ${upsideDown}`);
    const blob = S.shapeScore([circle], ring).score;
    assert.ok(blob >= 17 && blob <= 23, `circle scored ${blob}`);
    for (const animal of animals) {
      const one = S.placePiece(animal, { x: 0, y: 0, angle: 0, size: 100 });
      assert.ok(S.shapeScore([one], ring).score < 70, `${animal.name} alone scores too high`);
    }
  });
}

test('N-001: every silhouette is one closed outline using supported commands', () => {
  for (const animal of animals) {
    assert.match(animal.path, /^M[MLCQ0-9 .-]+Z$/, animal.name);
    assert.strictEqual(animal.path.split('M').length, 2, animal.name);
  }
});

test('N-002: separate groups count and enclosed gaps do not', () => {
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const square = box(0, 0, 100, 100);
  const frame = [box(0, 0, 100, 20), box(0, 80, 100, 20), box(0, 0, 20, 100), box(80, 0, 20, 100)];
  assert.ok(S.shapeScore(frame, square).error < 0.01, 'the hole is ignored');
  const alone = S.shapeScore([square], square).error;
  assert.ok(S.shapeScore([square, box(250, 0, 30, 30)], square).error > alone + 0.05, 'a stray piece hurts');
});

test('N-002: grading is lenient toward rough attempts but a perfect match is still 100', () => {
  assert.strictEqual(S.TUNING.leniency, 1.25);
  assert.strictEqual(S.shapeScore([circle], circle).score, 100);
});

test('N-002: nothing built scores zero', () => {
  assert.strictEqual(S.shapeScore([], circle).score, 0);
});

test('N-002: location bonus is full inside and shrinks with distance', () => {
  const brazil = countries.find((c) => c.id === 'brazil').geometry;
  assert.strictEqual(S.locationBonus(S.distanceKm(geo, [-52, -10], brazil)), S.TUNING.locationMax);
  const near = S.distanceKm(geo, [-65, -20], brazil);
  const far = S.distanceKm(geo, [20, 50], brazil);
  assert.ok(near > 0 && far > near);
  assert.ok(S.locationBonus(near) < S.TUNING.locationMax);
  assert.ok(S.locationBonus(near) > S.locationBonus(far));
  assert.strictEqual(S.locationBonus(far), 0);
});

test('N-002: the time bonus is the shape score times the share of time left', () => {
  assert.strictEqual(S.TUNING.roundSeconds, 60);
  assert.strictEqual(S.timeBonus(80, 30), 40);
  assert.strictEqual(S.timeBonus(80, 60), 80);
  assert.strictEqual(S.timeBonus(80, 0), 0);
  assert.strictEqual(S.timeBonus(0, 60), 0);
});

test('N-002: bonuses sit on top of a total out of 500', () => {
  assert.strictEqual(S.baseTotal(PLAN.length), 500);
  assert.strictEqual(S.TUNING.locationMax, 10);
  assert.strictEqual(S.locationBonus(0), 10);
});

test('N-002: a higher total never earns a lower rank', () => {
  assert.strictEqual(RANKS[0].min, 0);
  for (let i = 1; i < RANKS.length; i++) assert.ok(RANKS[i].min > RANKS[i - 1].min);
  assert.deepStrictEqual(RANKS.map((r) => `${r.name} ${r.min}`), [
    'ELIZA 0', 'GPT-2 100', 'GPT-3 200', 'Claude Haiku 5.5 300',
    'Claude Sonnet 5.5 400', 'Claude Opus 5.5 500', 'Claude Fable 5.2 600',
  ]);
  for (const [i, tier] of RANKS.entries()) {
    assert.strictEqual(rankFor(tier.min), tier);
    if (i) assert.strictEqual(rankFor(tier.min - 1), RANKS[i - 1]);
  }
});

test('N-002: any score under 50 gets a random jab that is not repeated, then praise', () => {
  for (const random of [() => 0, () => 0.999]) {
    const shown = [];
    for (const score of [0, 20, 21, 40, 49]) shown.push(verdictFor(score, shown, random));
    assert.ok(shown.every((line) => typeof line === 'string' && !/likeness|Nice shape/.test(line)));
    assert.strictEqual(new Set(shown).size, 5);
  }
  // The slop line is one of the pool at every low score, not tied to the lowest ones.
  for (const score of [0, 49]) assert.match(verdictFor(score, [], () => 0), /slop/i);
  assert.doesNotMatch(verdictFor(0, [], () => 0.999), /slop/i);
  assert.strictEqual(verdictFor(50, []), 'Nice shape!');
  assert.strictEqual(verdictFor(75, []), 'Wonderful likeness!');
});
