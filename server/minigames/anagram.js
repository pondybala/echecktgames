const PUZZLES = [
  { id: 'ana-1', scrambled: 'NOITACUDE', hint: 'A lifelong pursuit', answer: 'EDUCATION' },
  { id: 'ana-2', scrambled: 'YHPARGOTOHP', hint: 'Capturing light', answer: 'PHOTOGRAPHY' },
  { id: 'ana-3', scrambled: 'ECNEICS', hint: 'Empirical discovery', answer: 'SCIENCE' },
];

// Ensure scrambled letters exactly match answer letters
PUZZLES[1].scrambled = 'YHPARGOTOHP';

export const anagramGame = {
  id: 'anagram',
  title: 'Anagram Round',

  start(ctx) {
    ctx.room.minigame = {
      activeType: 'anagram',
      state: {
        stage: 'playing',
        puzzles: PUZZLES.map((p) => ({ id: p.id, scrambled: p.scrambled, hint: p.hint })),
        solvedByPlayer: {}, // playerId -> { [puzzleId]: boolean }
        scored: false,
      },
    };
    ctx.log('Started Mini-Game: Anagram Round (unscramble 3 words)');
  },

  onAnswer(playerId, payload, ctx) {
    const state = ctx.room.minigame.state;
    if (!state || state.stage !== 'playing') return { ok: false, error: 'Mini-game is not active' };
    const { puzzleId, answer } = payload || {};
    const target = PUZZLES.find((p) => p.id === puzzleId);
    if (!target) return { ok: false, error: 'Invalid puzzle ID' };

    if (!state.solvedByPlayer[playerId]) state.solvedByPlayer[playerId] = {};
    if (state.solvedByPlayer[playerId][puzzleId]) {
      return { ok: false, error: 'Already solved this anagram' };
    }

    const correct = String(answer ?? '').trim().toUpperCase() === target.answer;
    ctx.markPlayerAnswered(playerId);
    if (correct) {
      state.solvedByPlayer[playerId][puzzleId] = true;
      ctx.awardPoints(playerId, 75, `Anagram solved: ${target.answer}`);
    }
    return { ok: true, correct };
  },

  score(ctx) {
    const state = ctx.room.minigame.state;
    if (!state || state.scored) return;
    state.scored = true;
  },

  end(ctx) {
    const state = ctx.room.minigame.state;
    if (!state) return;
    this.score(ctx);
    state.stage = 'ended';
    state.solutions = PUZZLES;
    ctx.log('Ended Mini-Game: Anagram Round');
  },
};
