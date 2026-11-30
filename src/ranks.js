// End-of-game ranks: each total score earns an AI model name, lowest tier first.
// The order is a playful nod to how capable each system is, not a benchmark.
(function (root) {
  const RANKS = [
    { min: 0, name: 'ELIZA', line: 'And how does that coastline make you feel?' },
    { min: 100, name: 'GPT-2', line: 'Confidently inventing brand-new continents.' },
    { min: 200, name: 'GPT-3', line: 'Pretty convincing from far away.' },
    { min: 300, name: 'Claude Haiku 5.5', line: 'Quick, neat and to the point.' },
    { min: 400, name: 'Claude Sonnet 5.5', line: 'A well-rounded mapmaker.' },
    { min: 500, name: 'Claude Opus 5.5', line: 'Sharp eyes and steady paws.' },
    { min: 600, name: 'Claude Fable 5.2', line: 'Legendary. The atlas bows to you.' },
  ];

  const rankFor = (total) => RANKS.filter((rank) => total >= rank.min).pop();

  // The line shown after each round. The lowest shape scores always get SLOP, other
  // scores under PASS get a machine-learning jab, and the rest get praise.
  const LOW_SHAPE = 20;
  const PASS = 50;
  const GREAT = 75;
  const SLOP = 'Slop is generic, not wrong';
  const INSULTS = [
    'Memory that doesn’t stick. Did you even save this country?',
    'So many loose ends. Who approved this merge?',
    '“Works on my country.” It does not work on this one.',
    'Your training data clearly skipped geography.',
    'No risk of overfitting. You barely fit at all.',
    'You hallucinated that coastline with total confidence.',
    'Did your context window close halfway through the border?',
    'Gradient descent? You just descended.',
    'Your loss function is crying.',
    'That needs a few billion more parameters.',
    'A random seed would have done it differently. Please try one.',
    'Have you tried turning your temperature down?',
  ];

  // earlier: the lines already shown in this game. A jab is not repeated within one game.
  function verdictFor(shape, earlier, random = Math.random) {
    if (shape <= LOW_SHAPE) return SLOP;
    if (shape >= PASS) return shape >= GREAT ? 'Wonderful likeness!' : 'Nice shape!';
    const unused = INSULTS.filter((line) => !earlier.includes(line));
    const pool = unused.length ? unused : INSULTS;
    return pool[Math.floor(random() * pool.length)];
  }

  const api = { RANKS, rankFor, verdictFor };
  root.OWRanks = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
