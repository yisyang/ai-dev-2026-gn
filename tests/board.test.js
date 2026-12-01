// The local leaderboard lists a saved game only while its evidence gives its saved
// pieces and scores. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const S = require('../src/scoring.js');
const R = require('../src/replay.js');
const { createBoard, cleanName, KEY, VERSION, LIMIT, NAME_LIMIT } = require('../src/board.js');
const animals = require('../src/animals.js');

// The game's own map data and libraries, loaded the way the browser loads them.
const page = vm.createContext({});
for (const file of ['vendor/d3-array.min.js', 'vendor/d3-geo.min.js', 'data/countries.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), page);
}
const geo = page.d3;
const countries = JSON.parse(JSON.stringify(page.OW_COUNTRIES));
const animalById = new Map(animals.map((a) => [a.id, a]));

// A round using every kind of evidence: placement, movement, rotation, resizing,
// keyboard steps, deletion and the final lock.
const build = (lockAt) => [
  { t: 500, op: 'add', id: 'whale', x: 500, y: 400, size: 224 },
  { t: 900, op: 'add', id: 'cat', x: 260, y: 400, size: 224 },
  { t: 1500, op: 'grab', id: 'whale', kind: 'move' },
  { t: 1600, op: 'drag', x: 520.25, y: 410.5 },
  { t: 1900, op: 'drag', x: 540, y: 420 },
  { t: 2000, op: 'release' },
  { t: 3000, op: 'grab', id: 'whale', kind: 'rotate' },
  { t: 3200, op: 'drag', angle: 0.12345 },
  { t: 3300, op: 'release' },
  { t: 4000, op: 'grab', id: 'whale', kind: 'resize' },
  { t: 4400, op: 'drag', size: 600 },
  { t: 4500, op: 'release' },
  { t: 5000, op: 'key', id: 'whale', key: 'turn-left' },
  { t: 5200, op: 'key', id: 'whale', key: 'grow' },
  { t: 6000, op: 'remove', id: 'cat' },
  { t: lockAt, op: 'lock', timedOut: lockAt === R.ROUND_MS },
];

const PIN = [-98.5, 39.8]; // inside the continental US

const countryById = new Map(countries.map((c) => [c.id, c]));
const ASKED = ['us', 'italy', 'japan', 'india', 'peru']; // a game's countries, in order

// A round as the game saves it, recorded and scored the way the game does it.
function playRound(country, lockAt) {
  const recorder = R.createRecorder(animalById);
  for (const event of build(lockAt)) assert.strictEqual(recorder.add(event), null);
  const pieces = R.finalPieces(recorder.state.pieces.values());
  const { geometry } = countryById.get(country);
  const shape = S.scorePieces(geo, pieces, animalById, geometry).score;
  return {
    country,
    events: recorder.events,
    pieces,
    pin: PIN,
    scores: { shape, time: S.timeBonus(shape, (R.ROUND_MS - lockAt) / 1000), location: S.locationBonus(S.distanceKm(geo, PIN, geometry)) },
  };
}

const total = (rounds) => rounds.reduce((all, r) => all + r.scores.shape + r.scores.time + r.scores.location, 0);

function playGame(lockAt = 20000, at = '2026-12-01T10:00:00.000Z', asked = ASKED) {
  const rounds = asked.map((country) => playRound(country, lockAt));
  return { at, total: total(rounds), rounds };
}

const honest = playGame();
const copy = (value) => JSON.parse(JSON.stringify(value));

function memory(initial) {
  const items = new Map(initial === undefined ? [] : [[KEY, initial]]);
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
}

const boardOn = (storage, pause = async () => {}) => createBoard({ geo, countries, animalById, getStorage: () => storage, pause });
const stored = (storage) => JSON.parse(storage.getItem(KEY) ?? '[]');

test('N-003: an honest game is saved with its evidence and still listed after a reload', async () => {
  assert.ok(honest.total > 0);
  const storage = memory();
  assert.strictEqual(await boardOn(storage).add(honest), 1);
  const listed = await boardOn(storage).list();
  assert.deepStrictEqual(listed, [{ v: VERSION, ...honest }]);
});

test('N-003: a round that ran out of time earns no time bonus and is saved', async () => {
  const game = playGame(R.ROUND_MS);
  assert.ok(game.rounds.every((r) => r.scores.time === 0));
  assert.strictEqual(await boardOn(memory()).add(game), 1);
});

const first = (game) => game.rounds[0];
const rescored = (game, change) => { change(first(game)); game.total = total(game.rounds); };
const ALTERATIONS = {
  'a total one point higher': (g) => { g.total += 1; },
  'a shape score raised, with the total to match': (g) => rescored(g, (r) => { r.scores.shape += 1; }),
  'a time bonus raised, with the total to match': (g) => rescored(g, (r) => { r.scores.time += 1; }),
  'a location bonus changed, with the total to match': (g) => rescored(g, (r) => { r.scores.location -= 1; }),
  'a pin moved without rescoring': (g) => { first(g).pin = [100, 0]; },
  'a final position changed': (g) => { first(g).pieces[0].x += 1; },
  'a final rotation changed': (g) => { first(g).pieces[0].angle += 0.1; },
  'a final size changed': (g) => { first(g).pieces[0].size += 1; },
  'a final piece added': (g) => { first(g).pieces.push({ id: 'dog', x: 1, y: 1, angle: 0, size: 100 }); },
  'a movement removed from the evidence': (g) => { first(g).events.splice(4, 1); },
  'a resize altered in the evidence': (g) => { first(g).events.find((e) => e.size === 600).size = 700; },
  'movement without a drag': (g) => { first(g).events.splice(2, 1); },
  'a piece that was never placed': (g) => { first(g).events.shift(); },
  'a size the game cannot produce': (g) => { first(g).events[0].size = 9000; },
  'times out of order': (g) => { first(g).events[3].t = 1; },
  'no lock': (g) => { first(g).events.pop(); },
  'an event after the lock': (g) => { first(g).events.push({ t: 30000, op: 'clear' }); },
  'another country claimed for a round': (g) => { first(g).country = 'brazil'; },
  'a country that does not exist': (g) => { g.rounds[1].country = 'atlantis'; },
  'a round with no country': (g) => { delete g.rounds[1].country; },
  'a game that does not start with the US': (g) => { [g.rounds[0], g.rounds[1]] = [g.rounds[1], g.rounds[0]]; },
  'one country played twice': (g) => { g.rounds[2] = copy(g.rounds[1]); g.total = total(g.rounds); },
  'a missing round': (g) => { g.rounds.pop(); g.total = total(g.rounds); },
  'an extra round': (g) => { g.rounds.push(copy(first(g))); g.total = total(g.rounds); },
  'a date that is not one': (g) => { g.at = 'yesterday-ish'; },
};

test('N-003: altered games are neither saved nor listed', async (t) => {
  for (const [name, alter] of Object.entries(ALTERATIONS)) {
    await t.test(name, async () => {
      const game = copy(honest);
      alter(game);
      assert.notDeepStrictEqual(game, honest);
      const storage = memory();
      await assert.rejects(boardOn(storage).add(game), { unverified: true });
      assert.strictEqual(storage.getItem(KEY), null);
      // The same data written straight into storage is not shown either.
      storage.setItem(KEY, JSON.stringify([{ v: VERSION, ...game }]));
      assert.deepStrictEqual(await boardOn(storage).list(), []);
    });
  }
});

test('N-003: an edited saved game is hidden, then dropped at the next save', async () => {
  const edited = { v: VERSION, ...copy(honest), at: '2026-12-01T09:00:00.000Z', total: 999 };
  const storage = memory(JSON.stringify([edited, { v: VERSION, ...honest }]));
  const board = boardOn(storage);
  assert.deepStrictEqual((await board.list()).map((g) => g.total), [honest.total]);
  await board.add({ ...honest, at: '2026-12-01T11:00:00.000Z' });
  assert.deepStrictEqual(stored(storage).map((g) => g.total), [honest.total, honest.total]);
});

test('N-003: unreadable or meaningless saved data lists nothing and does not block saving', async () => {
  const junk = [null, 5, 'x', {}, { v: VERSION, at: honest.at, total: 0, rounds: [null, null, null, null, null] },
    { v: VERSION + 1, ...honest }, { v: 1, ...honest, rounds: null }];
  const odd = copy(honest);
  first(odd).events[12].key = { toString: 1 };
  junk.push({ v: VERSION, ...odd });
  for (const text of ['not json', '{"a":1}', 'null', JSON.stringify(junk)]) {
    const storage = memory(text);
    const board = boardOn(storage);
    assert.deepStrictEqual(await board.list(), [], text);
    assert.strictEqual(await board.add(honest), 1, text);
    assert.strictEqual(stored(storage).length, 1);
  }
});

test('N-003: only the best games are kept, best first', async () => {
  const storage = memory();
  const board = boardOn(storage);
  // Earlier locks earn bigger time bonuses, so each of these scores differently.
  const games = Array.from({ length: LIMIT + 1 }, (_, i) => playGame(10000 + i * 3000, `2026-12-01T10:${String(i).padStart(2, '0')}:00.000Z`));
  const totals = games.map((g) => g.total);
  assert.strictEqual(new Set(totals).size, totals.length);
  for (const game of games.slice(1)) await board.add(game);
  assert.strictEqual(await board.add(games[0]), 1);
  assert.deepStrictEqual((await board.list()).map((g) => g.total), totals.slice(0, LIMIT));
  assert.strictEqual(await board.add(games[LIMIT]), 0);
  assert.strictEqual(stored(storage).length, LIMIT);
});

test('N-003: a game saved by another tab during a check is not lost', async () => {
  const storage = memory(JSON.stringify([{ v: VERSION, ...playGame(30000, '2026-12-01T08:00:00.000Z') }]));
  const other = { v: VERSION, ...playGame(40000, '2026-12-01T09:00:00.000Z') };
  let pauses = 0;
  const board = boardOn(storage, async () => {
    // Part way through checking the older saved game, after the new one has passed.
    if (++pauses === 7) storage.setItem(KEY, JSON.stringify([...stored(storage), other]));
  });
  await board.add(honest);
  assert.strictEqual(stored(storage).length, 3);
});

test('N-003: blocked or full storage is reported as such, not as a bad game', async () => {
  const blocked = createBoard({ geo, countries, animalById, getStorage: () => { throw new Error('SecurityError'); }, pause: async () => {} });
  await assert.rejects(blocked.list(), /SecurityError/);
  await assert.rejects(blocked.add(honest), (error) => !error.unverified);
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  await assert.rejects(boardOn(full).add(honest), (error) => !error.unverified && /Quota/.test(error.message));
});

test('N-003: a fast pointer is merged without changing the pieces or filling the limit', () => {
  const recorder = R.createRecorder(animalById);
  assert.strictEqual(recorder.add({ t: 0, op: 'add', id: 'cat', x: 0, y: 0, size: 100 }), null);
  assert.strictEqual(recorder.add({ t: 0, op: 'grab', id: 'cat', kind: 'move' }), null);
  // Far more movements than the limit, as a fast mouse would report over 50 seconds.
  for (let i = 1; i <= 20000; i++) assert.strictEqual(recorder.add({ t: Math.floor(i * 2.5), op: 'drag', x: i % 700, y: i % 300 }), null);
  assert.strictEqual(recorder.add({ t: 50001, op: 'release' }), null);
  assert.ok(recorder.events.length <= 510, `${recorder.events.length} events saved`);
  const replayed = R.createState();
  for (const event of recorder.events) assert.strictEqual(R.apply(replayed, event, animalById), null);
  assert.deepStrictEqual(R.finalPieces(replayed.pieces.values()), [{ id: 'cat', x: 20000 % 700, y: 20000 % 300, angle: 0, size: 100 }]);
});

// What the first version of the game saved: no countries or name, because every game
// asked for the same five in the same order.
function versionOneGame() {
  const game = playGame(30000, '2026-11-30T08:00:00.000Z', ['us', 'china', 'brazil', 'france', 'south-africa']);
  for (const round of game.rounds) delete round.country;
  return { v: 1, ...game };
}

test('N-003: a game saved before countries were random is still listed and kept', async () => {
  const old = versionOneGame();
  const storage = memory(JSON.stringify([old]));
  const board = boardOn(storage);
  assert.deepStrictEqual(await board.list(), [old]);
  assert.deepStrictEqual(board.lineUp(old).map((c) => c.id), ['us', 'china', 'brazil', 'france', 'south-africa']);
  await board.add(honest);
  assert.strictEqual(stored(storage).length, 2);
});

test('N-003: a game is saved under the typed name, which can change later', async () => {
  const storage = memory();
  const board = boardOn(storage);
  await board.add({ ...honest, name: '  Ada  ' });
  assert.strictEqual((await board.list())[0].name, 'Ada');
  assert.strictEqual(board.rename(honest.at, 'Grace Hopper'), true);
  assert.strictEqual((await board.list())[0].name, 'Grace Hopper');
  assert.strictEqual((await boardOn(storage).list())[0].name, 'Grace Hopper');
  assert.strictEqual(board.rename(honest.at, '   '), true);
  assert.ok(!('name' in (await board.list())[0]));
  assert.strictEqual(board.rename('2000-01-01T00:00:00.000Z', 'Nobody'), false);
  assert.strictEqual(stored(storage).length, 1);
});

test('N-003: naming a game does not make an altered one pass', async () => {
  const storage = memory(JSON.stringify([{ v: VERSION, ...copy(honest), total: 999 }]));
  const board = boardOn(storage);
  assert.deepStrictEqual(await board.list(), []);
  board.rename(honest.at, 'Cheat');
  assert.deepStrictEqual(await board.list(), []);
});

test('N-003: names are tidied to one short line', async () => {
  assert.strictEqual(NAME_LIMIT, 20);
  assert.strictEqual(cleanName('x'.repeat(50)), 'x'.repeat(20));
  assert.strictEqual(cleanName('\u{1F43C}'.repeat(30)), '\u{1F43C}'.repeat(20), 'no emoji is cut in half');
  assert.strictEqual(cleanName(' Ada \n\t Lovelace\u0000 '), 'Ada Lovelace');
  assert.strictEqual(cleanName('abc\u202Edef'), 'abc def', 'text cannot be reversed');
  assert.strictEqual(cleanName('<b>Ada</b>'), '<b>Ada</b>', 'markup is kept as plain text');
  for (const value of [undefined, null, 5, {}, ['a'], '', ' \n ']) assert.strictEqual(cleanName(value), '');
  // A name edited into storage is tidied when listed.
  const storage = memory(JSON.stringify([{ v: VERSION, ...honest, name: 'y'.repeat(500) }]));
  assert.strictEqual((await boardOn(storage).list())[0].name, 'y'.repeat(20));
});
