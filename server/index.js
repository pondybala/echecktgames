import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import QRCode from 'qrcode';

import { loadQuestions } from './questions.js';
import {
  createRoom,
  getRoom,
  listRooms,
  serializeRoomForClient,
} from './store.js';
import {
  claimCategories,
  endMiniGame,
  hostAdminAction,
  joinPlayer,
  nextJeopardyTurn,
  pickJeopardyTile,
  startEighthGraderRound,
  startJeopardy,
  startMiniGame,
  submitActiveEighthAnswer,
  submitJeopardyAnswer,
  submitMiniGameAnswer,
  submitPrivateEighthAnswer,
  switchPlayerTeam,
  useEighthCopy,
  useEighthPeek,
} from './engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);
const defaultRootQuestions = path.join(ROOT_DIR, 'questions.json');
const QUESTIONS_PATH =
  process.env.QUESTIONS_PATH ||
  (fs.existsSync(defaultRootQuestions)
    ? defaultRootQuestions
    : path.join(ROOT_DIR, 'data', 'questions.json'));
const ENABLE_REDIS_ADAPTER = process.env.ENABLE_REDIS_ADAPTER === 'true';

const questions = loadQuestions(QUESTIONS_PATH);
console.log(`Loaded ${questions.length} questions from ${QUESTIONS_PATH}`);

const app = express();
app.use(express.json());

let redisStatus = 'disabled';

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    rooms: listRooms().length,
    questionsLoaded: questions.length,
    redis: redisStatus,
  });
});

app.get('/api/qr/:roomCode', async (req, res) => {
  const { roomCode } = req.params;
  const baseUrl = req.query.baseUrl || `${req.protocol}://${req.get('host')}`;
  const joinUrl = `${baseUrl}/?room=${encodeURIComponent(roomCode.toUpperCase())}`;
  try {
    const dataUrl = await QRCode.toDataURL(joinUrl, { width: 280, margin: 2 });
    res.json({ joinUrl, dataUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const clientDist = path.join(ROOT_DIR, 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/socket.io') || req.path.startsWith('/api') || req.path === '/health') {
      return next();
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 10000,
  pingTimeout: 20000,
});

if (ENABLE_REDIS_ADAPTER) {
  try {
    const { createAdapter } = await import('@socket.io/redis-adapter');
    const { createClient } = await import('redis');
    const pubClient = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    const subClient = pubClient.duplicate();
    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient, subClient));
    redisStatus = 'connected';
    console.log('Socket.IO Redis adapter enabled');
  } catch (err) {
    redisStatus = `error: ${err.message}`;
    console.error('Failed to initialize Redis adapter:', err);
  }
}

function broadcastRoomState(room) {
  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit('room:state', serializeRoomForClient(room, null, true));
  }
  for (const player of Object.values(room.players)) {
    if (player.socketId && player.connected) {
      io.to(player.socketId).emit('room:state', serializeRoomForClient(room, player.id, false));
    }
  }
}

io.on('connection', (socket) => {
  socket.on('host:create_room', ({ teamCount = 4, untimed = false } = {}, ack) => {
    try {
      const room = createRoom({
        hostSocketId: socket.id,
        questions,
        teamCount,
        untimed,
      });
      socket.join(room.roomCode);
      socket.data = { roomCode: room.roomCode, isHost: true };
      const state = serializeRoomForClient(room, null, true);
      if (ack) ack({ ok: true, roomCode: room.roomCode, state });
      socket.emit('room:state', state);
    } catch (err) {
      if (ack) ack({ ok: false, error: err.message });
    }
  });

  socket.on('host:reconnect_room', ({ roomCode }, ack) => {
    const room = getRoom(roomCode);
    if (!room) return ack?.({ ok: false, error: 'Room not found' });
    room.hostSocketId = socket.id;
    socket.join(room.roomCode);
    socket.data = { roomCode: room.roomCode, isHost: true };
    const state = serializeRoomForClient(room, null, true);
    ack?.({ ok: true, state });
    socket.emit('room:state', state);
  });

  socket.on('player:join', ({ roomCode, nickname, playerId, teamId }, ack) => {
    try {
      const room = getRoom(roomCode);
      if (!room) throw new Error('Room not found. Check your room code.');

      const { player, reconnected } = joinPlayer(room, {
        playerId,
        socketId: socket.id,
        nickname,
        requestedTeamId: teamId,
      });

      socket.join(room.roomCode);
      socket.data = { roomCode: room.roomCode, playerId: player.id, isHost: false };
      broadcastRoomState(room);
      ack?.({ ok: true, playerId: player.id, reconnected, roomCode: room.roomCode });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('player:switch_team', ({ teamId }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      switchPlayerTeam(room, socket.data.playerId, teamId);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('player:claim_categories', ({ categories }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      claimCategories(room, socket.data.playerId, categories);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('jeopardy:start', (_payload, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room || !socket.data?.isHost) throw new Error('Host only');
      startJeopardy(room);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('jeopardy:pick_tile', ({ tileId }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      pickJeopardyTile(room, socket.data.playerId, tileId, Boolean(socket.data.isHost));
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('jeopardy:submit_answer', ({ answer }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      const result = submitJeopardyAnswer(room, socket.data.playerId, answer);
      broadcastRoomState(room);
      ack?.({ ok: true, ...result });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('jeopardy:next_turn', (_payload, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room || !socket.data?.isHost) throw new Error('Host only');
      nextJeopardyTurn(room);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('eighth:start', ({ index = 0 } = {}, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room || !socket.data?.isHost) throw new Error('Host only');
      startEighthGraderRound(room, index);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('eighth:private_answer', ({ answer }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      submitPrivateEighthAnswer(room, socket.data.playerId, answer);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('eighth:peek', ({ teammateId }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      useEighthPeek(room, socket.data.playerId, teammateId);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('eighth:copy', ({ teammateId }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      const result = useEighthCopy(room, socket.data.playerId, teammateId);
      broadcastRoomState(room);
      ack?.({ ok: true, ...result });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('eighth:final_answer', ({ answer }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      const result = submitActiveEighthAnswer(room, socket.data.playerId, answer);
      broadcastRoomState(room);
      ack?.({ ok: true, ...result });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('minigame:start', ({ type }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room || !socket.data?.isHost) throw new Error('Host only');
      startMiniGame(room, type);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('minigame:answer', (payload, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room) throw new Error('Not in a room');
      const result = submitMiniGameAnswer(room, socket.data.playerId, payload);
      broadcastRoomState(room);
      ack?.(result);
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('minigame:end', (_payload, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room || !socket.data?.isHost) throw new Error('Host only');
      endMiniGame(room);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('host:admin', ({ action, payload }, ack) => {
    try {
      const room = getRoom(socket.data?.roomCode);
      if (!room || !socket.data?.isHost) throw new Error('Host only');
      hostAdminAction(room, action, payload);
      broadcastRoomState(room);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('disconnect', () => {
    const room = getRoom(socket.data?.roomCode);
    if (!room) return;
    if (!socket.data.isHost && socket.data.playerId && room.players[socket.data.playerId]) {
      room.players[socket.data.playerId].connected = false;
      broadcastRoomState(room);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Trivia server listening on http://0.0.0.0:${PORT}`);
});
