import express from 'express';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { customAlphabet } from 'nanoid';
import { Server } from 'socket.io';

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';
const TICK_RATE = 60;
const TICK_MS = 1000 / TICK_RATE;
const ROUND_MS = 99_000;
const MAX_PLAYERS = 2;
const ROOM_CODE = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 4);
const STAGE_IDS = ['neon_rooftop', 'cyber_arena', 'moon_temple', 'toy_room'];
const RANDOM_STAGE_ID = 'random';

const MOVE_SPEED = 245;
const JUMP_SPEED = 610;
const GRAVITY = 1300;
const MAX_VELOCITY_X = 360;
const MAX_VELOCITY_Y = 900;
const GROUND_Y = 408;
const MIN_X = 24;
const MAX_X = 936;
const MAX_HEALTH = 100;
const MAX_METER = 100;

const ATTACKS = {
  punch: {
    damage: 8,
    range: 72,
    vertical: 76,
    lock: 0.22,
    stun: 0.16,
    knockbackX: 210,
    knockbackY: -80,
    meterGain: 12,
    guardFactor: 0.25
  },
  kick: {
    damage: 13,
    range: 92,
    vertical: 86,
    lock: 0.34,
    stun: 0.22,
    knockbackX: 290,
    knockbackY: -120,
    meterGain: 16,
    guardFactor: 0.35
  },
  special: {
    damage: 28,
    range: 154,
    vertical: 112,
    lock: 0.58,
    stun: 0.34,
    knockbackX: 510,
    knockbackY: -210,
    meterGain: 0,
    guardFactor: 0.48,
    meterCost: 100
  }
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDist = path.resolve(__dirname, '..', 'dist');

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*'
  }
});

const rooms = new Map();
const matchmakingQueue = [];

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

