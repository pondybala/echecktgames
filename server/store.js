import crypto from 'node:crypto';
import { buildJeopardyBoard, getCategories } from './questions.js';

const rooms = new Map();

const DEFAULT_TEAM_NAMES = ['Team Alpha', 'Team Bravo', 'Team Charlie', 'Team Delta', 'Team Echo'];
const TEAM_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#9333ea'];

/**
 * Generates a 4-character room code avoiding ambiguous characters.
 * @returns {string}
 */
export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

/**
 * Creates a new in-memory trivia room.
 */
export function createRoom({
  roomCode = generateRoomCode(),
  hostSocketId = null,
  questions = [],
  teamCount = 4,
  untimed = false,
  maxPointsPerPlayer = Number(process.env.MAX_POINTS_PER_PLAYER || 600),
  participationBonus = Number(process.env.PARTICIPATION_BONUS || 200),
  timeLimitSec = Number(process.env.DEFAULT_TIME_LIMIT_SEC || 30),
}) {
  const count = Math.min(5, Math.max(2, Number(teamCount) || 4));
  const teams = {};
  for (let i = 0; i < count; i++) {
    const id = `team-${i + 1}`;
    teams[id] = {
      id,
      name: DEFAULT_TEAM_NAMES[i],
      color: TEAM_COLORS[i],
      score: 0,
      participationBonusAwarded: false,
      saveUsed: false,
    };
  }

  const board = buildJeopardyBoard(questions);
  const categories = getCategories(questions);
  const explicit8 = questions.filter((q) => q.type === 'eighth_grader');
  const eighthGraderPool =
    explicit8.length > 0 ? explicit8 : questions.filter((q) => q.grade_tier === 8);

  const room = {
    roomCode,
    hostSocketId,
    phase: 'lobby', // 'lobby' | 'jeopardy' | 'eighth_grader' | 'minigame' | 'finished'
    paused: false,
    untimed: Boolean(untimed),
    timeLimitSec,
    maxPointsPerPlayer,
    participationBonus,
    categories,
    questionsById: Object.fromEntries(questions.map((q) => [q.id, q])),
    teams,
    teamOrder: Object.keys(teams),
    players: {}, // playerId -> { id, socketId, nickname, teamId, categories: string[], pointsEarned: number, answeredCount: number, connected: boolean }
    jeopardy: {
      ...board,
      pickingTeamIndex: 0,
      activeTileId: null,
      stage: 'pick', // 'pick' | 'owner_answer' | 'steal' | 'reveal'
      assignedOwnerId: null,
      stealerId: null,
      lastSubmission: null,
      deadlineAt: null,
    },
    eighthGrader: {
      queue: eighthGraderPool.map((q) => q.id),
      currentIndex: -1,
      activeTeamIndex: 0,
      activePlayerId: null,
      stage: 'idle', // 'idle' | 'answering' | 'reveal'
      privateAnswers: {}, // playerId -> { answer, correct }
      peekedTeammateId: null,
      copiedFromId: null,
      activeSubmission: null,
      savedByTeammateId: null,
      deadlineAt: null,
    },
    minigame: {
      activeType: null, // 'math_sprint' | 'anagram' | 'emoji_guess'
      state: null,
    },
    eventLog: [],
    undoStack: [],
  };

  rooms.set(roomCode, room);
  return room;
}

export function getRoom(roomCode) {
  if (!roomCode) return null;
  return rooms.get(String(roomCode).trim().toUpperCase()) || null;
}

export function deleteRoom(roomCode) {
  rooms.delete(String(roomCode).trim().toUpperCase());
}

export function listRooms() {
  return Array.from(rooms.values());
}

export function createPlayerId() {
  return crypto.randomUUID();
}

/**
 * Saves a deep JSON snapshot onto the room's undo stack.
 */
export function pushUndoSnapshot(room, label = 'Action') {
  const snapshot = {
    label,
    phase: room.phase,
    paused: room.paused,
    teams: structuredClone(room.teams),
    players: structuredClone(room.players),
    jeopardy: structuredClone(room.jeopardy),
    eighthGrader: structuredClone(room.eighthGrader),
    minigame: structuredClone(room.minigame),
  };
  room.undoStack.push(snapshot);
  if (room.undoStack.length > 30) {
    room.undoStack.shift();
  }
}

/**
 * Restores the most recent snapshot from the undo stack.
 */
export function popUndoSnapshot(room) {
  const snapshot = room.undoStack.pop();
  if (!snapshot) return null;
  room.phase = snapshot.phase;
  room.paused = snapshot.paused;
  room.teams = snapshot.teams;
  room.players = snapshot.players;
  room.jeopardy = snapshot.jeopardy;
  room.eighthGrader = snapshot.eighthGrader;
  room.minigame = snapshot.minigame;
  return snapshot.label;
}

