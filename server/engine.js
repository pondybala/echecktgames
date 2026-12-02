import { isAnswerCorrect } from './questions.js';
import {
  createPlayerId,
  logEvent,
  popUndoSnapshot,
  pushUndoSnapshot,
} from './store.js';
import { getMiniGame } from './minigames/interface.js';

export function getNextActiveTeamIndex(room, currentIndex) {
  const total = room.teamOrder.length;
  const players = Object.values(room.players);
  for (let offset = 1; offset <= total; offset++) {
    const idx = (currentIndex + offset) % total;
    const tid = room.teamOrder[idx];
    if (players.some((p) => p.teamId === tid && p.connected)) {
      return idx;
    }
  }
  for (let offset = 1; offset <= total; offset++) {
    const idx = (currentIndex + offset) % total;
    const tid = room.teamOrder[idx];
    if (players.some((p) => p.teamId === tid)) {
      return idx;
    }
  }
  return (currentIndex + 1) % total;
}

export function pickBalancedTeamId(room) {
  const counts = Object.fromEntries(room.teamOrder.map((tid) => [tid, 0]));
  for (const p of Object.values(room.players)) {
    if (counts[p.teamId] !== undefined) counts[p.teamId]++;
  }
  let bestTeam = room.teamOrder[0];
  let bestCount = Infinity;
  for (const tid of room.teamOrder) {
    if (counts[tid] < bestCount) {
      bestCount = counts[tid];
      bestTeam = tid;
    }
  }
  return bestTeam;
}

export function joinPlayer(room, { playerId, socketId, nickname, requestedTeamId }) {
  if (playerId && room.players[playerId]) {
    const existing = room.players[playerId];
    existing.socketId = socketId;
    existing.connected = true;
    if (nickname && nickname.trim()) {
      existing.nickname = nickname.trim().slice(0, 24);
    }
    logEvent(room, `${existing.nickname} reconnected`);
    return { player: existing, reconnected: true };
  }

  const cleanName = String(nickname || '').trim().slice(0, 24);
  if (!cleanName) {
    throw new Error('Nickname is required');
  }

  const id = playerId || createPlayerId();
  const teamId =
    requestedTeamId && room.teams[requestedTeamId]
      ? requestedTeamId
      : pickBalancedTeamId(room);

  const player = {
    id,
    socketId,
    nickname: cleanName,
    teamId,
    categories: [],
    pointsEarned: 0,
    answeredCount: 0,
    connected: true,
  };

  room.players[id] = player;
  logEvent(room, `${player.nickname} joined ${room.teams[teamId].name}`);
  return { player, reconnected: false };
}

export function switchPlayerTeam(room, playerId, targetTeamId) {
  const player = room.players[playerId];
  if (!player) throw new Error('Player not found');
  if (!room.teams[targetTeamId]) throw new Error('Invalid team');
  if (room.phase !== 'lobby') throw new Error('Teams can only be changed in the lobby');
  player.teamId = targetTeamId;
  logEvent(room, `${player.nickname} switched to ${room.teams[targetTeamId].name}`);
}

export function claimCategories(room, playerId, categories) {
  const player = room.players[playerId];
  if (!player) throw new Error('Player not found');
  const valid = Array.isArray(categories)
    ? categories.filter((c) => room.categories.includes(c)).slice(0, 2)
    : [];
  if (valid.length < 1) {
    throw new Error('Select 1 or 2 categories');
  }
  player.categories = valid;
  logEvent(room, `${player.nickname} claimed ${valid.join(', ')}`);
}

export function awardPoints(room, playerId, rawDelta, reason = '') {
  const player = room.players[playerId];
  if (!player) return 0;
  const team = room.teams[player.teamId];
  if (!team) return 0;

  let actualDelta = rawDelta;
  if (rawDelta > 0) {
    const remainingCap = Math.max(0, room.maxPointsPerPlayer - player.pointsEarned);
    actualDelta = Math.min(rawDelta, remainingCap);
    player.pointsEarned += actualDelta;
  }
  team.score += actualDelta;

  if (actualDelta < rawDelta) {
    logEvent(
      room,
      `${player.nickname} hit the ${room.maxPointsPerPlayer} pt cap (+${actualDelta} pts${reason ? `: ${reason}` : ''})`
    );
  } else if (actualDelta !== 0) {
    logEvent(room, `${team.name} +${actualDelta} pts (${player.nickname}${reason ? ` - ${reason}` : ''})`);
  }
  return actualDelta;
}

