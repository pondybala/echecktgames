import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';

const QUESTIONS = JSON.parse(fs.readFileSync('questions.json', 'utf8'));

const PORT = 18080;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function emitAsync(socket, event, payload = {}) {
  return new Promise((resolve, reject) => {
    socket.emit(event, payload, (res) => {
      if (res && res.ok === false) {
        reject(new Error(`${event} failed: ${res.error}`));
      } else {
        resolve(res);
      }
    });
  });
}

async function waitForHealth() {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`${BASE_URL}/health`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server failed to become healthy');
}

async function runSimulation() {
  const serverProc = spawn('node', ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), MAX_POINTS_PER_PLAYER: '600', PARTICIPATION_BONUS: '200' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const sockets = [];
  try {
    const health = await waitForHealth();
    assert.equal(health.status, 'ok');
    assert.equal(health.questionsLoaded, 40);
    console.log('Health check passed:', health);

    // 1. Host creates a 5-team room
    const host = io(BASE_URL, { transports: ['websocket'] });
    sockets.push(host);
    await new Promise((r) => host.on('connect', r));

    let latestHostState = null;
    host.on('room:state', (s) => {
      latestHostState = s;
    });

    const created = await emitAsync(host, 'host:create_room', { teamCount: 5, untimed: false });
    const { roomCode } = created;
    console.log(`Room created: ${roomCode}`);

    // 2. Connect 25 players across 5 teams (auto-balanced -> 5 per team)
    const players = [];
    const categories = latestHostState?.categories || ['math', 'science'];

    for (let i = 0; i < 25; i++) {
      const sock = io(BASE_URL, { transports: ['websocket'] });
      sockets.push(sock);
      await new Promise((r) => sock.on('connect', r));

      const nickname = `Player${i + 1}`;
      const joined = await emitAsync(sock, 'player:join', { roomCode, nickname });
      const cat1 = categories[i % categories.length];
      const cat2 = categories[(i + 1) % categories.length];
      await emitAsync(sock, 'player:claim_categories', { categories: [cat1, cat2] });

      players.push({ sock, id: joined.playerId, nickname });
    }

    await new Promise((r) => setTimeout(r, 150));
    assert.equal(Object.keys(latestHostState.players).length, 25);
    for (const tid of latestHostState.teamOrder) {
      const count = Object.values(latestHostState.players).filter((p) => p.teamId === tid).length;
      assert.equal(count, 5, `Expected 5 players on ${tid}, got ${count}`);
    }
    console.log('25 players joined, auto-balanced 5 per team, and claimed categories.');

    // 3. Test reconnect restoration
    const reconnecting = players[0];
    reconnecting.sock.disconnect();
    const sockRe = io(BASE_URL, { transports: ['websocket'] });
    sockets.push(sockRe);
    await new Promise((r) => sockRe.on('connect', r));
    const reJoin = await emitAsync(sockRe, 'player:join', {
      roomCode,
      nickname: reconnecting.nickname,
      playerId: reconnecting.id,
    });
    assert.equal(reJoin.reconnected, true);
    reconnecting.sock = sockRe;
    console.log('Session restore via playerId verified.');

    // 4. Jeopardy: owner misses, teammate steals for half points
    await emitAsync(host, 'jeopardy:start');
    const grade7Tile = Object.values(latestHostState.jeopardy.tiles).find((t) => t.grade_tier === 7);
    const grade7Q = QUESTIONS.find((q) => q.id === grade7Tile.id);
    await emitAsync(host, 'jeopardy:pick_tile', { tileId: grade7Tile.id });
    const ownerId = latestHostState.jeopardy.assignedOwnerId;
    const owner = players.find((p) => p.id === ownerId);
    const pickingTeamId = latestHostState.jeopardy.pickingTeamId;
    const teammate = players.find(
      (p) => latestHostState.players[p.id].teamId === pickingTeamId && p.id !== ownerId
    );

    const missRes = await emitAsync(owner.sock, 'jeopardy:submit_answer', { answer: '__wrong__' });
    assert.equal(missRes.correct, false);
    assert.equal(missRes.stage, 'steal');

    const stealRes = await emitAsync(teammate.sock, 'jeopardy:submit_answer', { answer: grade7Q.answer });
    assert.equal(stealRes.correct, true);
    assert.equal(latestHostState.teams[pickingTeamId].score, 100); // half of 200
    await emitAsync(host, 'jeopardy:next_turn');
    console.log('Jeopardy pick, owner miss, and teammate half-point steal verified.');

    // 5. Host admin: pause, adjust, undo
    await emitAsync(host, 'host:admin', { action: 'toggle_pause' });
    assert.equal(latestHostState.paused, true);
    await emitAsync(host, 'host:admin', { action: 'toggle_pause' });
    await emitAsync(host, 'host:admin', {
      action: 'adjust_points',
      payload: { teamId: 'team-1', delta: 50, reason: 'Bonus' },
    });
    const scoreBeforeUndo = latestHostState.teams['team-1'].score;
    await emitAsync(host, 'host:admin', { action: 'undo' });
    assert.equal(latestHostState.teams['team-1'].score, scoreBeforeUndo - 50);
    console.log('Host admin pause, adjust, and undo verified.');

    // 6. 8th Grader round: private answer, Peek, and Save lifeline
    await emitAsync(host, 'eighth:start', { index: 0 });
    const egQ = QUESTIONS.find((q) => q.id === latestHostState.eighthGrader.activeQuestion.id);
    const egTeamId = latestHostState.eighthGrader.activeTeamId;
    const hotSeatId = latestHostState.eighthGrader.activePlayerId;
    const hotSeat = players.find((p) => p.id === hotSeatId);
    const egTeammate = players.find(
      (p) => latestHostState.players[p.id].teamId === egTeamId && p.id !== hotSeatId
    );

    await emitAsync(egTeammate.sock, 'eighth:private_answer', { answer: egQ.answer });
    await emitAsync(hotSeat.sock, 'eighth:peek', { teammateId: egTeammate.id });
    assert.equal(latestHostState.eighthGrader.peekedTeammateId, egTeammate.id);

    // Hot seat intentionally answers wrong to verify Save lifeline rescues the team
    const finalRes = await emitAsync(hotSeat.sock, 'eighth:final_answer', { answer: '__wrong__' });
    assert.equal(finalRes.correct, false);
    assert.equal(finalRes.savedBy, egTeammate.id);
    assert.equal(latestHostState.teams[egTeamId].saveUsed, true);
    console.log('8th Grader Peek & Save lifeline verified.');

    // 7. Mini-game (Math Sprint) + participation bonus
    await emitAsync(host, 'minigame:start', { type: 'math_sprint' });
    // Have all 25 players answer ms-1 so every team earns the participation bonus!
    for (const p of players) {
      await emitAsync(p.sock, 'minigame:answer', { promptId: 'ms-1', answer: '45' });
    }
    await emitAsync(host, 'minigame:end');

    for (const tid of latestHostState.teamOrder) {
      assert.equal(
        latestHostState.teams[tid].participationBonusAwarded,
        true,
        `Expected participation bonus for ${tid}`
      );
    }
    console.log('Mini-game & all-team participation bonus verified.');
    console.log('ALL 25-CLIENT SIMULATION CHECKS PASSED!');
  } finally {
    for (const s of sockets) s.disconnect();
    serverProc.kill('SIGTERM');
  }
}

runSimulation().catch((err) => {
  console.error(err);
  process.exit(1);
});
