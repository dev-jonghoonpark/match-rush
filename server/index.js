const path = require('path');
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { Room } = require('./game');

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.static(path.join(__dirname, '..', 'public')));
const server = http.createServer(app);
const io = new Server(server);

const rooms = new Map(); // code -> Room
const sessions = new Map(); // 비밀 token -> { code, playerId } (playerId는 공개, token은 본인만 앎)

function newCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[crypto.randomInt(chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function broadcast(room) {
  io.to(room.code).emit('state', room.snapshot());
}

function cleanName(name) {
  const n = String(name || '').trim().slice(0, 12);
  return n || '익명';
}

function getRoom(code) {
  const room = rooms.get(code);
  if (!room) return null;
  return room;
}

io.on('connection', (socket) => {
  let me = null; // { code, playerId, token }

  function enter(room, token, name) {
    let session = token && sessions.get(token);
    if (!session || session.code !== room.code) {
      token = crypto.randomUUID();
      session = { code: room.code, playerId: crypto.randomUUID().slice(0, 8) };
    }
    const res = room.addPlayer(session.playerId, name);
    if (!res.ok) return res;
    sessions.set(token, session);
    me = { ...session, token };
    socket.join(room.code);
    broadcast(room);
    return { ok: true, token, playerId: session.playerId, code: room.code };
  }

  socket.on('room:create', ({ name } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = new Room(newCode());
    room.onChange = () => broadcast(room);
    rooms.set(room.code, room);
    ack(enter(room, null, cleanName(name)));
  });

  socket.on('room:join', ({ code, name, token } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoom(String(code || '').toUpperCase());
    if (!room) return ack({ ok: false, error: '방을 찾을 수 없습니다.' });
    ack(enter(room, token, name ? cleanName(name) : null));
  });

  socket.on('game:start', (_, ack = () => {}) => {
    const room = me && getRoom(me.code);
    if (!room) return ack({ ok: false });
    const res = room.start(me.playerId);
    if (res.ok) broadcast(room);
    ack(res);
  });

  socket.on('game:claim', ({ round, symbol } = {}, ack = () => {}) => {
    const room = me && getRoom(me.code);
    if (!room) return ack({ ok: false });
    const res = room.claim(me.playerId, round, symbol);
    if (res.ok || res.error === 'wrong') broadcast(room);
    ack(res);
  });

  socket.on('game:lobby', (_, ack = () => {}) => {
    const room = me && getRoom(me.code);
    if (!room) return ack({ ok: false });
    const res = room.backToLobby(me.playerId);
    if (res.ok) broadcast(room);
    ack(res);
  });

  socket.on('room:leave', () => {
    if (!me) return;
    const room = getRoom(me.code);
    sessions.delete(me.token);
    socket.leave(me.code);
    if (room) {
      room.removePlayer(me.playerId);
      if (room.players.length === 0) rooms.delete(room.code);
      else broadcast(room);
    }
    me = null;
  });

  socket.on('disconnect', () => {
    if (!me) return;
    const room = getRoom(me.code);
    if (!room) return;
    room.setConnected(me.playerId, false);
    broadcast(room);
    // 모두 나간 방은 5분 뒤 정리 (새로고침·재접속 여유)
    if (room.isEmpty) {
      setTimeout(() => {
        if (rooms.get(room.code) === room && room.isEmpty) {
          room.clearTimer();
          rooms.delete(room.code);
          for (const [t, s] of sessions) if (s.code === room.code) sessions.delete(t);
        }
      }, 5 * 60 * 1000);
    }
  });
});

server.listen(PORT, () => console.log(`http://localhost:${PORT}`));
