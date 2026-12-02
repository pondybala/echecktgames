import { mathSprintGame } from './mathSprint.js';
import { anagramGame } from './anagram.js';
import { emojiGuessGame } from './emojiGuess.js';

/**
 * Common MiniGame Interface:
 * - id: string
 * - title: string
 * - start(ctx): initializes minigame state on ctx.room.minigame.state
 * - onAnswer(playerId, payload, ctx): processes a player's submission
 * - score(ctx): computes & awards team/player points via ctx.awardPoints(...)
 * - end(ctx): finalizes minigame state and reveals results
 */
const REGISTRY = {
  math_sprint: mathSprintGame,
  anagram: anagramGame,
  emoji_guess: emojiGuessGame,
};

export function getMiniGame(type) {
  return REGISTRY[type] || null;
}

export function listMiniGames() {
  return Object.values(REGISTRY).map((g) => ({ id: g.id, title: g.title }));
}