io.on('connection', (socket) => {
  socket.on('matchmaking:find', (payload, callback) => {
    leaveCurrentRoom(socket);
    removeFromMatchmaking(socket.id);

    socket.data.profile = sanitizeProfile(payload?.profile);
    let opponent = matchmakingQueue.shift();
    while (opponent && !io.sockets.sockets.has(opponent.socketId)) {
      opponent = matchmakingQueue.shift();
    }

    if (!opponent) {
      matchmakingQueue.push({ socketId: socket.id, profile: socket.data.profile });
      reply(callback, { ok: true, state: 'waiting' });
      return;
    }

    const opponentSocket = io.sockets.sockets.get(opponent.socketId);
    const room = createRoom();
    rooms.set(room.code, room);

    const entries = shuffle([
      { socket: opponentSocket, profile: opponent.profile },
      { socket, profile: socket.data.profile }
    ]);

    addPlayerToRoom(room, entries[0].socket, 'P1', entries[0].profile);
    addPlayerToRoom(room, entries[1].socket, 'P2', entries[1].profile);
    room.finalStageId = chooseFinalStage(room.players.map((player) => player.profile.selectedStageId));

    reply(callback, { ok: true, roomCode: room.code, playerId: socket.data.playerId, state: 'matched' });
    opponentSocket.emit('room:updated', { roomCode: room.code, players: 2, maxPlayers: MAX_PLAYERS, state: 'playing' });
    startMatch(room);
  });

  socket.on('room:create', (_payload, callback) => {
    leaveCurrentRoom(socket);

    const room = createRoom();
    rooms.set(room.code, room);
    addPlayerToRoom(room, socket, 'P1');

    reply(callback, { ok: true, roomCode: room.code, playerId: 'P1' });
    broadcastRoomStatus(room);
  });

  socket.on('room:join', (payload, callback) => {
    leaveCurrentRoom(socket);

    const code = String(payload?.roomCode ?? '').trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      reply(callback, { ok: false, error: 'ROOM_NOT_FOUND' });
      return;
    }

    if (room.state !== 'waiting') {
      reply(callback, { ok: false, error: 'MATCH_ALREADY_STARTED' });
      return;
    }

    if (room.players.length >= MAX_PLAYERS) {
      reply(callback, { ok: false, error: 'ROOM_FULL' });
      return;
    }

    addPlayerToRoom(room, socket, 'P2');
    reply(callback, { ok: true, roomCode: room.code, playerId: 'P2' });
    broadcastRoomStatus(room);

    if (room.players.length === MAX_PLAYERS) {
      startMatch(room);
    }
  });

  socket.on('player:input', (payload) => {
    const roomCode = String(payload?.roomCode ?? '').trim().toUpperCase();
    if (!roomCode || socket.data.roomCode !== roomCode) {
      return;
    }

    const room = rooms.get(roomCode);
    const player = room?.players.find((entry) => entry.socketId === socket.id);
    if (!room || !player || room.state !== 'playing') {
      return;
    }

    player.input = sanitizeInput(payload?.input);
  });

  socket.on('room:leave', () => {
    leaveCurrentRoom(socket);
  });

  socket.on('rematch:request', (payload, callback) => {
    const roomCode = String(payload?.roomCode ?? socket.data.roomCode ?? '').trim().toUpperCase();
    const room = rooms.get(roomCode);
    const player = room?.players.find((entry) => entry.socketId === socket.id);

    if (!room || !player || room.state !== 'ended') {
      reply(callback, { ok: false, error: 'REMATCH_UNAVAILABLE' });
      return;
    }

    player.rematchReady = true;
    reply(callback, { ok: true, roomCode: room.code, playerId: player.playerId, state: 'waiting' });

    if (room.players.length === MAX_PLAYERS && room.players.every((entry) => entry.rematchReady)) {
      room.players.forEach((entry) => {
        entry.rematchReady = false;
        entry.input = defaultInput();
        entry.previousInput = defaultInput();
      });
      startMatch(room, room.finalStageId);
    }
  });

  socket.on('disconnect', () => {
    removeFromMatchmaking(socket.id);
    leaveCurrentRoom(socket, true);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Neon Clash online server listening on http://${HOST}:${PORT}`);
});

function createRoom() {
  let code = ROOM_CODE();
  while (rooms.has(code)) {
    code = ROOM_CODE();
  }

  return {
    code,
    state: 'waiting',
    players: [],
    fighters: null,
    finalStageId: STAGE_IDS[0],
    timeLeftMs: ROUND_MS,
    lastTick: 0,
    interval: null,
    eventId: 0,
    lastEvent: null
  };
}

function addPlayerToRoom(room, socket, playerId, profile = sanitizeProfile(socket.data.profile)) {
  room.players.push({
    socketId: socket.id,
    playerId,
    profile,
    input: defaultInput(),
    previousInput: defaultInput(),
    rematchReady: false
  });

  socket.join(room.code);
  socket.data.roomCode = room.code;
  socket.data.playerId = playerId;
  socket.data.profile = profile;
}

function startMatch(room, finalStageId = room.finalStageId) {
  room.state = 'playing';
  room.finalStageId = finalStageId;
  const p1Profile = getRoomPlayer(room, 'P1')?.profile ?? defaultProfile();
  const p2Profile = getRoomPlayer(room, 'P2')?.profile ?? defaultProfile();
  room.fighters = {
    P1: createFighter('P1', p1Profile.nickname, 250, 356, 1),
    P2: createFighter('P2', p2Profile.nickname, 710, 356, -1)
  };
  room.timeLeftMs = ROUND_MS;
  room.lastTick = Date.now();
  room.lastEvent = null;

  const payload = {
    roomCode: room.code,
    finalStageId: room.finalStageId,
    players: publicPlayers(room),
    snapshot: buildSnapshot(room)
  };

  for (const player of room.players) {
    io.to(player.socketId).emit('match:start', {
      ...payload,
      playerId: player.playerId
    });
  }

  room.interval = setInterval(() => tickRoom(room), TICK_MS);
}

function tickRoom(room) {
  if (room.state !== 'playing') {
    return;
  }

  const now = Date.now();
  const dt = Math.min((now - room.lastTick) / 1000, 0.05);
  room.lastTick = now;
  room.timeLeftMs = Math.max(0, room.timeLeftMs - dt * 1000);

  simulateRoom(room, dt);

  if (room.fighters.P1.health <= 0 || room.fighters.P2.health <= 0) {
    const winnerId = room.fighters.P1.health > room.fighters.P2.health ? 'P1' : 'P2';
    finishMatch(room, winnerId, 'KNOCKOUT');
    return;
  }

  if (room.timeLeftMs <= 0) {
    const winnerId = getTimedWinner(room);
    finishMatch(room, winnerId, 'TIME UP');
    return;
  }

  io.to(room.code).volatile.emit('game:state', buildSnapshot(room));
}

function simulateRoom(room, dt) {
  const p1 = room.fighters.P1;
  const p2 = room.fighters.P2;

  keepFightersFacing(p1, p2);
  updateFighter(room, p1, p2, getRoomPlayer(room, 'P1'), dt);
  updateFighter(room, p2, p1, getRoomPlayer(room, 'P2'), dt);
  separateFighters(p1, p2);
  keepFightersFacing(p1, p2);
}

function updateFighter(room, fighter, opponent, player, dt) {
  const input = player?.input ?? defaultInput();
  const previousInput = player?.previousInput ?? defaultInput();

  fighter.hitStun = Math.max(0, fighter.hitStun - dt);
  fighter.attackLock = Math.max(0, fighter.attackLock - dt);
  fighter.invulnerable = Math.max(0, fighter.invulnerable - dt);

  if (fighter.hitStun > 0) {
    fighter.isBlocking = false;
    applyDrag(fighter, dt);
    applyPhysics(fighter, dt);
    player.previousInput = { ...input };
    return;
  }

  const direction = Number(input.right) - Number(input.left);
  fighter.isBlocking = Boolean(input.block && fighter.onGround && fighter.attackLock <= 0);

  if (fighter.attackLock <= 0 && !fighter.isBlocking) {
    fighter.vx = direction * MOVE_SPEED;
  } else if (fighter.isBlocking) {
    fighter.vx = 0;
  } else {
    applyDrag(fighter, dt);
  }

  if (input.jump && !previousInput.jump && fighter.onGround && !fighter.isBlocking) {
    fighter.vy = -JUMP_SPEED;
    fighter.onGround = false;
  }

  if (input.punch && !previousInput.punch) {
    tryAttack(room, fighter, opponent, 'punch');
  }

  if (input.kick && !previousInput.kick) {
    tryAttack(room, fighter, opponent, 'kick');
  }

  if (input.special && !previousInput.special) {
    tryAttack(room, fighter, opponent, 'special');
  }

  applyPhysics(fighter, dt);
  player.previousInput = { ...input };
}

function tryAttack(room, attacker, defender, type) {
  const attack = ATTACKS[type];
  if (!attack || !canAct(attacker)) {
    return false;
  }

  if (type === 'special' && !spendMeter(attacker, attack.meterCost)) {
    return false;
  }

  attacker.attackLock = attack.lock;
  attacker.isBlocking = false;

  const hit = isInRange(attacker, defender, attack);
  if (!hit || defender.invulnerable > 0) {
    gainMeter(attacker, type === 'special' ? 0 : 4);
    return false;
  }

  const blocked = isBlocked(attacker, defender);
  const damage = blocked ? Math.ceil(attack.damage * attack.guardFactor) : attack.damage;
  const knockbackScale = blocked ? 0.42 : 1;

  defender.health = clamp(defender.health - damage, 0, MAX_HEALTH);
  defender.hitStun = blocked ? Math.min(attack.stun, 0.12) : attack.stun;
  defender.invulnerable = 0.1;
  defender.vx = attacker.facing * attack.knockbackX * knockbackScale;
  defender.vy = attack.knockbackY * knockbackScale;
  defender.onGround = false;

  gainMeter(attacker, attack.meterGain);
  gainMeter(defender, blocked ? 8 : 4);

  room.eventId += 1;
  room.lastEvent = {
    id: room.eventId,
    kind: 'hit',
    type,
    attackerId: attacker.id,
    defenderId: defender.id,
    damage,
    blocked
  };

  return true;
}

function createFighter(id, name, x, y, facing) {
  return {
    id,
    name,
    x,
    y,
    vx: 0,
    vy: 0,
    health: MAX_HEALTH,
    meter: 0,
    facing,
    isBlocking: false,
    hitStun: 0,
    attackLock: 0,
    invulnerable: 0,
    onGround: false
  };
}

function buildSnapshot(room) {
  return {
    roomCode: room.code,
    state: room.state,
    finalStageId: room.finalStageId,
    timeLeft: Math.ceil(room.timeLeftMs / 1000),
    fighters: {
      P1: publicFighter(room.fighters?.P1),
      P2: publicFighter(room.fighters?.P2)
    },
    players: publicPlayers(room),
    lastEvent: room.lastEvent
  };
}

function publicFighter(fighter) {
  if (!fighter) {
    return null;
  }

  return {
    id: fighter.id,
    name: fighter.name,
    x: Math.round(fighter.x),
    y: Math.round(fighter.y),
    vx: Math.round(fighter.vx),
    vy: Math.round(fighter.vy),
    health: Math.round(fighter.health),
    meter: Math.round(fighter.meter),
    facing: fighter.facing,
    isBlocking: fighter.isBlocking,
    hitStun: fighter.hitStun,
    attackLock: fighter.attackLock,
    invulnerable: fighter.invulnerable
  };
}

function finishMatch(room, winnerId, reason) {
  room.state = 'ended';
  stopRoom(room);

  const payload = {
    roomCode: room.code,
    finalStageId: room.finalStageId,
    players: publicPlayers(room),
    winnerId: winnerId ?? 'DRAW',
    reason,
    snapshot: buildSnapshot(room)
  };

  io.to(room.code).emit('game:state', payload.snapshot);
  io.to(room.code).emit('match:end', payload);

  setTimeout(() => {
    if (rooms.get(room.code) === room && room.state === 'ended') {
      rooms.delete(room.code);
    }
  }, 60_000).unref?.();
}

function leaveCurrentRoom(socket, notifyOpponent = false) {
  const roomCode = socket.data.roomCode;
  if (!roomCode) {
    return;
  }

  const room = rooms.get(roomCode);
  socket.leave(roomCode);
  socket.data.roomCode = null;
  socket.data.playerId = null;

  if (!room) {
    return;
  }

  const wasPlaying = room.state === 'playing';
  room.players = room.players.filter((player) => player.socketId !== socket.id);

  if (notifyOpponent && wasPlaying && room.players.length > 0) {
    socket.to(roomCode).emit('opponent:disconnected', { roomCode });
    clearRoomPlayers(room);
    stopRoom(room);
    rooms.delete(roomCode);
    return;
  }

  if (room.players.length === 0 || room.state === 'ended') {
    clearRoomPlayers(room);
    stopRoom(room);
    rooms.delete(roomCode);
    return;
  }

  broadcastRoomStatus(room);
}

function clearRoomPlayers(room) {
  for (const player of room.players) {
    const peer = io.sockets.sockets.get(player.socketId);
    if (peer) {
      peer.leave(room.code);
      peer.data.roomCode = null;
      peer.data.playerId = null;
    }
  }
}

function stopRoom(room) {
  if (room.interval) {
    clearInterval(room.interval);
    room.interval = null;
  }
}

function broadcastRoomStatus(room) {
  io.to(room.code).emit('room:updated', {
    roomCode: room.code,
    players: room.players.length,
    maxPlayers: MAX_PLAYERS,
    state: room.state
  });
}

function publicPlayers(room) {
  return room.players.map((player) => ({
    playerId: player.playerId,
    nickname: player.profile.nickname,
    characterId: player.profile.characterId,
    selectedStageId: player.profile.selectedStageId
  }));
}

function sanitizeProfile(profile) {
  const fallback = defaultProfile();
  const nickname = String(profile?.nickname ?? fallback.nickname).trim().slice(0, 18) || fallback.nickname;
  const selectedStageId = sanitizeStageId(profile?.selectedStageId);
  const characterId = String(profile?.characterId ?? fallback.characterId).trim().slice(0, 32) || fallback.characterId;

  return { nickname, characterId, selectedStageId };
}

function defaultProfile() {
  return {
    nickname: 'PLAYER',
    characterId: 'cyan_striker',
    selectedStageId: RANDOM_STAGE_ID
  };
}

function sanitizeStageId(stageId) {
  const value = String(stageId ?? RANDOM_STAGE_ID).trim();
  if (value === RANDOM_STAGE_ID || STAGE_IDS.includes(value)) {
    return value;
  }
  return RANDOM_STAGE_ID;
}

function chooseFinalStage(stageIds) {
  const picks = stageIds.map(sanitizeStageId);
  if (picks.includes(RANDOM_STAGE_ID)) {
    return randomItem(STAGE_IDS);
  }
  if (picks[0] === picks[1]) {
    return picks[0];
  }
  return randomItem(picks);
}

function removeFromMatchmaking(socketId) {
  const index = matchmakingQueue.findIndex((entry) => entry.socketId === socketId);
  if (index >= 0) {
    matchmakingQueue.splice(index, 1);
  }
}

function shuffle(items) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function getRoomPlayer(room, playerId) {
  return room.players.find((player) => player.playerId === playerId);
}

function getTimedWinner(room) {
  if (room.fighters.P1.health === room.fighters.P2.health) {
    return 'DRAW';
  }

  return room.fighters.P1.health > room.fighters.P2.health ? 'P1' : 'P2';
}

function keepFightersFacing(p1, p2) {
  if (p1.x < p2.x) {
    p1.facing = 1;
    p2.facing = -1;
  } else {
    p1.facing = -1;
    p2.facing = 1;
  }
}

function separateFighters(p1, p2) {
  const minDistance = 54;
  const overlap = minDistance - Math.abs(p2.x - p1.x);
  if (overlap <= 0) {
    return;
  }

  const push = overlap / 2;
  if (p1.x <= p2.x) {
    p1.x = clamp(p1.x - push, MIN_X, MAX_X);
    p2.x = clamp(p2.x + push, MIN_X, MAX_X);
  } else {
    p1.x = clamp(p1.x + push, MIN_X, MAX_X);
    p2.x = clamp(p2.x - push, MIN_X, MAX_X);
  }
}

function applyPhysics(fighter, dt) {
  if (!fighter.onGround) {
    fighter.vy += GRAVITY * dt;
  }

  fighter.vx = clamp(fighter.vx, -MAX_VELOCITY_X, MAX_VELOCITY_X);
  fighter.vy = clamp(fighter.vy, -MAX_VELOCITY_Y, MAX_VELOCITY_Y);
  fighter.x = clamp(fighter.x + fighter.vx * dt, MIN_X, MAX_X);
  fighter.y += fighter.vy * dt;

  if (fighter.y >= GROUND_Y) {
    fighter.y = GROUND_Y;
    fighter.vy = 0;
    fighter.onGround = true;
  }
}

function applyDrag(fighter, dt) {
  const drag = fighter.onGround ? 1800 : 650;
  const amount = drag * dt;
  if (Math.abs(fighter.vx) <= amount) {
    fighter.vx = 0;
    return;
  }

  fighter.vx -= Math.sign(fighter.vx) * amount;
}

function isInRange(attacker, defender, attack) {
  const horizontal = defender.x - attacker.x;
  const sameDirection = Math.sign(horizontal) === attacker.facing || Math.abs(horizontal) < 8;
  return sameDirection
    && Math.abs(horizontal) <= attack.range
    && Math.abs(defender.y - attacker.y) <= attack.vertical;
}

function isBlocked(attacker, defender) {
  const defenderFacingAttacker = Math.sign(attacker.x - defender.x) === defender.facing;
  return defender.isBlocking && defenderFacingAttacker;
}

function canAct(fighter) {
  return fighter.hitStun <= 0 && fighter.attackLock <= 0;
}

function spendMeter(fighter, amount = 0) {
  if (fighter.meter < amount) {
    return false;
  }

  fighter.meter = clamp(fighter.meter - amount, 0, MAX_METER);
  return true;
}

function gainMeter(fighter, amount) {
  fighter.meter = clamp(fighter.meter + amount, 0, MAX_METER);
}

function sanitizeInput(input) {
  return {
    left: Boolean(input?.left),
    right: Boolean(input?.right),
    jump: Boolean(input?.jump),
    punch: Boolean(input?.punch),
    kick: Boolean(input?.kick),
    block: Boolean(input?.block),
    special: Boolean(input?.special)
  };
}

function defaultInput() {
  return {
    left: false,
    right: false,
    jump: false,
    punch: false,
    kick: false,
    block: false,
    special: false
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function reply(callback, payload) {
  if (typeof callback === 'function') {
    callback(payload);
  }
}
