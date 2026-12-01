// Game flow and DOM: instructions, then for five rounds splash -> build (timed) -> submit
// or time out (locks the shape) -> pin (untimed) -> reveal, then the final rank.
// All scoring decisions live in scoring.js.
(function () {
  const { el, zoomable } = OWView;
  const S = OWScoring;
  const geo = d3;
  const LOW_SECONDS = 10;
  const $ = (id) => document.getElementById(id);
  const land = topojson.feature(OW_LAND_TOPOLOGY, OW_LAND_TOPOLOGY.objects.land);
  const animalById = new Map(OW_ANIMALS.map((a) => [a.id, a]));

  let round = 0;
  let results = [];
  let phase = 'intro';
  let ticker = null;
  let endsAt = 0;      // when the current build clock reaches zero
  let secondsLeft = 0; // what remained when the shape was locked
  let pieces = [];     // {id, x, y, angle, size}; array order is stacking order
  let selected = null;
  let pin = null;      // [longitude, latitude]

  const board = zoomable($('board'), { x: 0, y: 0, width: 1000, height: 800 }, { minZoom: 0.3, maxZoom: 6 });
  const worldMap = zoomable($('world'), { x: 0, y: 0, width: 960, height: 500 }, { minZoom: 1, maxZoom: 14 });
  const worldProjection = geo.geoNaturalEarth1().fitExtent([[5, 5], [955, 495]], { type: 'Sphere' });

  function show(screen) {
    phase = screen;
    for (const id of ['intro', 'splash', 'build', 'pin', 'reveal', 'summary']) $(id).hidden = id !== screen;
  }

  const roundScore = (r) => r.shape + r.time + r.location;
  const totalScore = () => results.reduce((sum, r) => sum + roundScore(r), 0);

  function updateHeader() {
    const total = totalScore();
    $('round').textContent = `Round ${round + 1} of ${OW_COUNTRIES.length} · ${OW_COUNTRIES[round].difficulty}`;
    $('total').textContent = `Total: ${total}`;
    $('dots').replaceChildren(...OW_COUNTRIES.map((_, i) => {
      const dot = document.createElement('i');
      dot.className = i < results.length ? 'done' : i === round ? 'current' : '';
      return dot;
    }));
  }

  // ---- Building ----

  function drawPiece(animal, parent, attributes) {
    const group = el('g', attributes, parent);
    const art = el('g', { transform: animal.artTransform }, group);
    el('path', { d: animal.path, fill: animal.fill, stroke: 'none' }, art);
    for (const [tag, detail] of animal.details) el(tag, detail, art);
    // Outline last, so decorations never cover it.
    el('path', {
      d: animal.path, fill: 'none', stroke: animal.ink, 'stroke-width': 2.2,
      'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke',
    }, art);
    return group;
  }

  const transformOf = (p) => `translate(${p.x} ${p.y}) rotate(${(p.angle * 180) / Math.PI}) scale(${p.size})`;
  const findPiece = (id) => pieces.find((p) => p.id === id);
  const clampSize = (size) => Math.min(1500, Math.max(40, size));

  function renderBoard() {
    $('pieces').replaceChildren();
    for (const piece of pieces) {
      drawPiece(animalById.get(piece.id), $('pieces'), { class: 'piece', 'data-id': piece.id, transform: transformOf(piece) });
    }
    renderHandles();
    for (const button of $('tray').children) button.classList.toggle('used', !!findPiece(button.dataset.id));
    $('remove').disabled = !selected;
    $('clear').disabled = !pieces.length;
    $('submit').disabled = !pieces.length;
    $('empty-hint').hidden = pieces.length > 0;
  }

  function renderHandles() {
    $('handles').replaceChildren();
    const piece = findPiece(selected);
    if (!piece) return;
    const px = board.unitsPerPixel();
    const radius = Math.max(piece.size * 0.6, 34 * px);
    el('circle', {
      cx: piece.x, cy: piece.y, r: radius, fill: 'none', stroke: '#1d2b3a', 'stroke-dasharray': '5 5',
      'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none',
    }, $('handles'));
    const handles = [
      ['rotate', '⟳', -Math.PI / 2, 'Drag to rotate'],
      ['resize', '⤡', Math.PI / 4, 'Drag to resize'],
      ['delete', '✕', (3 * Math.PI) / 4, 'Delete piece'],
    ];
    for (const [kind, symbol, angle, label] of handles) {
      const x = piece.x + radius * Math.cos(angle);
      const y = piece.y + radius * Math.sin(angle);
      const group = el('g', { class: 'handle', 'data-handle': kind }, $('handles'));
      const danger = kind === 'delete';
      el('title', {}, group).textContent = label;
      el('circle', { cx: x, cy: y, r: 15 * px, fill: danger ? '#c8372d' : '#fff', stroke: danger ? '#fff' : '#1d3a52', 'stroke-width': 2 * px }, group);
      el('text', {
        x, y, fill: danger ? '#fff' : '#1d2b3a', 'font-size': 18 * px, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      }, group).textContent = symbol;
    }
  }

  // Places a new piece in the first clear spot near the middle of the view, or the
  // clearest one when the view is crowded.
  // Rows below come before rows above, so handles stay clear of the timer.
  const SLOTS = [[0, 0], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1], [0, -1], [-1, -1], [1, -1], [0.5, 0.5]];
  function freeSpot() {
    const c = board.center();
    const gap = board.visibleSize() * 0.3;
    let best;
    for (const [i, j] of SLOTS) {
      const spot = { x: c.x + i * gap, y: c.y + (j + 0.15) * gap * 0.9 };
      const room = Math.min(Infinity, ...pieces.map((p) => Math.hypot(p.x - spot.x, p.y - spot.y)));
      if (room >= gap * 0.85) return spot;
      if (!best || room > best.room) best = { ...spot, room };
    }
    return { x: best.x, y: best.y };
  }

  function addOrSelect(id) {
    if (phase !== 'build') return;
    if (!findPiece(id)) {
      pieces.push({ id, ...freeSpot(), angle: 0, size: clampSize(board.visibleSize() * 0.28) });
    }
    selected = id;
    renderBoard();
  }

  function removeSelected() {
    pieces = pieces.filter((p) => p.id !== selected);
    selected = null;
    renderBoard();
  }

  // One pointer handler for both maps: a drag edits a piece or pans; a still click on the world drops a pin.
  function dragging(svg, start) {
    svg.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      const gesture = start(event);
      let moved = 0;
      let last = { x: event.clientX, y: event.clientY };
      const move = (e) => {
        if (e.pointerId !== event.pointerId) return;
        moved += Math.hypot(e.clientX - last.x, e.clientY - last.y);
        gesture.move?.(e, { x: e.clientX - last.x, y: e.clientY - last.y });
        last = { x: e.clientX, y: e.clientY };
      };
      const end = (e) => {
        if (e.pointerId !== event.pointerId) return;
        svg.removeEventListener('pointermove', move);
        svg.removeEventListener('pointerup', end);
        svg.removeEventListener('pointercancel', end);
        if (e.type === 'pointerup' && moved < 5) gesture.click?.(e);
      };
      svg.setPointerCapture(event.pointerId);
      svg.addEventListener('pointermove', move);
      svg.addEventListener('pointerup', end);
      svg.addEventListener('pointercancel', end);
    });
  }

  const panning = (view) => (e, delta) => view.panBy(delta.x * view.unitsPerPixel(), delta.y * view.unitsPerPixel());

  dragging($('board'), (event) => {
    const handle = event.target.closest('[data-handle]')?.dataset.handle;
    const pieceId = event.target.closest('[data-id]')?.dataset.id;
    const from = board.point(event);
    if (handle === 'delete') return { click: removeSelected };
    if (handle) {
      const piece = findPiece(selected);
      const original = { ...piece };
      const startAngle = Math.atan2(from.y - piece.y, from.x - piece.x);
      const startDistance = Math.max(1, Math.hypot(from.x - piece.x, from.y - piece.y));
      return {
        move(e) {
          const to = board.point(e);
          if (handle === 'rotate') piece.angle = original.angle + Math.atan2(to.y - piece.y, to.x - piece.x) - startAngle;
          else piece.size = clampSize((original.size * Math.hypot(to.x - piece.x, to.y - piece.y)) / startDistance);
          renderBoard();
        },
      };
    }
    if (pieceId) {
      selected = pieceId;
      const piece = findPiece(pieceId);
      pieces = [...pieces.filter((p) => p !== piece), piece];
      const offset = { x: piece.x - from.x, y: piece.y - from.y };
      renderBoard();
      return {
        move(e) {
          const to = board.point(e);
          piece.x = to.x + offset.x;
          piece.y = to.y + offset.y;
          renderBoard();
        },
      };
    }
    return { move: panning(board), click() { selected = null; renderBoard(); } };
  });

  document.addEventListener('keydown', (event) => {
    const piece = findPiece(selected);
    if (phase !== 'build' || !piece || event.metaKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    if (key === 'q' || key === 'e') piece.angle += ((key === 'q' ? -1 : 1) * Math.PI) / 36;
    else if (key === '+' || key === '=') piece.size = clampSize(piece.size * 1.05);
    else if (key === '-') piece.size = clampSize(piece.size / 1.05);
    else if (key === 'delete' || key === 'backspace') removeSelected();
    else return;
    event.preventDefault();
    renderBoard();
  });

  for (const animal of OW_ANIMALS) {
    drawPiece(animal, el('svg', { viewBox: '-0.55 -0.55 1.1 1.1' }, $('parade')));
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.id = animal.id;
    const icon = el('svg', { viewBox: '-0.55 -0.55 1.1 1.1' });
    drawPiece(animal, icon);
    button.append(icon, animal.name);
    button.addEventListener('click', () => addOrSelect(animal.id));
    $('tray').append(button);
  }
  board.onChange(renderHandles);
  $('remove').addEventListener('click', removeSelected);
  $('clear').addEventListener('click', () => { pieces = []; selected = null; renderBoard(); });

  function stopTimer() {
    clearInterval(ticker);
    ticker = null;
  }

  // Counts down against a fixed end time, so a slowed background tab cannot add seconds.
  function startTimer() {
    stopTimer();
    endsAt = performance.now() + S.TUNING.roundSeconds * 1000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
      $('time-left').textContent = `${left}s`;
      $('time-bar').style.width = `${(100 * Math.max(0, endsAt - performance.now())) / (S.TUNING.roundSeconds * 1000)}%`;
      $('timer').classList.toggle('low', left <= LOW_SECONDS);
      if (!left) submitShape(true);
    };
    ticker = setInterval(tick, 200);
    tick();
  }

  // Announces the country. Nothing is timed until the player moves on.
  function startRound() {
    const country = OW_COUNTRIES[round];
    pieces = [];
    selected = null;
    pin = null;
    $('country').textContent = country.name;
    $('country-note').textContent = country.note;
    $('splash-round').textContent = `Round ${round + 1} of ${OW_COUNTRIES.length} · ${country.difficulty}`;
    $('splash-country').textContent = country.name;
    $('splash-note').textContent = country.note;
    updateHeader();
    show('splash');
    $('go').focus();
  }

  function beginBuilding() {
    if (phase !== 'splash') return;
    show('build');
    board.reset();
    renderBoard();
    startTimer();
  }

  // A click on the button bubbles up to here too.
  $('splash').addEventListener('click', beginBuilding);
  document.addEventListener('keydown', (event) => {
    if (phase !== 'splash' || (event.key !== ' ' && event.key !== 'Enter') || event.target.closest?.('a, #mute')) return;
    // Stops the focused button from also firing; a held-down key must not skip the splash.
    event.preventDefault();
    if (!event.repeat) beginBuilding();
  });

  // ---- Pinning ----

  function drawWorld(svg, projection) {
    const path = geo.geoPath(projection);
    el('path', { d: path({ type: 'Sphere' }), fill: '#cfe3f1', stroke: '#7d97ad' }, svg);
    el('path', { d: path(geo.geoGraticule10()), fill: 'none', stroke: '#b3cbdd', 'vector-effect': 'non-scaling-stroke' }, svg);
    el('path', { d: path(land), fill: '#d8cfa8', stroke: '#8d845f', 'stroke-width': 0.6, 'vector-effect': 'non-scaling-stroke' }, svg);
  }

  drawWorld($('world'), worldProjection);
  const pinMark = el('g', {}, $('world'));

  // The tip of the marker sits on the chosen point. It only bounces when newly dropped.
  const PIN_PATH = 'M0 0C-3-8-12-13-12-22A12 12 0 1 1 12-22C12-13 3-8 0 0Z';
  function renderPin(dropped) {
    pinMark.replaceChildren();
    $('confirm').disabled = !pin;
    if (!pin) return;
    const [x, y] = worldProjection(pin);
    const px = worldMap.unitsPerPixel();
    const placed = el('g', { transform: `translate(${x} ${y}) scale(${px})`, 'pointer-events': 'none' }, pinMark);
    const marker = el('g', dropped === true ? { class: 'drop' } : {}, placed);
    el('path', { d: PIN_PATH, fill: '#d9582f', stroke: '#fff', 'stroke-width': 2.5 }, marker);
    el('circle', { cx: 0, cy: -22, r: 4.5, fill: '#fff' }, marker);
  }
  worldMap.onChange(() => renderPin());

  dragging($('world'), () => ({
    move: panning(worldMap),
    click(e) {
      if (phase !== 'pin') return;
      const p = worldMap.point(e);
      const lonLat = worldProjection.invert([p.x, p.y]);
      if (!lonLat || !lonLat.every(Number.isFinite)) return;
      // Reject clicks outside the globe: they do not project back to the same spot.
      const back = worldProjection(lonLat);
      if (Math.abs(lonLat[0]) > 180 || Math.abs(lonLat[1]) > 90 || Math.hypot(back[0] - p.x, back[1] - p.y) > 0.5) return;
      pin = lonLat;
      renderPin(true);
    },
  }));

  // Locks the shape. A time-out may submit an empty board, which scores 0 for shape.
  function submitShape(timedOut) {
    if (phase !== 'build') return;
    stopTimer();
    secondsLeft = timedOut ? 0 : Math.max(0, (endsAt - performance.now()) / 1000);
    // Copies, so a drag still in progress cannot change the submitted shape.
    pieces = pieces.map((p) => Object.freeze({ ...p }));
    selected = null;
    $('pin-country').textContent = OW_COUNTRIES[round].name;
    $('lock-note').textContent = timedOut ? "Time's up! Your shape is locked." : 'Your shape is locked.';
    show('pin');
    drawMine();
    worldMap.reset();
    renderPin();
  }

  // A small picture of the locked shape, to keep it in view while pinning.
  function drawMine() {
    const svg = $('mine-art');
    svg.replaceChildren();
    $('mine').hidden = !pieces.length;
    if (!pieces.length) return;
    const points = pieces.flatMap((p) => S.placePiece(animalById.get(p.id), p));
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
    const margin = Math.max(width, height) * 0.05;
    svg.setAttribute('viewBox', `${left - margin} ${top - margin} ${width + 2 * margin} ${height + 2 * margin}`);
    for (const piece of pieces) drawPiece(animalById.get(piece.id), svg, { transform: transformOf(piece) });
  }

  $('submit').addEventListener('click', () => { if (pieces.length) submitShape(false); });

  // ---- Reveal ----

  function drawOverlay(country, result) {
    const svg = $('overlay');
    svg.replaceChildren();
    const projection = S.countryProjection(geo, country.geometry)
      .fitExtent([[150, 110], [650, 490]], country.geometry)
      .clipAngle(100);
    const path = geo.geoPath(projection);
    el('path', { d: path(land), fill: '#d8cfa8', stroke: '#8d845f' }, svg);
    // A pale halo under the red line keeps it readable on top of the animals.
    const outlineReal = () => {
      for (const [stroke, width] of [['#fff', 6], ['#c21f1f', 3]]) {
        el('path', { class: 'real-line', d: path(country.geometry), fill: 'none', stroke, 'stroke-width': width, 'stroke-linejoin': 'round' }, svg);
      }
    };
    if (!result.player) { outlineReal(); return; }
    // Lay the player's shape on the real country: same area centre and area, rotation untouched.
    const real = S.outline([S.projectedRing(geo, country.geometry, projection)]);
    const k = real.sizeRoot / result.player.sizeRoot;
    const [px, py] = result.player.center;
    const [rx, ry] = real.center;
    const layer = el('g', { transform: `translate(${rx} ${ry}) scale(${k}) translate(${-px} ${-py})`, opacity: 0.8 }, svg);
    for (const piece of pieces) drawPiece(animalById.get(piece.id), layer, { transform: transformOf(piece) });
    outlineReal();
  }

  function drawLocator(country) {
    const svg = $('locator');
    svg.replaceChildren();
    const projection = geo.geoNaturalEarth1().fitExtent([[3, 3], [397, 207]], { type: 'Sphere' });
    drawWorld(svg, projection);
    el('path', { d: geo.geoPath(projection)(country.geometry), fill: '#c21f1f' }, svg);
    const [x, y] = projection(pin);
    el('circle', { cx: x, cy: y, r: 5, fill: '#1d3a52', stroke: '#fff', 'stroke-width': 2 }, svg);
  }

  // The round's comment fills the screen, then shrinks into its place in the sidebar
  // and the rest of the results appear.
  const SPOTLIGHT_MS = 2000;
  const LANDING_MS = 600; // matches the transition in style.css

  function spotlight(line) {
    const screen = $('reveal');
    const home = $('verdict');
    const overlay = $('spotlight');
    const flyer = $('spotlight-line');
    screen.classList.add('spotlit');
    screen.inert = true; // nothing underneath can be used until the comment has landed
    home.classList.add('away');
    screen.querySelector('aside').scrollTop = 0;
    overlay.classList.remove('landing');
    overlay.hidden = false;
    flyer.textContent = line;
    // The flying copy has the sidebar text's own box, so the lines wrap the same way and
    // it only has to be moved and scaled.
    const box = home.getBoundingClientRect();
    const words = document.createRange();
    words.selectNodeContents(home);
    const scale = Math.max(1, Math.min(
      72 / parseFloat(getComputedStyle(home).fontSize),
      (window.innerWidth * 0.86) / words.getBoundingClientRect().width,
      (window.innerHeight * 0.6) / box.height,
    ));
    const dx = window.innerWidth / 2 - (box.x + box.width / 2);
    const dy = window.innerHeight / 2 - (box.y + box.height / 2);
    Object.assign(flyer.style, {
      left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`,
      transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
    });
    setTimeout(() => {
      overlay.classList.add('landing');
      flyer.style.transform = 'none';
      setTimeout(() => {
        overlay.hidden = true;
        home.classList.remove('away');
        screen.classList.remove('spotlit');
        screen.inert = false;
      }, LANDING_MS);
    }, SPOTLIGHT_MS);
  }

  $('confirm').addEventListener('click', () => {
    if (phase !== 'pin' || !pin) return;
    const country = OW_COUNTRIES[round];
    const polygons = pieces.map((p) => S.placePiece(animalById.get(p.id), p));
    const flat = S.countryProjection(geo, country.geometry).scale(1000).translate([0, 0]);
    const result = S.shapeScore(polygons, S.projectedRing(geo, country.geometry, flat));
    const km = S.distanceKm(geo, pin, country.geometry);
    const location = S.locationBonus(km);
    const time = S.timeBonus(result.score, secondsLeft);
    const verdict = OWRanks.verdictFor(result.score, results.map((r) => r.verdict));
    const outcome = { name: country.name, shape: result.score, time, location, verdict };
    results.push(outcome);
    updateHeader();
    show('reveal');
    $('reveal-country').textContent = country.name;
    $('reveal-note').textContent = country.note;
    $('verdict').textContent = verdict;
    $('shape-score').textContent = `${result.score} / 100`;
    $('time-score').textContent = `+${time}`;
    $('time-note').textContent = `${Math.round((secondsLeft / S.TUNING.roundSeconds) * 100)}% of your time was left.`;
    $('round-score').textContent = `${roundScore(outcome)}`;
    $('location-score').textContent = `+${location} / ${S.TUNING.locationMax}`;
    $('location-note').textContent = km === 0
      ? 'Your pin is inside the country.'
      : `Your pin is about ${Math.max(10, Math.round(km / 10) * 10).toLocaleString()} km away.`;
    $('next').textContent = round + 1 < OW_COUNTRIES.length ? 'Next country' : 'See final score';
    drawOverlay(country, result);
    drawLocator(country);
    spotlight(verdict);
  });

  $('next').addEventListener('click', () => {
    if (round + 1 < OW_COUNTRIES.length) {
      round++;
      startRound();
      return;
    }
    $('results').replaceChildren(...results.map((r) => {
      const row = document.createElement('tr');
      for (const value of [r.name, r.shape, `+${r.time}`, `+${r.location}`, roundScore(r)]) row.insertCell().textContent = value;
      return row;
    }));
    const total = totalScore();
    $('final').textContent = `${total} / ${S.baseTotal(results.length)}`;
    const bonus = results.reduce((sum, r) => sum + r.time + r.location, 0);
    $('bonus-line').textContent = `Includes ${bonus} bonus points, earned on top of the shape score.`;
    const rank = OWRanks.rankFor(total);
    $('rank-name').textContent = rank.name;
    $('rank-line').textContent = rank.line;
    $('ladder').replaceChildren(...[...OWRanks.RANKS].reverse().map((tier) => {
      const item = document.createElement('li');
      item.classList.toggle('mine', tier === rank);
      for (const value of [tier.name, `${tier.min}+`]) item.appendChild(document.createElement('span')).textContent = value;
      return item;
    }));
    $('round').textContent = '';
    show('summary');
  });

  $('again').addEventListener('click', () => { round = 0; results = []; startRound(); });
  window.addEventListener('resize', () => { renderHandles(); renderPin(); });
  $('start').addEventListener('click', startRound);

  show('intro');
})();
