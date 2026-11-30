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

  const api = { RANKS, rankFor };
  root.OWRanks = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
