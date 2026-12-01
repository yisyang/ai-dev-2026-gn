// Drawing shared by the game and the saved-game viewer: animal pieces, and a built shape
// laid over the real country.
(function (root) {
  const { el } = root.OWView;
  const S = root.OWScoring;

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

  // Fills an 800 by 600 drawing with the country, its real outline on top of the pieces.
  function drawComparison(svg, { geo, land, geometry, pieces, animalById }) {
    svg.replaceChildren();
    const projection = S.countryProjection(geo, geometry)
      .fitExtent([[150, 110], [650, 490]], geometry)
      .clipAngle(100);
    const path = geo.geoPath(projection);
    el('path', { d: path(land), fill: '#d8cfa8', stroke: '#8d845f' }, svg);
    // Lay the player's shape on the real country: same area centre and area, rotation untouched.
    const player = pieces.length ? S.outline(pieces.map((p) => S.placePiece(animalById.get(p.id), p))) : null;
    if (player) {
      const real = S.outline([S.projectedRing(geo, geometry, projection)]);
      const k = real.sizeRoot / player.sizeRoot;
      const [px, py] = player.center;
      const [rx, ry] = real.center;
      const layer = el('g', { transform: `translate(${rx} ${ry}) scale(${k}) translate(${-px} ${-py})`, opacity: 0.8 }, svg);
      for (const piece of pieces) drawPiece(animalById.get(piece.id), layer, { transform: transformOf(piece) });
    }
    // A pale halo under the red line keeps it readable on top of the animals.
    for (const [stroke, width] of [['#fff', 6], ['#c21f1f', 3]]) {
      el('path', { class: 'real-line', d: path(geometry), fill: 'none', stroke, 'stroke-width': width, 'stroke-linejoin': 'round' }, svg);
    }
  }

  root.OWArt = { drawPiece, transformOf, drawComparison };
})(globalThis);
