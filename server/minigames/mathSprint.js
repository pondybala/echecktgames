const PROMPTS = [
  { id: 'ms-1', prompt: '17 + 28', answer: '45' },
  { id: 'ms-2', prompt: '12 × 9', answer: '108' },
  { id: 'ms-3', prompt: '144 ÷ 12', answer: '12' },
  { id: 'ms-4', prompt: '25 × 4 + 19', answer: '119' },
  { id: 'ms-5', prompt: '81 - 37', answer: '44' },
];

export const mathSprintGame = {
  id: 'math_sprint',
  title: 'Math Sprint',

  start(ctx) {
    ctx.room.minigame = {
      activeType: 'math_sprint',
      state: {
        stage: 'playing',
        prompts: PROMPTS.map((p) => ({ id: p.id, prompt: p.prompt })),
        answersByPlayer: {}, // playerId -> { [promptId]: { answer, correct } }
        correctCounts: {},
        scored: false,
      },
    };
    ctx.log('Started Mini-Game: Math Sprint (5 rapid mental math problems)');
  },

  onAnswer(playerId, payload, ctx) {
    const state = ctx.room.minigame.state;
    if (!state || state.stage !== 'playing') return { ok: false, error: 'Mini-game is not active' };
    const { promptId, answer } = payload || {};
    const target = PROMPTS.find((p) => p.id === promptId);
    if (!target) return { ok: false, error: 'Invalid prompt ID' };

    if (!state.answersByPlayer[playerId]) {
      state.answersByPlayer[playerId] = {};
    }
    if (state.answersByPlayer[playerId][promptId]) {
      return { ok: false, error: 'Already answered this prompt' };
    }

    const correct = String(answer ?? '').trim() === target.answer;
    state.answersByPlayer[playerId][promptId] = { answer: String(answer ?? '').trim(), correct };
    ctx.markPlayerAnswered(playerId);

    if (correct) {
      state.correctCounts[playerId] = (state.correctCounts[playerId] || 0) + 1;
      ctx.awardPoints(playerId, 40, 'Math Sprint correct');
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
    state.solutions = PROMPTS;
    ctx.log('Ended Mini-Game: Math Sprint');
  },
};
