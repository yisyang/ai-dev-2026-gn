// Touch and mouse gestures on the two maps. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const { gestures } = require('../src/view.js');

// A stand-in SVG and view, one screen pixel per unit, that notes what is asked of them.
function setup() {
  const listeners = {};
  const svg = { addEventListener: (type, listener) => { listeners[type] = listener; }, setPointerCapture() {} };
  const log = [];
  const view = {
    unitsPerPixel: () => 1,
    point: (e) => ({ x: e.clientX, y: e.clientY }),
    panBy: (dx, dy) => log.push(['pan', dx, dy]),
    zoomBy: (factor) => log.push(['zoom', factor]),
  };
  gestures(svg, view, () => {
    log.push(['start']);
    return { move: (_, d) => log.push(['move', d.x, d.y]), end: () => log.push(['end']), click: () => log.push(['click']) };
  });
  const send = (type, pointerId, x, y, more = {}) => listeners[`pointer${type}`]({
    type: `pointer${type}`, pointerId, clientX: x, clientY: y, button: 0, isPrimary: true, pointerType: 'touch', ...more,
  });
  const names = () => log.map(([name]) => name);
  return { log, names, send };
}

test('N-001: a shaky finger tap still counts as a tap, and a drag does not', () => {
  const tap = setup();
  tap.send('down', 1, 100, 100);
  tap.send('move', 1, 108, 105);
  tap.send('up', 1, 108, 105);
  assert.deepStrictEqual(tap.names(), ['start', 'move', 'end', 'click']);
  const drag = setup();
  drag.send('down', 1, 100, 100);
  drag.send('move', 1, 140, 100);
  drag.send('move', 1, 101, 100); // coming back does not turn a drag into a tap
  drag.send('up', 1, 101, 100);
  assert.deepStrictEqual(drag.names(), ['start', 'move', 'move', 'end']);
});

test('N-001: a mouse must stay closer than a finger to count as a click', () => {
  const g = setup();
  g.send('down', 1, 0, 0, { pointerType: 'mouse' });
  g.send('move', 1, 8, 0, { pointerType: 'mouse' });
  g.send('up', 1, 8, 0, { pointerType: 'mouse' });
  assert.ok(!g.names().includes('click'));
});

test('N-001: a second finger ends the drag, then the two zoom and pan without moving or tapping', () => {
  const g = setup();
  g.send('down', 1, 100, 100);
  g.send('down', 2, 200, 100, { isPrimary: false });
  assert.deepStrictEqual(g.names(), ['start', 'end']);
  g.log.length = 0;
  g.send('move', 2, 300, 100, { isPrimary: false });
  assert.deepStrictEqual(g.log, [['pan', 50, 0], ['zoom', 2]]);
  g.log.length = 0;
  g.send('up', 2, 300, 100, { isPrimary: false });
  g.send('move', 1, 150, 150); // the finger left behind does nothing
  g.send('up', 1, 150, 150);
  assert.deepStrictEqual(g.log, []);
});

test('N-001: a touch whose end was never reported does not turn the next one into a pinch', () => {
  const g = setup();
  g.send('down', 1, 100, 100);
  g.send('down', 7, 120, 100);
  g.log.length = 0;
  g.send('move', 7, 160, 100);
  g.send('up', 7, 160, 100);
  assert.deepStrictEqual(g.names(), ['move', 'end']);
});

test('N-001: a cancelled touch ends its gesture without tapping', () => {
  const g = setup();
  g.send('down', 1, 0, 0);
  g.send('cancel', 1, 0, 0);
  assert.deepStrictEqual(g.names(), ['start', 'end']);
});
