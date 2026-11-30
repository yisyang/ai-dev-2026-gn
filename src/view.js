// Pan and zoom for an SVG, done by moving its viewBox. Also holds small SVG helpers.
(function (root) {
  const NS = 'http://www.w3.org/2000/svg';

  function el(tag, attributes = {}, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (parent) parent.appendChild(node);
    return node;
  }

  // home: the {x, y, width, height} area that must fit at zoom 1.
  function zoomable(svg, home, { minZoom, maxZoom }) {
    let cx, cy, zoom;
    const listeners = [];

    function apply() {
      const w = home.width / zoom;
      const h = home.height / zoom;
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
      cx = home.x + home.width / 2;
      cy = home.y + home.height / 2;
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
      visibleSize: () => Math.min(home.width, home.height) / zoom,
      unitsPerPixel: () => 1 / (svg.getScreenCTM()?.a || 1),
      onChange(listener) { listeners.push(listener); },
    };
  }

  root.OWView = { el, zoomable };
})(globalThis);
