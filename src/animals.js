// The ten animal pieces, drawn in a children's picture-book style.
// Each has one closed silhouette (`path`) that is both what the player sees and what
// gets scored. `details` are decorations kept inside it; they never count.
// Silhouettes may only use absolute M, L, C, Q and Z commands (see flatten).
(function (root) {
  const INK = '#4a3f55';
  const circle = (cx, cy, r, fill, extra) => ['circle', { cx, cy, r, fill, ...extra }];
  const shape = (d, fill, extra) => ['path', { d, fill, ...extra }];
  const line = (d, stroke = INK, width = 1.6) => ['path', {
    d, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  }];
  const eye = (x, y) => [circle(x, y, 3.4, INK), circle(x - 1.1, y - 1.2, 1.2, '#fff')];
  const cheek = (x, y) => circle(x, y, 3.8, '#ff8fa8', { 'fill-opacity': 0.5 });

  const ART = [
    {
      name: 'Fish', fill: '#ffc6ad', ink: '#d97f63',
      path: 'M4 52 C4 32 26 20 46 20 C62 20 72 30 79 41 C84 36 90 27 98 26 C104 27 98 40 96 50 C98 60 104 73 98 74 C90 73 84 64 79 59 C72 70 62 80 46 80 C26 80 4 72 4 52 Z',
      details: [shape('M46 54 Q64 46 64 64 Q52 68 46 54 Z', '#ffa98a'), line('M37 33 Q47 50 37 67', '#d97f63'),
        ...eye(23, 43), cheek(25, 56), line('M8 57 Q13 63 20 60')],
    },
    {
      name: 'Whale', fill: '#bfdff8', ink: '#6c9fc9',
      path: 'M6 56 C6 34 26 22 48 24 C66 26 74 44 86 46 C92 46 92 36 88 28 C80 28 74 22 76 14 C84 12 90 16 93 22 C96 14 104 10 112 12 C113 22 106 28 98 28 C103 42 102 58 90 68 C78 78 62 80 46 80 C22 80 6 72 6 56 Z',
      details: [shape('M13 66 Q40 80 68 72 Q46 80 30 76 Q18 73 13 66 Z', '#eef8ff'), shape('M48 56 Q64 54 66 68 Q52 70 48 56 Z', '#9ccbee'),
        ...eye(25, 49), cheek(27, 60), line('M10 61 Q16 68 25 67')],
    },
    {
      name: 'Snake', fill: '#c9ecb8', ink: '#78ab68',
      path: 'M4 28 C4 16 16 10 26 14 C38 20 40 40 52 42 C62 43 64 20 78 13 C90 8 102 12 112 14 C104 20 92 20 86 24 C74 32 72 62 52 62 C32 62 30 38 20 38 C10 40 4 36 4 28 Z',
      details: [circle(33, 31, 3.4, '#a5da91'), circle(48, 52, 4.6, '#a5da91'), circle(66, 41, 4, '#a5da91'), circle(80, 20, 3.2, '#a5da91'),
        ...eye(15, 23), cheek(18, 31), line('M7 31 Q10 35 14 33')],
    },
    {
      name: 'Giraffe', fill: '#ffe7a8', ink: '#d1a84a',
      path: 'M56 14 C54 8 55 3 59 3 C63 3 63 7 62 10 C64 9 66 9 68 9 C68 4 71 2 74 4 C76 6 75 9 74 11 C80 12 89 15 88 21 C87 28 78 28 70 26 C66 36 64 52 68 62 C71 70 69 80 69 94 C69 100 59 100 59 94 L59 76 C52 72 42 72 36 74 L36 94 C36 100 26 100 26 94 L26 68 C22 70 20 76 17 80 C13 80 14 72 18 64 C24 50 36 48 48 49 C52 38 52 24 56 14 Z',
      details: [circle(59, 31, 3.6, '#f3c668'), circle(59, 45, 4.2, '#f3c668'), circle(36, 60, 5.4, '#f3c668'), circle(50, 63, 4, '#f3c668'), circle(62, 65, 3.4, '#f3c668'),
        ...eye(69, 17), cheek(73, 22), circle(84, 18, 1.2, INK), line('M79 23 Q82 25 85 22')],
    },
    {
      name: 'Elephant', fill: '#dccff4', ink: '#9886c4',
      path: 'M30 26 C40 14 64 14 78 24 C90 22 102 34 100 52 C100 58 104 62 106 68 C102 70 98 66 96 62 C95 68 94 80 94 86 C94 92 78 92 78 86 L78 74 C72 76 66 76 60 74 L60 86 C60 92 44 92 44 86 L44 70 C38 68 34 66 30 62 C26 68 24 77 16 80 C6 84 4 72 10 70 C13 69 14 72 16 71 C18 66 16 60 16 50 C16 40 20 32 30 26 Z',
      details: [shape('M47 29 C63 24 72 40 65 54 C58 65 44 58 44 46 C43 38 44 31 47 29 Z', '#c6b4ec'),
        shape('M51 36 C60 34 65 43 60 51 C56 57 49 52 49 45 Z', '#f6cfe0'),
        ...eye(28, 41), cheek(30, 53), line('M19 62 L24 63'), line('M17 68 L22 70')],
    },
    {
      name: 'Cat', fill: '#f9cbe0', ink: '#cf83a8',
      path: 'M30 96 C24 96 23 90 26 84 C22 70 28 56 38 48 C30 40 28 30 31 22 C32 16 32 8 35 6 C39 6 44 14 48 17 C52 16 56 16 60 17 C64 14 69 6 73 6 C76 8 76 16 77 22 C80 30 78 40 70 48 C78 56 82 68 80 82 C86 86 92 82 92 74 C92 66 104 66 103 76 C102 90 90 98 76 94 C74 96 70 96 66 96 Z',
      details: [shape('M36 11 L43 18 L35 22 Z', '#ffa9c8'), shape('M72 11 L73 22 L65 18 Z', '#ffa9c8'),
        shape('M40 78 C40 56 68 56 68 78 C68 98 40 98 40 78 Z', '#fde8f1'),
        ...eye(45, 30), ...eye(63, 30), cheek(39, 39), cheek(69, 39), shape('M51 36 L57 36 L54 40 Z', '#e0668f'),
        line('M49 42 Q51.5 45 54 40.5 Q56.5 45 59 42'), line('M33 34 L42 36', INK, 0.9), line('M75 34 L66 36', INK, 0.9)],
    },
    {
      name: 'Dog', fill: '#efd6b8', ink: '#b99069',
      path: 'M4 36 C4 30 10 27 18 27 C18 18 24 10 32 12 C39 14 40 25 40 36 C50 41 66 41 76 38 C80 32 83 20 91 18 C98 20 93 32 86 42 C89 52 88 62 87 70 L87 87 C87 94 74 94 74 87 L74 70 C64 66 52 66 42 68 L42 87 C42 94 29 94 29 87 L29 64 C26 58 25 53 24 50 C14 50 4 46 4 36 Z',
      details: [circle(63, 52, 8, '#dcb48c'), shape('M29 18 C37 15 41 30 36 40 C29 44 24 30 29 18 Z', '#cd9f76'),
        ...eye(20, 34), circle(8, 35, 3.2, INK), cheek(23, 43), shape('M13 44 Q15 52 20 45 Z', '#ff9bb0'), line('M9 41 Q15 47 22 43')],
    },
    {
      name: 'Bird', fill: '#ffbfbf', ink: '#d77f86',
      path: 'M6 42 C10 40 14 39 18 37 C19 27 27 22 35 22 C45 22 50 31 50 40 C56 34 60 16 74 10 C82 9 82 20 76 30 C72 38 70 43 70 48 C80 52 92 58 104 66 C102 74 88 72 78 70 C72 76 62 79 54 78 L54 88 C60 89 61 95 54 95 L44 95 C40 95 40 90 44 89 L44 77 C28 74 18 62 18 47 C14 46 10 44 6 42 Z',
      details: [shape('M6 42 L18 37 L18 47 Z', '#ffd27f'), shape('M40 51 C56 43 71 55 77 66 C62 73 45 68 40 51 Z', '#ff9fa6'),
        line('M52 56 Q60 62 68 64', '#d77f86'), ...eye(31, 35), cheek(31, 47)],
    },
    {
      name: 'Turtle', fill: '#d3efc9', ink: '#6faa8e',
      path: 'M6 52 C6 42 14 39 22 44 C24 28 38 18 54 18 C70 18 82 30 82 46 C88 46 96 50 100 56 C94 60 88 58 82 58 C84 62 86 66 86 72 C86 79 72 79 72 72 L70 65 C60 68 46 68 36 65 L34 72 C34 79 20 79 20 72 C20 66 22 62 24 60 C14 64 6 60 6 52 Z',
      details: [shape('M26 57 C26 35 40 22 54 22 C68 22 78 36 78 57 C62 63 42 63 26 57 Z', '#9fdcc8', { stroke: '#6faa8e', 'stroke-width': 1.4 }),
        circle(52, 37, 7, '#c2ecde'), circle(38, 49, 5, '#c2ecde'), circle(66, 49, 5, '#c2ecde'), circle(52, 53, 4.4, '#c2ecde'),
        ...eye(14, 49), cheek(18, 56), line('M8 55 Q10 59 14 58')],
    },
    {
      name: 'Rabbit', fill: '#e1e6f2', ink: '#919cbc',
      path: 'M24 44 C16 32 14 6 24 4 C32 4 36 20 36 36 C38 35 40 35 41 36 C38 20 40 2 48 2 C57 3 54 26 47 40 C50 42 52 46 52 50 C70 46 90 56 92 70 C100 66 108 74 102 82 C98 86 94 84 91 83 C92 88 92 92 90 94 C80 98 56 96 44 96 C36 96 34 90 38 86 C36 78 32 70 26 68 C14 68 10 58 12 52 C14 46 18 44 24 44 Z',
      details: [shape('M23 10 C29 13 32 26 32 37 C25 31 21 17 23 10 Z', '#ffc3d6'), shape('M47 8 C51 16 48 28 44 37 C42 25 43 12 47 8 Z', '#ffc3d6'),
        line('M62 93 C57 74 75 63 87 74', '#919cbc'), circle(97, 76, 5, '#fff'),
        ...eye(25, 54), circle(14, 55, 2.2, '#e0668f'), cheek(26, 63), line('M15 59 Q18 63 22 61')],
    },
  ];

  // Turns a silhouette into the polygon used for scoring.
  function flatten(d, steps = 8) {
    const points = [];
    let current = [0, 0];
    for (const [, command, body] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
      const n = body.trim() ? body.trim().split(/[\s,]+/).map(Number) : [];
      if (command === 'M' || command === 'L') {
        current = [n[0], n[1]];
        points.push(current);
      } else if (command !== 'Z') {
        const controls = [current];
        for (let i = 0; i < n.length; i += 2) controls.push([n[i], n[i + 1]]);
        for (let s = 1; s <= steps; s++) {
          // de Casteljau: works for both quadratic and cubic curves.
          let level = controls;
          while (level.length > 1) {
            level = level.slice(1).map((p, i) => [
              level[i][0] + (p[0] - level[i][0]) * (s / steps),
              level[i][1] + (p[1] - level[i][1]) * (s / steps),
            ]);
          }
          points.push(level[0]);
        }
        current = [n[n.length - 2], n[n.length - 1]];
      }
    }
    return points;
  }

  // Each animal is centred on its bounding box and scaled so its longest side is 1.
  const animals = ART.map((art) => {
    const raw = flatten(art.path);
    const xs = raw.map((p) => p[0]);
    const ys = raw.map((p) => p[1]);
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const side = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return {
      ...art,
      id: art.name.toLowerCase(),
      points: raw.map(([x, y]) => [(x - midX) / side, (y - midY) / side]),
      // Maps the artwork's coordinates onto the same space as `points`.
      artTransform: `scale(${1 / side}) translate(${-midX} ${-midY})`,
    };
  });

  root.OW_ANIMALS = animals;
  if (typeof module !== 'undefined') module.exports = animals;
})(globalThis);