export function markPlayerAnswered(room, playerId) {
  const player = room.players[playerId];
  if (!player) return;
  player.answeredCount += 1;

  const team = room.teams[player.teamId];
  if (!team || team.participationBonusAwarded) return;

  const teamMembers = Object.values(room.players).filter((p) => p.teamId === team.id);
  if (teamMembers.length > 0 && teamMembers.every((p) => p.answeredCount >= 1)) {
    team.participationBonusAwarded = true;
    team.score += room.participationBonus;
    logEvent(
      room,
      `Participation Bonus! Every member of ${team.name} answered (+${room.participationBonus} pts)`
    );
  }
}

export function startJeopardy(room) {
  pushUndoSnapshot(room, 'Start Jeopardy');
  room.phase = 'jeopardy';
  room.paused = false;
  room.jeopardy.stage = 'pick';
  room.jeopardy.activeTileId = null;
  room.jeopardy.assignedOwnerId = null;
  room.jeopardy.stealerId = null;
  room.jeopardy.lastSubmission = null;
  room.jeopardy.deadlineAt = null;
  const currentTid = room.teamOrder[room.jeopardy.pickingTeamIndex];
  const hasPlayers = Object.values(room.players).some((p) => p.teamId === currentTid);
  if (!hasPlayers) {
    room.jeopardy.pickingTeamIndex = getNextActiveTeamIndex(room, room.jeopardy.pickingTeamIndex);
  }
  logEvent(room, 'Started Jeopardy Board round');
}

export function pickJeopardyTile(room, actorId, tileId, isHost = false) {
  if (room.paused) throw new Error('Game is paused');
  if (room.phase !== 'jeopardy' || room.jeopardy.stage !== 'pick') {
    throw new Error('Cannot pick a tile right now');
  }
  const tile = room.jeopardy.tiles[tileId];
  if (!tile || tile.used) throw new Error('Tile unavailable');

  const pickingTeamId = room.teamOrder[room.jeopardy.pickingTeamIndex];
  if (!isHost) {
    const actor = room.players[actorId];
    if (!actor || actor.teamId !== pickingTeamId) {
      throw new Error(`It is ${room.teams[pickingTeamId].name}'s turn to pick`);
    }
  }

  pushUndoSnapshot(room, `Pick tile ${tile.subject} ${tile.points}`);
  tile.used = true;
  room.jeopardy.activeTileId = tileId;
  room.jeopardy.stage = 'owner_answer';
  room.jeopardy.stealerId = null;
  room.jeopardy.lastSubmission = null;

  const teamMembers = Object.values(room.players).filter((p) => p.teamId === pickingTeamId);
  const owner =
    teamMembers.find((p) => p.connected && p.categories.includes(tile.subject)) ||
    teamMembers.find((p) => p.categories.includes(tile.subject)) ||
    teamMembers.find((p) => p.connected) ||
    teamMembers[0] ||
    null;

  room.jeopardy.assignedOwnerId = owner ? owner.id : null;
  room.jeopardy.deadlineAt = room.untimed ? null : Date.now() + room.timeLimitSec * 1000;
  logEvent(
    room,
    `${room.teams[pickingTeamId].name} picked ${tile.subject} (${tile.points}). Owner: ${owner ? owner.nickname : 'Any'}`
  );
}

