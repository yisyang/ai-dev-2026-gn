// What the player sees of finished games: saving one under a name, the list of their best
// games, and each game's shapes laid over the real countries. board.js decides what is
// saved and listed.
(function (root) {
  const NAME_KEY = 'animal-atlas.player-name'; // the last name typed, offered again

  // drawShapes(svg, country, pieces) draws one round's comparison.
  function createRecords({ bestGames, drawShapes }) {
    const { cleanName, LIMIT, VERSION } = root.OWLocalBoard;
    const $ = (id) => document.getElementById(id);
    let latest = null; // the game just finished; marked on the list

    // Remembering the name is a convenience, so blocked storage is not an error here.
    function rememberedName() {
      try { return cleanName(window.localStorage.getItem(NAME_KEY)); } catch { return ''; }
    }
    function rememberName(name) {
      try { window.localStorage.setItem(NAME_KEY, name); } catch { /* nothing to keep it in */ }
    }

    // ---- Saving the game just finished ----

    // Resolves to what to tell the player, and whether the game is now saved.
    async function save({ at, total, rounds, name }) {
      try {
        const place = await bestGames.add({ at, total, rounds, name });
        return place
          ? { saved: true, message: `Saved in this browser as #${place} of your best games.` }
          : { saved: false, message: `Not saved: it didn’t make your ${LIMIT} best games.` };
      } catch (error) {
        console.warn(error);
        return {
          saved: false,
          message: error.unverified
            ? 'Not saved: its scores couldn’t be verified from the recorded play.'
            : 'Not saved: this browser blocks storage, or its storage is full.',
        };
      }
    }

    // A finished game saves itself, so it is kept even if no name is typed. It is kept
    // only if it makes the list. rounds are what the game recorded, in order.
    async function finished({ total, rounds }) {
      const game = { v: VERSION, at: new Date().toISOString(), total, rounds, name: rememberedName() };
      latest = game;
      $('player-name').value = game.name;
      $('name-form').hidden = false;
      $('board-status').textContent = 'Checking and saving your game…';
      game.saving = save(game);
      const { saved, message } = await game.saving;
      if (latest !== game) return;
      $('board-status').textContent = message;
      $('name-form').hidden = !saved;
    }

    // Puts the typed name on the game just finished, waiting for its save if need be.
    async function applyName() {
      const game = latest;
      const name = cleanName($('player-name').value);
      $('player-name').value = name;
      if (!game || name === game.name) return;
      game.name = name;
      rememberName(name);
      const { saved, message } = await game.saving;
      if (!saved) return;
      let note;
      try {
        if (!bestGames.rename(game.at, game.name)) note = 'That game is no longer on your list.';
        else note = `${message} ${game.name ? `Name: ${game.name}.` : 'Name removed.'}`;
      } catch (error) {
        console.warn(error);
        note = 'The name couldn’t be saved in this browser.';
      }
      if (latest === game) $('board-status').textContent = note;
    }

    $('player-name').maxLength = root.OWLocalBoard.NAME_LIMIT;
    $('player-name').addEventListener('change', applyName);
    $('name-form').addEventListener('submit', (event) => {
      event.preventDefault();
      applyName();
    });

    // ---- Comparing shapes with the real countries ----

    const playedOn = (at) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

    function element(tag, text, className) {
      const node = document.createElement(tag);
      node.textContent = text;
      if (className) node.className = className;
      return node;
    }

    function showShapes(game) {
      const countries = bestGames.lineUp(game);
      if (!countries) return;
      $('shapes-game').textContent = [cleanName(game.name), playedOn(game.at), `Total ${game.total}`].filter(Boolean).join(' · ');
      const cards = countries.map((country, i) => {
        const { pieces, scores } = game.rounds[i];
        const card = document.createElement('li');
        const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        picture.setAttribute('viewBox', '0 0 800 600');
        picture.setAttribute('role', 'img');
        picture.setAttribute('aria-label', pieces.length ? `Your shape over the real outline of ${country.name}` : `The real outline of ${country.name}`);
        drawShapes(picture, country, pieces);
        const total = scores.shape + scores.time + scores.location;
        card.append(
          element('h3', country.name),
          picture,
          element('p', `${country.difficulty} · Shape ${scores.shape} / 100 · Round total ${total}`),
        );
        if (!pieces.length) card.append(element('p', 'No pieces were submitted.', 'help'));
        return card;
      });
      $('shapes').replaceChildren(...cards);
      $('shapes-dialog').showModal();
      $('shapes-dialog').scrollTop = 0;
    }

    $('compare').addEventListener('click', () => { if (latest) showShapes(latest); });

    // ---- The list of best games ----

    function renderRows(games) {
      $('board-rows').replaceChildren(...games.map((game, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', game.at === latest?.at);
        const sum = (...keys) => game.rounds.reduce((all, r) => all + keys.reduce((some, key) => some + r.scores[key], 0), 0);
        row.insertCell().textContent = i + 1;
        row.insertCell().append(
          element('span', game.name || 'No name', game.name ? 'player' : 'player none'),
          element('small', playedOn(game.at)),
        );
        for (const value of [sum('shape'), `+${sum('time', 'location')}`, game.total]) row.insertCell().textContent = value;
        const view = element('button', 'Shapes');
        view.type = 'button';
        view.setAttribute('aria-label', `Compare the shapes of game number ${i + 1}`);
        view.addEventListener('click', () => showShapes(game));
        row.insertCell().append(view);
        return row;
      }));
    }

    async function openBoard() {
      $('board-rows').replaceChildren();
      $('board-note').textContent = 'Checking saved games…';
      $('board-dialog').showModal();
      try {
        const games = await bestGames.list();
        renderRows(games);
        $('board-note').textContent = games.length
          ? 'Saved only in this browser.'
          : 'No saved games yet. Finish all five rounds to save one here.';
      } catch (error) {
        console.warn(error);
        $('board-note').textContent = 'This browser isn’t letting the game read saved scores.';
      }
    }

    for (const button of document.querySelectorAll('[data-open-board]')) button.addEventListener('click', openBoard);

    return { finished };
  }

  root.OWRecords = { createRecords };
})(globalThis);
