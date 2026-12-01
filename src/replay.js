// The evidence of how a shape was built, and the rules for replaying it. The game
// records with it and the leaderboard checks with it, so a replay gives the exact
// pieces the player ended with. No DOM.
//
// Every event has t, in whole milliseconds since the round's clock started:
//   add {id, x, y, size}          a piece is placed
//   grab {id, kind}               a drag starts; kind is move, rotate or resize
//   drag {x, y} | {angle} | {size}  where the grabbed piece is during that drag
//   release {}                    the drag ends
//   key {id, key}                 one keyboard step; the replay works out the result
//   remove {id}                   a piece is deleted
//   clear {}                      every piece is deleted
//   lock {timedOut}               the shape is submitted; nothing may follow
(function (root) {
  const LIMITS = { minSize: 40, maxSize: 1500, maxCoord: 20000, maxAngle: 1000, maxEvents: 8000 };
  const ROUND_MS = 60000;
  const SAMPLE_MS = 100; // drag positions closer together than this are merged
  const TURN = Math.PI / 36;
  const GROW = 1.05;

  // Values are rounded before the game uses them, so a replay scores the same numbers.
  const round2 = (v) => Math.round(v * 100) / 100;
  const angleOf = (v) => Math.round(v * 100000) / 100000;
  const sizeOf = (v) => round2(Math.min(LIMITS.maxSize, Math.max(LIMITS.minSize, v)));
  const coordOf = (v) => round2(Math.min(LIMITS.maxCoord, Math.max(-LIMITS.maxCoord, v)));

  const KEYS = {
    'turn-left': (p) => ({ angle: angleOf(p.angle - TURN) }),
    'turn-right': (p) => ({ angle: angleOf(p.angle + TURN) }),
    grow: (p) => ({ size: sizeOf(p.size * GROW) }),
    shrink: (p) => ({ size: sizeOf(p.size / GROW) }),
  };
  const DRAGS = { move: ['x', 'y'], rotate: ['angle'], resize: ['size'] };
  const VALID = { x: coordOf, y: coordOf, size: sizeOf, angle: (v) => (Math.abs(v) <= LIMITS.maxAngle ? angleOf(v) : NaN) };
  // A value is acceptable only if the game could have produced it.
  const produced = (name, value) => typeof value === 'number' && VALID[name](value) === value;

  const createState = () => ({ pieces: new Map(), drag: null, lastT: 0, count: 0, locked: null });

  // Applies one event. Returns null, or why the event could not have happened.
  function apply(state, event, animalIds) {
    if (!event || typeof event !== 'object') return 'not an event';
    if (state.locked) return 'event after the shape was locked';
    if (++state.count > LIMITS.maxEvents) return 'too many events';
    const { t, op } = event;
    if (!Number.isInteger(t) || t < state.lastT || t > ROUND_MS) return 'event time out of order or out of range';
    state.lastT = t;
    const piece = state.pieces.get(event.id);
    switch (op) {
      case 'add':
        if (!animalIds.has(event.id) || piece) return 'unknown or repeated animal';
        if (!['x', 'y', 'size'].every((n) => produced(n, event[n]))) return 'impossible placement';
        state.pieces.set(event.id, { id: event.id, x: event.x, y: event.y, angle: 0, size: event.size });
        return null;
      case 'grab':
        if (state.drag) return 'two drags at once';
        if (!piece || !Object.hasOwn(DRAGS, event.kind)) return 'drag of a missing piece';
        state.drag = { id: event.id, kind: event.kind };
        return null;
      case 'drag': {
        if (!state.drag) return 'movement without a drag';
        const names = DRAGS[state.drag.kind];
        if (!names.every((n) => produced(n, event[n]))) return 'impossible movement';
        for (const n of names) state.pieces.get(state.drag.id)[n] = event[n];
        return null;
      }
      case 'release':
        if (!state.drag) return 'release without a drag';
        state.drag = null;
        return null;
      case 'key':
        if (!piece || !Object.hasOwn(KEYS, event.key)) return 'key press on a missing piece';
        Object.assign(piece, KEYS[event.key](piece));
        return null;
      case 'remove':
        if (!piece) return 'removal of a missing piece';
        state.pieces.delete(event.id);
        if (state.drag?.id === event.id) state.drag = null;
        return null;
      case 'clear':
        state.pieces.clear();
        state.drag = null;
        return null;
      case 'lock':
        if (typeof event.timedOut !== 'boolean') return 'bad lock';
        if (event.timedOut !== (t === ROUND_MS)) return 'lock time does not match the clock';
        if (!event.timedOut && !state.pieces.size) return 'empty shape submitted early';
        state.drag = null;
        state.locked = { t, timedOut: event.timedOut };
        return null;
      default:
        return 'unknown event';
    }
  }

  // Records a round's evidence as it happens. Drag positions that closely follow one
  // another are merged, which keeps saved games small and replays to the same pieces.
  function createRecorder(animalIds) {
    const state = createState();
    const events = [];
    let sampledAt = 0;
    return {
      state,
      events,
      // Returns null, or why the event could not have happened. It is then left out.
      add(event) {
        const error = apply(state, event, animalIds);
        if (error) return error;
        const merge = event.op === 'drag' && events[events.length - 1]?.op === 'drag' && event.t - sampledAt < SAMPLE_MS;
        if (merge) {
          events[events.length - 1] = event;
          state.count--; // the limit counts saved events, however fast the pointer reports
        } else {
          events.push(event);
          if (event.op === 'drag') sampledAt = event.t;
        }
        return null;
      },
    };
  }

  // Order does not matter to the score, so compare pieces by animal.
  const finalPieces = (pieces) => [...pieces]
    .map(({ id, x, y, angle, size }) => ({ id, x, y, angle, size }))
    .sort((a, b) => a.id.localeCompare(b.id));

  const api = { LIMITS, ROUND_MS, SAMPLE_MS, KEYS, round2, angleOf, sizeOf, coordOf, createState, apply, createRecorder, finalPieces };
  root.OWReplay = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