export function submitJeopardyAnswer(room, playerId, answer) {
  if (room.paused) throw new Error('Game is paused');
  if (room.phase !== 'jeopardy') throw new Error('Not in Jeopardy phase');
  const tile = room.jeopardy.tiles[room.jeopardy.activeTileId];
  const question = room.questionsById[room.jeopardy.activeTileId];
  if (!tile || !question) throw new Error('No active question');

  const pickingTeamId = room.teamOrder[room.jeopardy.pickingTeamIndex];
  const player = room.players[playerId];
  if (!player || player.teamId !== pickingTeamId) {
    throw new Error('Only the active team can answer');
  }

  if (room.jeopardy.stage === 'owner_answer') {
    const ownerObj = room.jeopardy.assignedOwnerId ? room.players[room.jeopardy.assignedOwnerId] : null;
    const ownerOnline = ownerObj ? ownerObj.connected : false;
    if (room.jeopardy.assignedOwnerId && ownerOnline && room.jeopardy.assignedOwnerId !== playerId) {
      throw new Error('Waiting for the category owner to answer first');
    }
    pushUndoSnapshot(room, 'Owner answer');
    markPlayerAnswered(room, playerId);
    const correct = isAnswerCorrect(question, answer);
    room.jeopardy.lastSubmission = { playerId, nickname: player.nickname, answer, correct, stage: 'owner' };

    if (correct) {
      awardPoints(room, playerId, tile.points, `${tile.subject} ${tile.points}`);
      room.jeopardy.stage = 'reveal';
      room.jeopardy.deadlineAt = null;
      room.jeopardy.pickingTeamIndex = getNextActiveTeamIndex(room, room.jeopardy.pickingTeamIndex);
    } else {
      const teammates = Object.values(room.players).filter(
        (p) => p.teamId === pickingTeamId && p.id !== playerId && p.connected
      );
      if (teammates.length > 0) {
        room.jeopardy.stage = 'steal';
        room.jeopardy.deadlineAt = room.untimed ? null : Date.now() + room.timeLimitSec * 1000;
        logEvent(room, `${player.nickname} missed! Teammate steal window open for ${Math.floor(tile.points / 2)} pts.`);
      } else {
        room.jeopardy.stage = 'reveal';
        room.jeopardy.deadlineAt = null;
        room.jeopardy.pickingTeamIndex = getNextActiveTeamIndex(room, room.jeopardy.pickingTeamIndex);
      }
    }
    return { correct, stage: room.jeopardy.stage };
  }

  if (room.jeopardy.stage === 'steal') {
    if (room.jeopardy.assignedOwnerId === playerId) {
      throw new Error('A different teammate must attempt the steal');
    }
    pushUndoSnapshot(room, 'Teammate steal');
    markPlayerAnswered(room, playerId);
    const correct = isAnswerCorrect(question, answer);
    room.jeopardy.stealerId = playerId;
    room.jeopardy.lastSubmission = { playerId, nickname: player.nickname, answer, correct, stage: 'steal' };

    if (correct) {
      awardPoints(room, playerId, Math.floor(tile.points / 2), `${tile.subject} steal`);
    } else {
      logEvent(room, `${player.nickname}'s steal attempt was incorrect.`);
    }
    room.jeopardy.stage = 'reveal';
    room.jeopardy.deadlineAt = null;
    room.jeopardy.pickingTeamIndex = getNextActiveTeamIndex(room, room.jeopardy.pickingTeamIndex);
    return { correct, stage: 'reveal' };
  }

  throw new Error('Question is not accepting answers');
}

export function nextJeopardyTurn(room) {
  if (room.phase !== 'jeopardy') return;
  room.jeopardy.activeTileId = null;
  room.jeopardy.stage = 'pick';
  room.jeopardy.assignedOwnerId = null;
  room.jeopardy.stealerId = null;
  room.jeopardy.lastSubmission = null;
  room.jeopardy.deadlineAt = null;
}

export function startEighthGraderRound(room, index = 0) {
  if (room.eighthGrader.queue.length === 0) {
    throw new Error('No 8th Grader questions available');
  }
  const idx = Math.max(0, Math.min(index, room.eighthGrader.queue.length - 1));
  pushUndoSnapshot(room, `Start 8th Grader Q${idx + 1}`);
  room.phase = 'eighth_grader';
  room.paused = false;
  room.eighthGrader.currentIndex = idx;
  room.eighthGrader.stage = 'answering';
  room.eighthGrader.privateAnswers = {};
  room.eighthGrader.peekedTeammateId = null;
  room.eighthGrader.copiedFromId = null;
  room.eighthGrader.activeSubmission = null;
  room.eighthGrader.savedByTeammateId = null;

  const currentTid = room.teamOrder[room.eighthGrader.activeTeamIndex];
  if (!Object.values(room.players).some((p) => p.teamId === currentTid)) {
    room.eighthGrader.activeTeamIndex = getNextActiveTeamIndex(room, room.eighthGrader.activeTeamIndex);
  }
  const activeTeamId = room.teamOrder[room.eighthGrader.activeTeamIndex];
  const members = Object.values(room.players).filter((p) => p.teamId === activeTeamId && p.connected);
  const pool = members.length > 0 ? members : Object.values(room.players).filter((p) => p.teamId === activeTeamId);
  const chosen = pool[idx % Math.max(1, pool.length)] || null;
  room.eighthGrader.activePlayerId = chosen ? chosen.id : null;
  room.eighthGrader.deadlineAt = room.untimed ? null : Date.now() + room.timeLimitSec * 1000;
  logEvent(
    room,
    `8th Grader Q${idx + 1}: ${room.teams[activeTeamId].name} (${chosen ? chosen.nickname : 'Any'} in the hot seat)`
  );
}

