// The leaderboard kept in this browser: the player's best games, each saved with the
// evidence of how it was played. A game is listed only while replaying that evidence
// gives exactly its saved pieces and scores. That catches inconsistent saved data. It
// cannot stop deliberate cheating, because the player controls the browser. No DOM.
(function (root) {
  const R = root.OWReplay || require('./replay.js');
  const S = root.OWScoring || require('./scoring.js');
  const KEY = 'animal-atlas.best-games';
  const VERSION = 1; // raise when the saved format changes; older games are then dropped
  const LIMIT = 10;

  const isPin = (pin) => Array.isArray(pin) && pin.length === 2 && pin.every(Number.isFinite)
    && Math.abs(pin[0]) <= 180 && Math.abs(pin[1]) <= 90;

  // getStorage returns a localStorage-like object. It is a function because a browser
  // that blocks storage throws on mere access. pause lets the page draw between rounds.
  function createBoard({ geo, countries, animalById, getStorage, pause = () => new Promise((done) => setTimeout(done, 0)) }) {
    const checked = new Map(); // saved text of a game -> whether it passed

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
      if (game?.v !== VERSION || Number.isNaN(Date.parse(game.at)) || game.rounds?.length !== countries.length) return false;
      let total = 0;
      for (const [i, country] of countries.entries()) {
        await pause();
        if (!roundFollows(game.rounds[i], country)) return false;
        const { shape, time, location } = game.rounds[i].scores;
        total += shape + time + location;
      }
      return game.total === total;
    }

    // Scoring is slow enough that each saved game is checked only once per page load.
    async function check(game) {
      const text = JSON.stringify(game);
      // Saved data can be anything at all, so a game that breaks the check fails it.
      if (!checked.has(text)) checked.set(text, await gameFollows(game).catch(() => false));
      return checked.get(text);
    }

    const passed = (game) => checked.get(JSON.stringify(game)) === true;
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
      while (games.some((game) => !checked.has(JSON.stringify(game)))) {
        for (const game of games) await check(game);
        games = read(); // another tab may have saved meanwhile
      }
      return games;
    }

    return {
      // The best saved games that pass the check, best first.
      list: async () => best((await readChecked()).filter(passed)),

      // Saves a finished game, {at, total, rounds}. Resolves to its place on the list,
      // or 0 if it is not among the best. Games that fail the check are dropped.
      // Throws if this game fails it, or the browser cannot store it.
      async add({ at, total, rounds }) {
        // A copy through text, so what is checked is exactly what is stored.
        const game = JSON.parse(JSON.stringify({ v: VERSION, at, total, rounds }));
        if (!await check(game)) throw Object.assign(new Error('the scores do not follow from the recorded play'), { unverified: true });
        // Nothing is awaited between this read and the write.
        const kept = best([...(await readChecked()).filter(passed), game]);
        const place = kept.indexOf(game) + 1;
        if (place) getStorage().setItem(KEY, JSON.stringify(kept));
        return place;
      },
    };
  }

  const api = { createBoard, KEY, VERSION, LIMIT };
  root.OWLocalBoard = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
