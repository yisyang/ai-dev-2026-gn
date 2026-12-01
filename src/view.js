// Pan and zoom for an SVG, done by moving its viewBox, with mouse and touch gestures.
// Also holds small SVG helpers.
(function (root) {
  const NS = 'http://www.w3.org/2000/svg';

  function el(tag, attributes = {}, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (parent) parent.appendChild(node);
    return node;
  }

  // home: the {x, y, width, height} area that must fit at zoom 1, or a function giving
  // it, read at each reset.
  function zoomable(svg, home, { minZoom, maxZoom }) {
    let cx, cy, zoom, area;
    const listeners = [];

    function apply() {
      const w = area.width / zoom;
      const h = area.height / zoom;
      svg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
      listeners.forEach((listener) => listener());
    }

    function point(event) {
      return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    }

    // Keeps the anchor point fixed on screen while zooming.
    function zoomBy(factor, anchor) {
      const next = Math.min(maxZoom, Math.max(minZoom, zoom * factor));
      if (anchor) {
        cx = anchor.x + ((cx - anchor.x) * zoom) / next;
        cy = anchor.y + ((cy - anchor.y) * zoom) / next;
      }
      zoom = next;
      apply();
    }

    function reset() {
      area = typeof home === 'function' ? home() : home;
      cx = area.x + area.width / 2;
      cy = area.y + area.height / 2;
      zoom = 1;
      apply();
    }

    svg.addEventListener('wheel', (event) => {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), point(event));
    }, { passive: false });

    reset();
    return {
      point,
      zoomBy,
      reset,
      panBy(dx, dy) { cx -= dx; cy -= dy; apply(); },
      center: () => ({ x: cx, y: cy }),
      visibleSize: () => Math.min(area.width, area.height) / zoom,
      unitsPerPixel: () => 1 / (svg.getScreenCTM()?.a || 1),
      onChange(listener) { listeners.push(listener); },
    };
  }

  // How far a pointer may stray and still count as a click or tap, in screen pixels.
  const TAP_SLOP = { mouse: 5, pen: 8, touch: 12 };

  // One gesture handler for a zoomable SVG. start(event) says what the first pointer
  // does: {move(event, delta), end(), click(event)}, each optional. A second finger
  // ends that, and the two fingers then pinch to zoom and pan the view.
  function gestures(svg, view, start) {
    const held = new Map(); // pointer id -> where it is on screen
    let single = null;      // {id, gesture, from, slid}

    function endSingle() {
      const done = single;
      single = null;
      done?.gesture.end?.();
      return done;
    }

    const middle = (a, b) => ({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
    const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    function pinch(id, now) {
      const [, other] = [...held].find(([key]) => key !== id);
      const was = held.get(id);
      held.set(id, now);
      const from = middle(was, other);
      const to = middle(now, other);
      const scale = view.unitsPerPixel();
      view.panBy((to.clientX - from.clientX) * scale, (to.clientY - from.clientY) * scale);
      if (gap(was, other) > 0 && gap(now, other) > 0) view.zoomBy(gap(now, other) / gap(was, other), view.point(to));
    }

    svg.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      // A primary pointer means no other finger is down, so anything still held was lost.
      if (event.isPrimary) { endSingle(); held.clear(); }
      if (held.size >= 2) return;
      held.set(event.pointerId, { x: event.clientX, y: event.clientY });
      svg.setPointerCapture(event.pointerId);
      if (held.size === 2) endSingle();
      else if (event.isPrimary) {
        single = { id: event.pointerId, gesture: start(event), from: held.get(event.pointerId), slid: false };
      }
    });

    svg.addEventListener('pointermove', (event) => {
      const last = held.get(event.pointerId);
      if (!last) return;
      const now = { x: event.clientX, y: event.clientY };
      if (held.size === 2) { pinch(event.pointerId, now); return; }
      held.set(event.pointerId, now);
      if (single?.id !== event.pointerId) return;
      if (gap(now, single.from) > (TAP_SLOP[event.pointerType] ?? TAP_SLOP.mouse)) single.slid = true;
      single.gesture.move?.(event, { x: now.x - last.x, y: now.y - last.y });
    });

    function lift(event) {
      if (!held.delete(event.pointerId) || single?.id !== event.pointerId) return;
      const done = endSingle();
      if (event.type === 'pointerup' && !done.slid) done.gesture.click?.(event);
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) svg.addEventListener(type, lift);
  }

  const api = { el, zoomable, gestures };
  root.OWView = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