export function submitPrivateEighthAnswer(room, playerId, answer) {
  if (room.paused) throw new Error('Game is paused');
  if (room.phase !== 'eighth_grader' || room.eighthGrader.stage !== 'answering') {
    throw new Error('Not accepting 8th Grader answers');
  }
  const activeTeamId = room.teamOrder[room.eighthGrader.activeTeamIndex];
  const player = room.players[playerId];
  if (!player || player.teamId !== activeTeamId) {
    throw new Error('Only teammates on the active team submit private answers');
  }
  if (playerId === room.eighthGrader.activePlayerId) {
    throw new Error('Active player uses final answer submission');
  }

  const qId = room.eighthGrader.queue[room.eighthGrader.currentIndex];
  const question = room.questionsById[qId];
  const correct = isAnswerCorrect(question, answer);

  room.eighthGrader.privateAnswers[playerId] = { answer: String(answer ?? '').trim(), correct };
  markPlayerAnswered(room, playerId);
}

export function useEighthPeek(room, playerId, teammateId) {
  if (room.phase !== 'eighth_grader' || room.eighthGrader.stage !== 'answering') {
    throw new Error('Cannot peek right now');
  }
  if (room.eighthGrader.activePlayerId && room.eighthGrader.activePlayerId !== playerId) {
    throw new Error('Only the hot-seat player can use Peek');
  }
  if (!room.eighthGrader.privateAnswers[teammateId]) {
    throw new Error('That teammate has not submitted a private answer yet');
  }
  room.eighthGrader.peekedTeammateId = teammateId;
  logEvent(room, `${room.players[playerId]?.nickname} used PEEK on ${room.players[teammateId]?.nickname}`);
}

export function useEighthCopy(room, playerId, teammateId) {
  const targetId = teammateId || room.eighthGrader.peekedTeammateId;
  const entry = targetId ? room.eighthGrader.privateAnswers[targetId] : null;
  if (!entry) throw new Error('Select a teammate with a submitted answer to Copy');
  room.eighthGrader.copiedFromId = targetId;
  logEvent(room, `${room.players[playerId]?.nickname} used COPY from ${room.players[targetId]?.nickname}`);
  return submitActiveEighthAnswer(room, playerId, entry.answer);
}

export function submitActiveEighthAnswer(room, playerId, answer) {
  if (room.paused) throw new Error('Game is paused');
  if (room.phase !== 'eighth_grader' || room.eighthGrader.stage !== 'answering') {
    throw new Error('Not accepting final answer');
  }
  if (room.eighthGrader.activePlayerId && room.eighthGrader.activePlayerId !== playerId) {
    throw new Error('Only the hot-seat player can submit the final answer');
  }

  pushUndoSnapshot(room, '8th Grader final answer');
  const qId = room.eighthGrader.queue[room.eighthGrader.currentIndex];
  const question = room.questionsById[qId];
  const player = room.players[playerId];
  const activeTeamId = room.teamOrder[room.eighthGrader.activeTeamIndex];
  const team = room.teams[activeTeamId];

  markPlayerAnswered(room, playerId);
  const correct = isAnswerCorrect(question, answer);
  room.eighthGrader.activeSubmission = { playerId, nickname: player?.nickname || 'Player', answer, correct };

  if (correct) {
    awardPoints(room, playerId, 300, '8th Grader');
  } else if (!team.saveUsed) {
    const saverEntry = Object.entries(room.eighthGrader.privateAnswers).find(([, v]) => v.correct);
    if (saverEntry) {
      const [saverId] = saverEntry;
      team.saveUsed = true;
      room.eighthGrader.savedByTeammateId = saverId;
      awardPoints(room, saverId, 300, '8th Grader SAVE lifeline');
      logEvent(room, `SAVED! ${room.players[saverId]?.nickname} rescued ${team.name} (+300 pts)`);
    }
  }

  room.eighthGrader.stage = 'reveal';
  room.eighthGrader.deadlineAt = null;
  room.eighthGrader.activeTeamIndex = getNextActiveTeamIndex(room, room.eighthGrader.activeTeamIndex);
  return { correct, savedBy: room.eighthGrader.savedByTeammateId };
}

