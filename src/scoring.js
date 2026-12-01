// Pure scoring rules: shape resemblance, time bonus and location bonus. No DOM; d3-geo is
// passed in. The time bonus adds the shape score times the fraction of build time left.
//
// Shape: rasterise the union of the pieces, keep the outer outline of every separate
// group (enclosed gaps are filled), standardise to area 1 with the area centroid at the
// origin (rotation is NOT removed), then take the symmetric RMS of nearest-point
// distances between the two outlines. A perfect match scores 100. The score reaches 0 at
// `leniency` times the error of a plain circle, so a circle itself earns a little.
(function (root) {
  const TUNING = {
    grid: 160,           // raster cells along the longer side
    leniency: 1.25,      // higher is kinder; at 1.25 a circle scores 20
    roundSeconds: 60,    // time allowed to build each country
    locationMax: 10,     // bonus for a pin inside the country
    locationFadeKm: 3000, // outside the country the bonus reaches 0 at this distance
  };
  const EARTH_KM = 6371;

  function placePiece(animal, piece) {
    const cos = Math.cos(piece.angle);
    const sin = Math.sin(piece.angle);
    return animal.points.map(([x, y]) => [
      piece.x + piece.size * (x * cos - y * sin),
      piece.y + piece.size * (x * sin + y * cos),
    ]);
  }

  function outline(polygons, G = TUNING.grid) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const polygon of polygons) {
      for (const [x, y] of polygon) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    const scale = (G - 4) / Math.max(x1 - x0, y1 - y0);
    const filled = new Uint8Array(G * G);
    for (const polygon of polygons) {
      const q = polygon.map(([x, y]) => [(x - x0) * scale + 2, (y - y0) * scale + 2]);
      for (let row = 0; row < G; row++) {
        const yc = row + 0.5;
        const crossings = [];
        for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
          const a = q[i], b = q[j];
          if ((a[1] > yc) !== (b[1] > yc)) crossings.push(a[0] + ((yc - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
        crossings.sort((a, b) => a - b);
        for (let k = 0; k + 1 < crossings.length; k += 2) {
          const last = Math.min(G - 1, Math.floor(crossings[k + 1] - 0.5));
          for (let col = Math.max(0, Math.ceil(crossings[k] - 0.5)); col <= last; col++) filled[row * G + col] = 1;
        }
      }
    }
    // Everything reachable from the border is outside; enclosed gaps stay inside.
    const outside = new Uint8Array(G * G);
    const stack = [0];
    outside[0] = 1;
    const visit = (i) => { if (!outside[i] && !filled[i]) { outside[i] = 1; stack.push(i); } };
    while (stack.length) {
      const i = stack.pop();
      const col = i % G;
      if (col > 0) visit(i - 1);
      if (col < G - 1) visit(i + 1);
      if (i >= G) visit(i - G);
      if (i < G * (G - 1)) visit(i + G);
    }
    let area = 0, sumX = 0, sumY = 0;
    for (let i = 0; i < G * G; i++) {
      if (!outside[i]) { area++; sumX += (i % G) + 0.5; sumY += Math.floor(i / G) + 0.5; }
    }
    if (!area) return null;
    const cx = sumX / area, cy = sumY / area, unit = 1 / Math.sqrt(area);
    const boundary = [];
    for (let i = 0; i < G * G; i++) {
      if (!outside[i] && (outside[i - 1] || outside[i + 1] || outside[i - G] || outside[i + G])) {
        boundary.push([((i % G) + 0.5 - cx) * unit, (Math.floor(i / G) + 0.5 - cy) * unit]);
      }
    }
    return {
      boundary,
      // Area centroid and square root of area, back in the input's own units.
      center: [(cx - 2) / scale + x0, (cy - 2) / scale + y0],
      sizeRoot: Math.sqrt(area) / scale,
    };
  }

  function meanSquaredNearest(from, to) {
    let sum = 0;
    for (const [x, y] of from) {
      let best = Infinity;
      for (const [u, v] of to) {
        const d = (x - u) * (x - u) + (y - v) * (y - v);
        if (d < best) best = d;
      }
      sum += best;
    }
    return sum / from.length;
  }

  function rmsDifference(a, b) {
    return Math.sqrt((meanSquaredNearest(a.boundary, b.boundary) + meanSquaredNearest(b.boundary, a.boundary)) / 2);
  }

  const CIRCLE = Array.from({ length: 180 }, (_, i) => [Math.cos((i / 90) * Math.PI), Math.sin((i / 90) * Math.PI)]);

  // Both arguments are in flat coordinates with y pointing down (north at the top).
  function shapeScore(playerPolygons, targetRing) {
    const target = outline([targetRing]);
    const player = playerPolygons.length ? outline(playerPolygons) : null;
    if (!player) return { score: 0, error: null, player: null, target };
    const error = rmsDifference(player, target);
    const circleError = rmsDifference(outline([CIRCLE]), target);
    const score = Math.round(100 * Math.max(0, 1 - error / (TUNING.leniency * circleError)));
    return { score, error, player, target };
  }

  // The one way a round's shape is scored, used by the game and the leaderboard's check.
  function scorePieces(geo, pieces, animalById, geometry) {
    const polygons = pieces.map((p) => placePiece(animalById.get(p.id), p));
    const flat = countryProjection(geo, geometry).scale(1000).translate([0, 0]);
    return shapeScore(polygons, projectedRing(geo, geometry, flat));
  }

  function timeBonus(shape, secondsLeft) {
    return Math.round(shape * Math.min(1, Math.max(0, secondsLeft / TUNING.roundSeconds)));
  }

  // The "out of" figure counts shape points only. Time and location bonuses come on top,
  // so a total may exceed it.
  const baseTotal = (rounds) => rounds * 100;

  // Equal-area projection centred on the country, so north is up at its middle.
  function countryProjection(geo, geometry) {
    const [lon, lat] = geo.geoCentroid(geometry);
    return geo.geoAzimuthalEqualArea().rotate([-lon, -lat]);
  }

  function projectedRing(geo, geometry, projection) {
    const rings = [];
    let current;
    geo.geoPath(projection, {
      moveTo: (x, y) => { current = [[x, y]]; rings.push(current); },
      lineTo: (x, y) => current.push([x, y]),
      closePath() {},
      arc() {},
    })(geometry);
    return rings[0];
  }

  function distanceKm(geo, point, geometry) {
    if (geo.geoContains(geometry, point)) return 0;
    const ring = geometry.coordinates[0];
    let best = Infinity;
    for (let i = 1; i < ring.length; i++) {
      const steps = Math.max(1, Math.ceil(geo.geoDistance(ring[i - 1], ring[i]) / 0.004));
      const between = geo.geoInterpolate(ring[i - 1], ring[i]);
      for (let s = 0; s <= steps; s++) best = Math.min(best, geo.geoDistance(point, between(s / steps)));
    }
    return best * EARTH_KM;
  }

  function locationBonus(km) {
    if (km <= 0) return TUNING.locationMax;
    return Math.max(0, Math.floor(TUNING.locationMax * (1 - km / TUNING.locationFadeKm)));
  }

  const api = { TUNING, placePiece, outline, rmsDifference, shapeScore, scorePieces, timeBonus, baseTotal, countryProjection, projectedRing, distanceKm, locationBonus };
  root.OWScoring = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