/**
 * Appends a short event log entry for the host screen & live announcements.
 */
export function logEvent(room, message) {
  room.eventLog.unshift({
    id: crypto.randomUUID().slice(0, 8),
    ts: Date.now(),
    message,
  });
  if (room.eventLog.length > 25) {
    room.eventLog.length = 25;
  }
}

/**
 * Produces a client-safe state projection (hiding unrevealed answers & private teammate answers).
 */
export function serializeRoomForClient(room, viewerPlayerId = null, isHost = false) {
  const activeJeopardyQ =
    room.jeopardy.activeTileId && room.questionsById[room.jeopardy.activeTileId]
      ? room.questionsById[room.jeopardy.activeTileId]
      : null;

  const isJeopardyRevealed = room.jeopardy.stage === 'reveal';
  const activeJeopardyPublic = activeJeopardyQ
    ? {
        id: activeJeopardyQ.id,
        subject: activeJeopardyQ.subject,
        topic: activeJeopardyQ.topic,
        grade_tier: activeJeopardyQ.grade_tier,
        standard_ref: activeJeopardyQ.standard_ref,
        type: activeJeopardyQ.type,
        question: activeJeopardyQ.question,
        choices: activeJeopardyQ.choices,
        points: room.jeopardy.tiles[activeJeopardyQ.id]?.points || 100,
        ...(isJeopardyRevealed || isHost
          ? {
              answer: activeJeopardyQ.answer,
              explanation: activeJeopardyQ.explanation,
            }
          : {}),
      }
    : null;

  const current8QId = room.eighthGrader.queue[room.eighthGrader.currentIndex];
  const current8Q = current8QId ? room.questionsById[current8QId] : null;
  const is8Revealed = room.eighthGrader.stage === 'reveal';

  const privateAnswersView = {};
  for (const [pid, entry] of Object.entries(room.eighthGrader.privateAnswers)) {
    const canSee =
      isHost ||
      is8Revealed ||
      pid === viewerPlayerId ||
      (viewerPlayerId === room.eighthGrader.activePlayerId &&
        pid === room.eighthGrader.peekedTeammateId);
    privateAnswersView[pid] = {
      submitted: true,
      ...(canSee ? { answer: entry.answer, correct: is8Revealed || isHost ? entry.correct : undefined } : {}),
    };
  }

  const active8Public = current8Q
    ? {
        id: current8Q.id,
        subject: current8Q.subject,
        topic: current8Q.topic,
        grade_tier: current8Q.grade_tier,
        standard_ref: current8Q.standard_ref,
        type: current8Q.type,
        question: current8Q.question,
        choices: current8Q.choices,
        ...(is8Revealed || isHost
          ? {
              answer: current8Q.answer,
              explanation: current8Q.explanation,
            }
          : {}),
      }
    : null;

  return {
    roomCode: room.roomCode,
    phase: room.phase,
    paused: room.paused,
    untimed: room.untimed,
    timeLimitSec: room.timeLimitSec,
    maxPointsPerPlayer: room.maxPointsPerPlayer,
    participationBonus: room.participationBonus,
    categories: room.categories,
    teams: room.teams,
    teamOrder: room.teamOrder,
    players: room.players,
    jeopardy: {
      categories: room.jeopardy.categories,
      tiles: room.jeopardy.tiles,
      pickingTeamIndex: room.jeopardy.pickingTeamIndex,
      pickingTeamId: room.teamOrder[room.jeopardy.pickingTeamIndex],
      activeTileId: room.jeopardy.activeTileId,
      stage: room.jeopardy.stage,
      assignedOwnerId: room.jeopardy.assignedOwnerId,
      stealerId: room.jeopardy.stealerId,
      lastSubmission: room.jeopardy.lastSubmission,
      deadlineAt: room.jeopardy.deadlineAt,
      activeQuestion: activeJeopardyPublic,
    },
    eighthGrader: {
      currentIndex: room.eighthGrader.currentIndex,
      totalQuestions: room.eighthGrader.queue.length,
      activeTeamIndex: room.eighthGrader.activeTeamIndex,
      activeTeamId: room.teamOrder[room.eighthGrader.activeTeamIndex],
      activePlayerId: room.eighthGrader.activePlayerId,
      stage: room.eighthGrader.stage,
      privateAnswers: privateAnswersView,
      peekedTeammateId: room.eighthGrader.peekedTeammateId,
      copiedFromId: room.eighthGrader.copiedFromId,
      activeSubmission: room.eighthGrader.activeSubmission,
      savedByTeammateId: room.eighthGrader.savedByTeammateId,
      deadlineAt: room.eighthGrader.deadlineAt,
      activeQuestion: active8Public,
    },
    minigame: {
      activeType: room.minigame.activeType,
      state: room.minigame.state,
    },
    eventLog: room.eventLog,
    canUndo: room.undoStack.length > 0,
  };
}
