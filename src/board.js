// The leaderboard kept in this browser: the player's best games, each saved with the
// evidence of how it was played. A game is listed only while replaying that evidence
// gives exactly its saved pieces and scores. That catches inconsistent saved data. It
// cannot stop deliberate cheating, because the player controls the browser. The player's
// name is only a label, so it is tidied but not part of the check. No DOM.
(function (root) {
  const R = root.OWReplay || require('./replay.js');
  const S = root.OWScoring || require('./scoring.js');
  const { isLineUp } = root.OWRounds || require('./rounds.js');
  const KEY = 'animal-atlas.best-games';
  // Raise when the saved format changes, and keep reading the older games if possible:
  // those of a version this code does not know are dropped.
  const VERSION = 2;
  // Version 1 games did not name their countries: every game asked for these, in order.
  const V1_COUNTRIES = ['us', 'china', 'brazil', 'france', 'south-africa'];
  const LIMIT = 10;
  const NAME_LIMIT = 20;

  const isPin = (pin) => Array.isArray(pin) && pin.length === 2 && pin.every(Number.isFinite)
    && Math.abs(pin[0]) <= 180 && Math.abs(pin[1]) <= 90;

  // A name as it is saved and shown: one tidy line of at most NAME_LIMIT characters.
  function cleanName(value) {
    if (typeof value !== 'string') return '';
    // Spaces out control characters and the marks that can reverse the text around them.
    const line = value.replace(/[\p{Cc}\u200e\u200f\u2028-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim();
    return [...line].slice(0, NAME_LIMIT).join('').trim();
  }

  const named = ({ name, ...game }) => (cleanName(name) ? { ...game, name: cleanName(name) } : game);

  // getStorage returns a localStorage-like object. It is a function because a browser
  // that blocks storage throws on mere access. pause lets the page draw between rounds.
  // countries is every country a game can ask for.
  function createBoard({ geo, countries, animalById, getStorage, pause = () => new Promise((done) => setTimeout(done, 0)) }) {
    const checked = new Map(); // saved text of a game, without its name -> whether it passed
    const countryById = new Map(countries.map((c) => [c.id, c]));
    const keyOf = (game) => JSON.stringify(game && typeof game === 'object' ? { ...game, name: undefined } : game);

    // The countries a saved game asked for, in order, or null if no game could have.
    function lineUp(game) {
      const ids = game?.v === 1 ? V1_COUNTRIES
        : game?.v === VERSION && Array.isArray(game.rounds) ? game.rounds.map((r) => r?.country) : [];
      const picked = ids.map((id) => countryById.get(id));
      return isLineUp(picked) ? picked : null;
    }

    // Whether a saved round's pieces and scores follow from its evidence.
    function roundFollows(saved, country) {
      const state = R.createState();
      if (!Array.isArray(saved.events) || saved.events.some((event) => R.apply(state, event, animalById))) return false;
      if (!state.locked || !isPin(saved.pin)) return false;
      const built = R.finalPieces(state.pieces.values());
      if (JSON.stringify(R.finalPieces(saved.pieces)) !== JSON.stringify(built)) return false;
      const shape = S.scorePieces(geo, built, animalById, country.geometry).score;
      const time = S.timeBonus(shape, (R.ROUND_MS - state.locked.t) / 1000);
      const location = S.locationBonus(S.distanceKm(geo, saved.pin, country.geometry));
      return saved.scores.shape === shape && saved.scores.time === time && saved.scores.location === location;
    }

    async function gameFollows(game) {
      const asked = lineUp(game);
      if (!asked || Number.isNaN(Date.parse(game.at)) || game.rounds?.length !== asked.length) return false;
      let total = 0;
      for (const [i, country] of asked.entries()) {
        await pause();
        if (!roundFollows(game.rounds[i], country)) return false;
        const { shape, time, location } = game.rounds[i].scores;
        total += shape + time + location;
      }
      return game.total === total;
    }

    // Scoring is slow enough that each saved game is checked only once per page load.
    async function check(game) {
      const text = keyOf(game);
      // Saved data can be anything at all, so a game that breaks the check fails it.
      if (!checked.has(text)) checked.set(text, await gameFollows(game).catch(() => false));
      return checked.get(text);
    }

    const passed = (game) => checked.get(keyOf(game)) === true;
    const best = (games) => games.sort((a, b) => b.total - a.total || a.at.localeCompare(b.at)).slice(0, LIMIT);

    // Throws if the browser blocks storage. Unreadable contents count as no games.
    function read() {
      const text = getStorage().getItem(KEY);
      try {
        const games = JSON.parse(text);
        return Array.isArray(games) ? games : [];
      } catch {
        return [];
      }
    }

    // Reads the saved games once every one of them has been checked.
    async function readChecked() {
      let games = read();
      while (games.some((game) => !checked.has(keyOf(game)))) {
        for (const game of games) await check(game);
        games = read(); // another tab may have saved meanwhile
      }
      return games;
    }

    return {
      lineUp,

      // The best saved games that pass the check, best first.
      list: async () => best((await readChecked()).filter(passed)).map(named),

      // Saves a finished game, {at, total, rounds, name?}, whose rounds each say which
      // country they were. Resolves to its place on the list, or 0 if it is not among
      // the best. Games that fail the check are dropped.
      // Throws if this game fails it, or the browser cannot store it.
      async add({ at, total, rounds, name }) {
        // A copy through text, so what is checked is exactly what is stored.
        const game = JSON.parse(JSON.stringify(named({ v: VERSION, at, total, rounds, name })));
        if (!await check(game)) throw Object.assign(new Error('the scores do not follow from the recorded play'), { unverified: true });
        // Nothing is awaited between this read and the write.
        const kept = best([...(await readChecked()).filter(passed), game]);
        const place = kept.indexOf(game) + 1;
        if (place) getStorage().setItem(KEY, JSON.stringify(kept));
        return place;
      },

      // Changes or clears the name on the saved game played at `at`. Returns whether
      // that game is saved. Throws if the browser cannot store it.
      rename(at, name) {
        const games = read();
        const i = games.findIndex((game) => game?.at === at);
        if (i < 0) return false;
        games[i] = named({ ...games[i], name });
        getStorage().setItem(KEY, JSON.stringify(games));
        return true;
      },
    };
  }

  const api = { createBoard, cleanName, KEY, VERSION, LIMIT, NAME_LIMIT };
  root.OWLocalBoard = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
