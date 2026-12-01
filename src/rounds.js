// Which countries a game asks for. Round 1 is always the US, the only easy country; the
// rest are drawn at random, without repeats, for each new game. No DOM.
(function (root) {
  // The difficulty of each round, in order.
  const PLAN = ['Easy', 'Medium', 'Medium', 'Medium', 'Hard'];

  // countries is the whole pool; random is Math.random or a stand-in.
  function pickRounds(countries, random = Math.random) {
    const left = [...countries];
    return PLAN.map((difficulty) => {
      const choices = left.filter((c) => c.difficulty === difficulty);
      const pick = choices[Math.floor(random() * choices.length)];
      left.splice(left.indexOf(pick), 1);
      return pick;
    });
  }

  // Whether a game could have asked for these countries. Used to check saved games.
  const isLineUp = (picked) => picked.length === PLAN.length
    && picked.every((c, i) => c?.difficulty === PLAN[i])
    && new Set(picked).size === picked.length;

  const api = { PLAN, pickRounds, isLineUp };
  root.OWRounds = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