function createMiniGameContext(room) {
  return {
    room,
    awardPoints: (playerId, pts, reason) => awardPoints(room, playerId, pts, reason),
    markPlayerAnswered: (playerId) => markPlayerAnswered(room, playerId),
    log: (msg) => logEvent(room, msg),
  };
}

export function startMiniGame(room, type) {
  const game = getMiniGame(type);
  if (!game) throw new Error(`Unknown mini-game: ${type}`);
  pushUndoSnapshot(room, `Start mini-game ${game.title}`);
  room.phase = 'minigame';
  room.paused = false;
  game.start(createMiniGameContext(room));
}

export function submitMiniGameAnswer(room, playerId, payload) {
  if (room.paused) throw new Error('Game is paused');
  if (room.phase !== 'minigame' || !room.minigame.activeType) {
    throw new Error('No active mini-game');
  }
  const game = getMiniGame(room.minigame.activeType);
  return game.onAnswer(playerId, payload, createMiniGameContext(room));
}

export function endMiniGame(room) {
  if (room.phase !== 'minigame' || !room.minigame.activeType) return;
  const game = getMiniGame(room.minigame.activeType);
  game.end(createMiniGameContext(room));
}

export function hostAdminAction(room, action, payload = {}) {
  switch (action) {
    case 'toggle_pause':
      room.paused = !room.paused;
      logEvent(room, room.paused ? 'Host paused the game' : 'Host resumed the game');
      break;
    case 'toggle_untimed':
      room.untimed = !room.untimed;
      if (room.untimed) {
        room.jeopardy.deadlineAt = null;
        room.eighthGrader.deadlineAt = null;
      }
      logEvent(room, room.untimed ? 'Host enabled untimed mode' : 'Host enabled timed mode');
      break;
    case 'reveal':
      pushUndoSnapshot(room, 'Host reveal');
      if (room.phase === 'jeopardy' && room.jeopardy.activeTileId) {
        room.jeopardy.stage = 'reveal';
        room.jeopardy.deadlineAt = null;
      } else if (room.phase === 'eighth_grader' && room.eighthGrader.stage === 'answering') {
        room.eighthGrader.stage = 'reveal';
        room.eighthGrader.deadlineAt = null;
      } else if (room.phase === 'minigame') {
        endMiniGame(room);
      }
      logEvent(room, 'Host revealed the answer');
      break;
    case 'skip':
      pushUndoSnapshot(room, 'Host skip');
      if (room.phase === 'jeopardy') {
        nextJeopardyTurn(room);
        room.jeopardy.pickingTeamIndex = getNextActiveTeamIndex(room, room.jeopardy.pickingTeamIndex);
      } else if (room.phase === 'eighth_grader') {
        const nextIdx = room.eighthGrader.currentIndex + 1;
        if (nextIdx < room.eighthGrader.queue.length) {
          startEighthGraderRound(room, nextIdx);
        } else {
          room.phase = 'finished';
        }
      } else if (room.phase === 'minigame') {
        endMiniGame(room);
      }
      logEvent(room, 'Host skipped current turn');
      break;
    case 'adjust_points': {
      const { teamId, delta, reason } = payload;
      const team = room.teams[teamId];
      if (!team) throw new Error('Invalid team');
      pushUndoSnapshot(room, `Adjust ${team.name} ${delta}`);
      team.score += Number(delta) || 0;
      logEvent(room, `Host adjusted ${team.name} by ${delta >= 0 ? '+' : ''}${delta} pts${reason ? ` (${reason})` : ''}`);
      break;
    }
    case 'undo': {
      const label = popUndoSnapshot(room);
      if (!label) throw new Error('Nothing to undo');
      logEvent(room, `Host undid: ${label}`);
      break;
    }
    case 'finish_game':
      pushUndoSnapshot(room, 'Finish game');
      room.phase = 'finished';
      logEvent(room, 'Host ended the game!');
      break;
    default:
      throw new Error(`Unknown admin action: ${action}`);
  }
}
