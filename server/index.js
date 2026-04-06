const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, '../client')));

// ─── Card definitions ────────────────────────────────────────
const CARDS = {
  1: { id: 1, name: 'Guardia',   value: 1, count: 5 },
  2: { id: 2, name: 'Sacerdote', value: 2, count: 2 },
  3: { id: 3, name: 'Barón',     value: 3, count: 2 },
  4: { id: 4, name: 'Doncella',  value: 4, count: 2 },
  5: { id: 5, name: 'Príncipe',  value: 5, count: 2 },
  6: { id: 6, name: 'Rey',       value: 6, count: 1 },
  7: { id: 7, name: 'Condesa',   value: 7, count: 1 },
  8: { id: 8, name: 'Princesa',  value: 8, count: 1 },
};

function buildDeck() {
  const deck = [];
  for (const card of Object.values(CARDS)) {
    for (let i = 0; i < card.count; i++) {
      deck.push({ ...card, uid: uuidv4() });
    }
  }
  return shuffle(deck);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const rooms = {};

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function initGameState(room) {
  const deck = buildDeck();
  const burnedCard = deck.pop();
  const extraBurned = room.players.length === 2
    ? [deck.pop(), deck.pop(), deck.pop()]
    : [];

  const players = room.players.map(p => ({
    id: p.id,
    name: p.name,
    hand: [deck.pop()],
    discarded: [],
    protected: false,
    eliminated: false,
    tokens: p.tokens || 0,
    lastPlayed: null,
  }));

  return {
    deck, burnedCard, extraBurned, players,
    currentPlayerIndex: 0,
    drawnCard: null,
    phase: 'draw',
    round: (room.gameState?.round || 0) + 1,
    lastPlayedCard: null,
    roundWinnerName: null,
    winner: null,
    roundOver: false,
  };
}

// ── FIXED Countess rule ──────────────────────────────────────
// Must play Countess ONLY when you HAVE Countess AND (King OR Prince)
function mustPlayCountess(fullTwoCardHand) {
  const hasCountess = fullTwoCardHand.some(c => c.id === 7);
  const hasForcedCard = fullTwoCardHand.some(c => c.id === 5 || c.id === 6);
  return hasCountess && hasForcedCard;
}

function getPublicState(state, forPlayerId) {
  return {
    ...state,
    deck: state.deck.map(() => ({ hidden: true })),
    burnedCard: { hidden: true },
    extraBurned: (state.extraBurned || []).map(() => ({ hidden: true })),
    drawnCard: null,
    players: state.players.map(p => ({
      ...p,
      hand: p.id === forPlayerId ? p.hand : p.hand.map(() => ({ hidden: true })),
    })),
  };
}

function applyCardEffect(room, playerId, cardId, targetId, guessValue) {
  const state = room.gameState;
  const player = state.players.find(p => p.id === playerId);
  const target = targetId ? state.players.find(p => p.id === targetId) : null;

  // Find card in hand or drawnCard
  let card = player.hand.find(c => c.id === cardId);
  if (!card && state.drawnCard?.id === cardId) card = state.drawnCard;
  if (!card) return { error: 'Carta no encontrada' };

  // Build full two-card hand for Countess rule validation
  const fullHand = [...player.hand];
  if (state.drawnCard && !fullHand.find(c => c.uid === state.drawnCard.uid)) {
    fullHand.push(state.drawnCard);
  }

  // ── Countess rule: only enforce if player ACTUALLY has Countess ──
  if (mustPlayCountess(fullHand) && cardId !== 7) {
    return { error: '⚠️ Tienes la Condesa + Rey/Príncipe. Debes jugar la Condesa.' };
  }

  // Remove played card; set remaining card as new hand
  let remaining;
  if (state.drawnCard?.uid === card.uid) {
    remaining = player.hand[0] ? [player.hand[0]] : [];
    state.drawnCard = null;
  } else {
    remaining = state.drawnCard ? [state.drawnCard] : [];
    state.drawnCard = null;
  }
  player.hand = remaining;
  player.discarded.push(card);
  player.lastPlayed = card;

  let resultMsg = '';
  let priestReveal = null;

  switch (card.id) {
    case 1: {
      if (!target || target.eliminated) return { error: 'Objetivo inválido' };
      if (target.protected) { resultMsg = `${target.name} está protegido 🛡️`; break; }
      const guessName = CARDS[guessValue]?.name || '?';
      if (target.hand[0]?.id === guessValue) {
        target.eliminated = true;
        target.discarded.push(...target.hand);
        target.hand = [];
        resultMsg = `¡Acertó! ${target.name} eliminado 💀`;
      } else {
        resultMsg = `Falla — ${target.name} no tenía ${guessName}`;
      }
      break;
    }
    case 2: {
      if (!target || target.eliminated) return { error: 'Objetivo inválido' };
      if (target.protected) { resultMsg = `${target.name} está protegido 🛡️`; break; }
      priestReveal = { playerId, targetId, card: target.hand[0] };
      resultMsg = `Ve la mano de ${target.name}`;
      break;
    }
    case 3: {
      if (!target || target.eliminated) return { error: 'Objetivo inválido' };
      if (target.protected) { resultMsg = `${target.name} está protegido 🛡️`; break; }
      const pv = player.hand[0]?.value || 0;
      const tv = target.hand[0]?.value || 0;
      if (pv > tv) {
        target.eliminated = true; target.discarded.push(...target.hand); target.hand = [];
        resultMsg = `${target.name} eliminado (${tv} < ${pv}) 💀`;
      } else if (tv > pv) {
        player.eliminated = true; player.discarded.push(...player.hand); player.hand = [];
        resultMsg = `${player.name} eliminado (${pv} < ${tv}) 💀`;
      } else {
        resultMsg = 'Empate — nadie eliminado';
      }
      break;
    }
    case 4: {
      player.protected = true;
      resultMsg = `${player.name} protegido hasta su próximo turno`;
      break;
    }
    case 5: {
      const t = target || player;
      if (t.protected && t.id !== player.id) { resultMsg = `${t.name} está protegido 🛡️`; break; }
      if (t.hand[0]?.id === 8) {
        t.eliminated = true; t.discarded.push(...t.hand); t.hand = [];
        resultMsg = `${t.name} descartó la Princesa — eliminado 💀`;
      } else {
        if (t.hand[0]) t.discarded.push(t.hand[0]);
        if (state.deck.length > 0) t.hand = [state.deck.pop()];
        else if (state.burnedCard) { t.hand = [state.burnedCard]; state.burnedCard = null; }
        else t.hand = [];
        resultMsg = `${t.name} descarta y roba nueva carta`;
      }
      break;
    }
    case 6: {
      if (!target || target.eliminated) return { error: 'Objetivo inválido' };
      if (target.protected) { resultMsg = `${target.name} está protegido 🛡️`; break; }
      const temp = player.hand[0];
      player.hand = target.hand.length ? [target.hand[0]] : [];
      target.hand = temp ? [temp] : [];
      resultMsg = `Intercambia manos con ${target.name}`;
      break;
    }
    case 7: {
      resultMsg = 'Jugada, sin efecto adicional';
      break;
    }
    case 8: {
      player.eliminated = true; player.discarded.push(...player.hand); player.hand = [];
      resultMsg = `${player.name} eliminado por jugar la Princesa 💀`;
      break;
    }
  }

  state.lastPlayedCard = {
    playerId, playerName: player.name, card,
    targetId, targetName: target?.name || null, resultMsg,
    ts: Date.now(),
  };

  return { ok: true, priestReveal };
}

function nextTurn(state) {
  let next = (state.currentPlayerIndex + 1) % state.players.length;
  let tries = 0;
  while (state.players[next].eliminated && tries < state.players.length) {
    next = (next + 1) % state.players.length; tries++;
  }
  state.currentPlayerIndex = next;
  state.phase = 'draw';
  state.drawnCard = null;
  state.players[next].protected = false;
}

function checkRoundEnd(state) {
  const alive = state.players.filter(p => !p.eliminated);
  if (alive.length === 1) return alive[0];
  if (state.deck.length === 0) {
    return alive.reduce((best, p) =>
      (p.hand[0]?.value || 0) > (best.hand[0]?.value || 0) ? p : best, alive[0]);
  }
  return null;
}

function broadcastGameState(room) {
  const state = room.gameState;
  if (!state) return;
  for (const rp of room.players) {
    const pub = getPublicState(state, rp.id);
    pub.players = pub.players.map(p => {
      const r = room.players.find(x => x.id === p.id);
      return { ...p, tokens: r?.tokens || 0 };
    });
    io.to(rp.id).emit('game_state', {
      state: pub,
      myId: rp.id,
      deckSize: state.deck.length,
      isMyTurn: state.players[state.currentPlayerIndex]?.id === rp.id,
      myHand: state.players.find(p => p.id === rp.id)?.hand || [],
      drawnCard: state.players[state.currentPlayerIndex]?.id === rp.id ? state.drawnCard : null,
      maxPoints: room.maxPoints,
      roomCode: room.code,
      players: room.players,
    });
  }
}

function endRound(room, winner) {
  const state = room.gameState;
  state.roundOver = true;

  if (!winner) {
    const alive = state.players.filter(p => !p.eliminated);
    winner = alive.reduce((best, p) =>
      (p.hand[0]?.value || 0) > (best.hand[0]?.value || 0) ? p : best, alive[0]);
  }

  const rp = room.players.find(p => p.id === winner.id);
  if (rp) rp.tokens++;
  state.players.find(p => p.id === winner.id).tokens = rp?.tokens || 1;
  state.roundWinnerName = winner.name;

  if (rp && rp.tokens >= room.maxPoints) {
    state.winner = winner;
    io.to(room.code).emit('game_over', { winner: winner.name });
  }

  broadcastGameState(room);
}

function sanitizeRoom(room, forId) {
  return {
    code: room.code, host: room.host,
    players: room.players.map(p => ({ id: p.id, name: p.name, tokens: p.tokens || 0 })),
    started: room.started, maxPoints: room.maxPoints,
    isHost: room.host === forId,
  };
}

io.on('connection', (socket) => {
  socket.on('create_room', ({ name, maxPoints }) => {
    const code = generateCode();
    rooms[code] = {
      code, host: socket.id,
      players: [{ id: socket.id, name, tokens: 0 }],
      gameState: null, maxPoints: maxPoints || 7, started: false,
    };
    socket.join(code);
    socket.emit('room_created', { code, room: sanitizeRoom(rooms[code], socket.id) });
  });

  socket.on('join_room', ({ code, name }) => {
    const room = rooms[code?.toUpperCase()];
    if (!room) return socket.emit('error', { msg: 'Sala no encontrada' });
    if (room.started) return socket.emit('error', { msg: 'La partida ya comenzó' });
    if (room.players.length >= 6) return socket.emit('error', { msg: 'Sala llena (máx 6)' });
    if (room.players.find(p => p.id === socket.id)) return;
    room.players.push({ id: socket.id, name, tokens: 0 });
    socket.join(code.toUpperCase());
    io.to(room.code).emit('room_updated', sanitizeRoom(room, socket.id));
    socket.emit('room_joined', { code: room.code, room: sanitizeRoom(room, socket.id) });
  });

  socket.on('start_game', ({ code }) => {
    const room = rooms[code];
    if (!room || room.host !== socket.id) return;
    if (room.players.length < 2) return socket.emit('error', { msg: 'Mínimo 2 jugadores' });
    room.started = true;
    room.gameState = initGameState(room);
    broadcastGameState(room);
  });

  socket.on('draw_card', ({ code }) => {
    const room = rooms[code];
    if (!room?.gameState) return;
    const state = room.gameState;
    const cp = state.players[state.currentPlayerIndex];
    if (cp.id !== socket.id || state.phase !== 'draw') return;
    if (state.deck.length === 0) { endRound(room); return; }
    state.drawnCard = state.deck.pop();
    state.phase = 'play';
    broadcastGameState(room);
  });

  socket.on('play_card', ({ code, cardId, targetId, guessValue }) => {
    const room = rooms[code];
    if (!room?.gameState) return;
    const state = room.gameState;
    const cp = state.players[state.currentPlayerIndex];
    if (cp.id !== socket.id || state.phase !== 'play') return;

    const result = applyCardEffect(room, socket.id, cardId, targetId, guessValue);
    if (result?.error) return socket.emit('action_error', { msg: result.error });

    if (result?.priestReveal) {
      io.to(result.priestReveal.playerId).emit('priest_reveal', {
        targetName: state.players.find(p => p.id === result.priestReveal.targetId)?.name,
        card: result.priestReveal.card,
      });
    }

    const roundWinner = checkRoundEnd(state);
    if (roundWinner) { endRound(room, roundWinner); return; }
    nextTurn(state);
    broadcastGameState(room);
  });

  socket.on('next_round', ({ code }) => {
    const room = rooms[code];
    if (!room || room.host !== socket.id || !room.gameState?.roundOver) return;
    room.gameState = initGameState(room);
    broadcastGameState(room);
  });

  socket.on('chat_message', ({ code, msg }) => {
    const room = rooms[code];
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;
    io.to(code).emit('chat_message', { name: player.name, msg: msg.slice(0, 200) });
  });

  socket.on('disconnect', () => {
    for (const [code, room] of Object.entries(rooms)) {
      const idx = room.players.findIndex(p => p.id === socket.id);
      if (idx !== -1) {
        const name = room.players[idx].name;
        room.players.splice(idx, 1);
        if (room.players.length === 0) { delete rooms[code]; }
        else {
          if (room.host === socket.id) room.host = room.players[0].id;
          io.to(code).emit('room_updated', sanitizeRoom(room, room.host));
          io.to(code).emit('system_msg', { msg: `${name} abandonó la sala` });
        }
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Love Letter → http://localhost:${PORT}`));
