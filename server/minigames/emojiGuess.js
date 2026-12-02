const EMOJI_PUZZLES = [
  { id: 'emj-1', emojis: '🦁👑', hint: '1994 classic', answers: ['the lion king', 'lion king'] },
  { id: 'emj-2', emojis: '🌍🔥💧💨', hint: 'Ancient quartet', answers: ['earth fire water air', 'elements', 'the four elements', 'avatar'] },
  { id: 'emj-3', emojis: '⚡👓🧙‍♂️', hint: 'British fantasy', answers: ['harry potter'] },
];

export const emojiGuessGame = {
  id: 'emoji_guess',
  title: 'Emoji Guess',

  start(ctx) {
    ctx.room.minigame = {
      activeType: 'emoji_guess',
      state: {
        stage: 'playing',
        puzzles: EMOJI_PUZZLES.map((p) => ({ id: p.id, emojis: p.emojis, hint: p.hint })),
        solvedByPlayer: {},
        scored: false,
      },
    };
    ctx.log('Started Mini-Game: Emoji Guess (3 emoji clues)');
  },

  onAnswer(playerId, payload, ctx) {
    const state = ctx.room.minigame.state;
    if (!state || state.stage !== 'playing') return { ok: false, error: 'Mini-game is not active' };
    const { puzzleId, answer } = payload || {};
    const target = EMOJI_PUZZLES.find((p) => p.id === puzzleId);
    if (!target) return { ok: false, error: 'Invalid puzzle ID' };

    if (!state.solvedByPlayer[playerId]) state.solvedByPlayer[playerId] = {};
    if (state.solvedByPlayer[playerId][puzzleId]) {
      return { ok: false, error: 'Already solved this emoji clue' };
    }

    const norm = String(answer ?? '').trim().toLowerCase().replace(/[^a-z0-9 ]+/g, '');
    const correct = target.answers.includes(norm);
    ctx.markPlayerAnswered(playerId);
    if (correct) {
      state.solvedByPlayer[playerId][puzzleId] = true;
      ctx.awardPoints(playerId, 75, `Emoji Guess solved: ${target.answers[0]}`);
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
    state.solutions = EMOJI_PUZZLES.map((p) => ({ id: p.id, emojis: p.emojis, answer: p.answers[0] }));
    ctx.log('Ended Mini-Game: Emoji Guess');
  },
};
