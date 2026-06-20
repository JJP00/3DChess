# 3D Chess — Backend Implementation

## Tech Stack

### Frontend (`apps/3dchess_front`)

| Layer              | Technology                     |
| ------------------ | ------------------------------ |
| **Framework**      | React 19                       |
| **Language**       | TypeScript 6                   |
| **Bundler**        | Vite 6                         |
| **3D Rendering**   | @react-three/fiber 9 + drei 10 |
| **3D Engine**      | Three.js 0.174                 |
| **Chess Engine**   | chess.js 1.4.0                 |
| **Debug UI**       | leva 0.10                      |
| **Shader Support** | vite-plugin-glsl               |

### Backend (`apps/3dchess_back`)

| Layer            | Technology                                         |
| ---------------- | -------------------------------------------------- |
| **Framework**    | NestJS 11                                          |
| **Runtime**      | Node.js                                            |
| **Language**     | TypeScript 5                                       |
| **HTTP Layer**   | Express (via @nestjs/platform-express)             |
| **Chess Engine** | chess.js 1.4.0                                     |
| **WebSocket**    | @nestjs/websockets + socket.io (to be added)       |
| **Database**     | SQLite via better-sqlite3 (active games + history) |
| **Testing**      | Jest 29 + Supertest 7                              |

---

## REST Endpoints

### `POST /games` — Create a game

Creates a new game and assigns the creator as White.

**Request:**

```json
{
  "nickname": "Alice"
}
```

**Response `201`:**

```json
{
  "gameId": "abc123",
  "color": "white",
  "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  "token": "V1StGXR8_Z5jdHi6B"
}
```

---

### `GET /games` — List active games

Returns all games waiting for a second player (lobby).

**Response `200`:**

```json
[
  {
    "gameId": "abc123",
    "nickname": "Alice",
    "createdAt": "2025-06-18T10:30:00Z"
  }
]
```

---

### `POST /games/{id}/join` — Join a game

Assigns the joining player as Black.

**Request:**

```json
{
  "nickname": "Bob"
}
```

**Response `200`:**

```json
{
  "gameId": "abc123",
  "color": "black",
  "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  "token": "W2TuHxR9_A6keiJ7C"
}
```

**Errors:**

- `404` — Game not found
- `409` — Game already has 2 players

---

### `GET /games/{id}/state` — Current game state

Returns the full game state. Used for reconnection after page refresh or network loss.

**Response `200`:**

```json
{
  "gameId": "abc123",
  "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
  "turn": "black",
  "players": {
    "white": "Alice",
    "black": "Bob"
  },
  "check": false,
  "checkmate": false,
  "stalemate": false,
  "draw": false,
  "gameOver": false,
  "moveCount": 1,
  "pendingDrawOffer": null
}
```

**Errors:**

- `404` — Game not found

---

### `GET /games/{id}/history` — Move history for a game

Returns the ordered list of moves played in the game.

**Response `200`:**

```json
{
  "gameId": "abc123",
  "moves": [
    { "san": "e4", "from": "e2", "to": "e4", "color": "white" },
    { "san": "e5", "from": "e7", "to": "e5", "color": "black" }
  ],
  "pgn": "1. e4 e5"
}
```

**Errors:**

- `404` — Game not found

---

### `DELETE /games/{id}` — Cancel a waiting game

Cancels a game that hasn't started yet (status = 'waiting'). Only the creator can cancel.

**Request:**

```json
{
  "nickname": "Alice",
  "token": "V1StGXR8_Z5jdHi6B"
}
```

**Response `200`:**

```json
{
  "message": "Game cancelled",
  "gameId": "abc123"
}
```

**Errors:**

- `404` — Game not found
- `403` — Not the game creator (token mismatch)
- `409` — Game already active or finished (cannot cancel)

**Server cleanup on cancel:**

```typescript
// Delete from SQLite
db.prepare(`DELETE FROM games WHERE gameId = ?`).run(gameId);
db.prepare(`DELETE FROM moves WHERE gameId = ?`).run(gameId);

// Cleanup in-memory state
gameSockets.get(gameId)?.forEach((s) => {
  socketToGame.delete(s);
  s.leave(gameId);
});
gameSockets.delete(gameId);
chessInstances.delete(gameId);
pendingDrawOffers.delete(gameId);
for (const [token, data] of tokenToPlayer) {
  if (data.gameId === gameId) tokenToPlayer.delete(token);
}
```

---

### `POST /games/{id}/resign` — Resign from a game

A player voluntarily forfeits the game. The opponent wins.

**Request:**

```json
{
  "nickname": "Alice",
  "token": "V1StGXR8_Z5jdHi6B"
}
```

**Response `200`:**

```json
{
  "gameId": "abc123",
  "result": "resignation",
  "winner": "black",
  "message": "Alice resigned"
}
```

**Errors:**

- `404` — Game not found
- `403` — Player not in this game
- `409` — Game not active or already finished

---

### `GET /games/history` — Past games

Returns a list of completed games (checkmate, stalemate, draw, or forfeit).

**Query parameters:**

- `player` (optional) — Filter by nickname
- `limit` (optional, default: 20) — Max results
- `offset` (optional, default: 0) — Pagination offset

**Example:** `GET /games/history?player=Alice&limit=10&offset=0`

**Response `200`:**

```json
[
  {
    "gameId": "xyz789",
    "white": "Alice",
    "black": "Bob",
    "result": "checkmate",
    "winner": "white",
    "moveCount": 42,
    "finishedAt": "2025-06-18T11:45:00Z"
  }
]
```

---

## WebSocket — Real-time Gameplay

### Connection

```
ws://host/ws?gameId={id}&nickname={name}
```

On connection, the server:

1. Looks up the game room by `gameId`
2. Identifies the player by `nickname`
3. Replaces any previous dead socket for that player (reconnection)
4. Sends the current game state if the game is already in progress

### Client → Server Messages

#### Move

```json
{
  "type": "move",
  "from": "e2",
  "to": "e4",
  "promotion": "q"
}
```

`promotion` is optional. Only required when a pawn reaches the last rank. Values: `"q"`, `"r"`, `"b"`, `"n"`.

#### Draw offer

```json
{
  "type": "draw_offer"
}
```

#### Draw response

```json
{
  "type": "draw_response",
  "accept": true
}
```

`accept` is required. `true` = accept, `false` = decline.

---

### Server → Client Messages

#### `move` — A legal move was made

```json
{
  "type": "move",
  "from": "e2",
  "to": "e4",
  "san": "e4",
  "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
  "turn": "black",
  "check": false,
  "checkmate": false,
  "stalemate": false,
  "draw": false,
  "gameOver": false
}
```

#### `game_ready` — Both players connected, game can start

```json
{
  "type": "game_ready",
  "players": {
    "white": "Alice",
    "black": "Bob"
  },
  "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
}
```

#### `player_joined` — Second player connected

```json
{
  "type": "player_joined",
  "nickname": "Bob",
  "color": "black"
}
```

Sent **only to Player A** (the game creator). Player B already knows they joined (they just received the REST response), so this message is not broadcast to them.

#### `game_over` — Game ended

```json
{
  "type": "game_over",
  "result": "checkmate",
  "winner": "white",
  "fen": "...",
  "moveCount": 42,
  "message": "White wins by checkmate"
}
```

Possible `result` values: `"checkmate"`, `"stalemate"`, `"draw"`, `"resignation"`, `"timeout"`.

#### `error` — Rejected action

```json
{
  "type": "error",
  "message": "Illegal move"
}
```

#### Draw-related errors

| Scenario                                              | Error message                                |
| ----------------------------------------------------- | -------------------------------------------- |
| Draw offer when game is still waiting (only 1 player) | `"Cannot offer draw — waiting for opponent"` |
| Draw offer when one already pending                   | `"Draw offer already pending"`               |
| Draw response when none exists                        | `"No pending draw offer"`                    |
| Player responds to their own offer                    | `"Cannot respond to your own draw offer"`    |
| Non-participant sends action                          | `"Not a player in this game"`                |

#### `state_sync` — Full state sent on reconnection

```json
{
  "type": "state_sync",
  "gameId": "abc123",
  "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
  "turn": "black",
  "players": {
    "white": "Alice",
    "black": "Bob"
  },
  "check": false,
  "checkmate": false,
  "stalemate": false,
  "draw": false,
  "gameOver": false,
  "moveCount": 1,
  "moves": [{ "san": "e4", "from": "e2", "to": "e4" }],
  "pendingDrawOffer": null
}
```

#### `draw_offer` — A player offers a draw

```json
{
  "type": "draw_offer",
  "offeredBy": "Alice"
}
```

Broadcast to **both** players. The recipient shows accept/decline UI. The offerer sees "Draw offered — waiting for response."

#### `draw_offer_cancelled` — A pending draw offer was cancelled

```json
{
  "type": "draw_offer_cancelled",
  "reason": "move_made",
  "cancelledBy": "Bob"
}
```

Triggered when:

- The offering player makes a move (implicitly withdraws the offer)
- The opponent makes a move (implicitly declines the offer)
- The game ends (checkmate, resignation, etc.)

#### `draw_response` — A player accepts or declines a draw

```json
{
  "type": "draw_response",
  "accepted": true,
  "respondedBy": "Bob"
}
```

If `accepted: true`, this is followed by a `game_over` message with `result: "draw"`.
If `accepted: false`, the game continues normally.

---

## Flow Process

### Game Creation & Joining

```
┌──────────┐                          ┌──────────┐
│ Player A │                          │  Server  │
└────┬─────┘                          └────┬─────┘
     │                                     │
     │  POST /games { nickname: "Alice" }  │
     │ ──────────────────────────────────► │
     │                                     │  Create game, init chess.js
     │  { gameId: "abc", color: "white" }  │  Store room in memory
     │ ◄────────────────────────────────── │
     │                                     │
     │  WS connect ?gameId=abc&nickname=A  │
     │ ──────────────────────────────────► │
     │                                     │  Attach socket to room
     │                                     │
     └                                     │
                                           │
┌──────────┐                               │
│ Player B │                               │
└────┬─────┘                               │
     │                                     │
     │  GET /games  (see "abc" in lobby)   │
     │ ──────────────────────────────────► │
     │  [ { gameId: "abc", nickname: "Alice" } ]
     │ ◄────────────────────────────────── │
     │                                     │
     │  POST /games/abc/join { nickname: "Bob" }
     │ ──────────────────────────────────► │
     │  { color: "black" }                 │  Assign Black
     │ ◄────────────────────────────────── │
     │                                     │
     │  WS connect ?gameId=abc&nickname=B  │
     │ ──────────────────────────────────► │
     │                                     │  Attach socket, room full
     │  ◄── { type: "player_joined" } ──── │  → broadcast to A
     │  ◄── { type: "game_ready" } ─────── │  → broadcast to A + B
     │                                     │
     └                                     │
```

### Gameplay (Moves)

```
┌──────────┐                          ┌──────────┐                          ┌──────────┐
│ Player A │                          │  Server  │                          │ Player B │
│ (White)  │                          │          │                          │ (Black)  │
└────┬─────┘                          └────┬─────┘                          └────┬─────┘
     │                                     │                                     │
     │  { type: "move", from: "e2", to: "e4" }                                  │
     │ ─────────────────────────────────► │                                     │
     │                                     │                                     │
     │                                     │  chess.move({ from: "e2", to: "e4" })
     │                                     │  → legal, update state             │
     │                                     │                                     │
     │  ◄── { type: "move", fen, ... } ── │ ─── { type: "move", fen, ... } ──► │
     │                                     │                                     │
     │  Update local board                 │     Update local board              │
     │                                     │                                     │
     │                                     │                                     │
     │                                     │  ◄── { type: "move", from: "e7", to: "e5" }
     │                                     │ ────────────────────────────────────│
     │                                     │                                     │
     │                                     │  chess.move({ from: "e7", to: "e5" })
     │                                     │  → legal                           │
     │                                     │                                     │
     │  ◄── { type: "move", fen, ... } ── │ ─── { type: "move", fen, ... } ──► │
     │                                     │                                     │
     └                                     │                                     └
```

### Reconnection

```
┌──────────┐                          ┌──────────┐
│ Player B │                          │  Server  │
│(refreshes)│                         │          │
└────┬─────┘                          └────┬─────┘
     │                                     │
     │  ✕ WebSocket disconnected           │
     │ ──────────────────────────────────► │  Detect socket close
     │                                     │  Mark player as disconnected
     │                                     │  (game stays alive, grace period)
     │                                     │
     │  WS connect ?gameId=abc&nickname=B  │
     │ ──────────────────────────────────► │
     │                                     │  Find existing room
     │                                     │  Match nickname → replace socket
     │  ◄── { type: "state_sync", fen } ──│  Send full current state
     │                                     │
     │  Rebuild board from FEN             │
     └                                     │
```

### Game Over

```
┌──────────┐                          ┌──────────┐                          ┌──────────┐
│ Player A │                          │  Server  │                          │ Player B │
└────┬─────┘                          └────┬─────┘                          └────┬─────┘
     │                                     │                                     │
     │  { type: "move", ... }  (checkmate) │                                     │
     │ ─────────────────────────────────► │                                     │
     │                                     │  chess.move() → checkmate detected │
     │                                     │                                     │
     │                                     │  UPDATE games SET status='finished' │
     │                                     │  result=?, winner=?, finishedAt=?   │
     │                                     │                                     │
     │  ◄── { type: "game_over" } ─────── │ ─── { type: "game_over" } ───────► │
     │                                     │                                     │
     │  Show "White wins!" UI              │     Show "White wins!" UI          │
     └                                     │                                     └
```

### Draw Offer Lifecycle

```
┌──────────┐                          ┌──────────┐                          ┌──────────┐
│ Player A │                          │  Server  │                          │ Player B │
└────┬─────┘                          └────┬─────┘                          └────┬─────┘
     │                                     │                                     │
     │  { type: "draw_offer" }             │                                     │
     │ ─────────────────────────────────► │                                     │
     │                                     │  Store pendingDrawOffers[gameId]    │
     │                                     │                                     │
     │  ◄── { type: "draw_offer" } ────── │ ─── { type: "draw_offer" } ──────► │
     │  (shows "Waiting...")               │                                     │  (shows Accept/Decline)
     │                                     │                                     │
     ├─────────────────────────────────────┼─────────────────────────────────────┤
     │                                     │                                     │
     │  PATH 1: Accept                     │                                     │
     │                                     │  ◄── { type: "draw_response",      │
     │                                     │       accept: true } ──────────────│
     │                                     │                                     │
     │                                     │  Clear pendingDrawOffers[gameId]    │
     │                                     │  UPDATE games SET status='finished' │
     │                                     │                                     │
     │  ◄── { type: "draw_response",      │ ─── { type: "draw_response",       │
     │       accepted: true } ────────────│       accepted: true } ────────────►│
     │                                     │                                     │
     │  ◄── { type: "game_over",          │ ─── { type: "game_over",           │
     │       result: "draw" } ────────────│       result: "draw" } ────────────►│
     │                                     │                                     │
     ├─────────────────────────────────────┼─────────────────────────────────────┤
     │                                     │                                     │
     │  PATH 2: Decline                    │                                     │
     │                                     │  ◄── { type: "draw_response",      │
     │                                     │       accept: false } ─────────────│
     │                                     │                                     │
     │                                     │  Clear pendingDrawOffers[gameId]    │
     │                                     │                                     │
     │  ◄── { type: "draw_response",      │ ─── { type: "draw_response",       │
     │       accepted: false } ───────────│       accepted: false } ───────────►│
     │  (game continues)                   │                                     │  (game continues)
     │                                     │                                     │
     ├─────────────────────────────────────┼─────────────────────────────────────┤
     │                                     │                                     │
     │  PATH 3: Move made (implicit cancel)│                                    │
     │                                     │                                     │
     │  { type: "move", from: "d2", to: "d4" }                                  │
     │ ─────────────────────────────────► │                                     │
     │                                     │  Clear pendingDrawOffers[gameId]    │
     │                                     │  Process move normally              │
     │                                     │                                     │
     │  ◄── { type: "draw_offer_cancelled"│ ─── { type: "draw_offer_cancelled" │
     │       reason: "move_made" } ───────│       reason: "move_made" } ───────►│
     │  ◄── { type: "move", fen, ... } ──│ ─── { type: "move", fen, ... } ───►│
     │                                     │                                     │
      └                                     │                                     └
```

---

## Server Architecture

### Data Persistence — SQLite

All game data (active and completed) lives in a single SQLite database. No migration step needed — game over is just a status update.

#### Schema

```sql
CREATE TABLE games (
  gameId TEXT PRIMARY KEY,
  white TEXT,
  black TEXT,
  fen TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn TEXT,
  status TEXT NOT NULL DEFAULT 'waiting',  -- 'waiting' | 'active' | 'finished'
  result TEXT,                              -- 'checkmate' | 'stalemate' | 'draw' | 'resignation' | 'timeout' | null
  winner TEXT,                              -- 'white' | 'black' | null (draws)
  moveCount INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  finishedAt TEXT,
  lastActivityAt TEXT NOT NULL  -- Updated on every move, resign, draw action
);

CREATE TABLE moves (
  gameId TEXT NOT NULL,
  moveIndex INTEGER NOT NULL,
  san TEXT NOT NULL,
  fromSquare TEXT NOT NULL,
  toSquare TEXT NOT NULL,
  color TEXT NOT NULL,
  promotion TEXT,
  PRIMARY KEY (gameId, moveIndex),
  FOREIGN KEY (gameId) REFERENCES games(gameId)
);
```

#### Indexes

```sql
CREATE INDEX idx_games_status ON games(status);
CREATE INDEX idx_games_history ON games(status, finishedAt);
CREATE INDEX idx_games_white ON games(white);
CREATE INDEX idx_games_black ON games(black);
```

#### Field Naming Convention

| Layer                 | Naming                   | Rationale                              |
| --------------------- | ------------------------ | -------------------------------------- |
| SQLite columns        | `fromSquare`, `toSquare` | `from` and `to` are SQL reserved words |
| TypeScript interfaces | `from`, `to`             | Matches chess.js API                   |
| WebSocket messages    | `from`, `to`             | Matches client-side chess.js           |
| REST responses        | `from`, `to`             | Consistent with WebSocket              |

The database service layer maps between `from`/`to` (TypeScript) and `fromSquare`/`toSquare` (SQL).

#### Why SQLite?

| Concern                 | Detail                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------- |
| **Zero infrastructure** | File-based. No server process, no configuration, no hosting cost.                     |
| **Crash recovery**      | On restart, load all games WHERE status != 'finished' into memory. Done.              |
| **No migration**        | Game over = `UPDATE games SET status = 'finished'`. Single atomic write.              |
| **Performance**         | `better-sqlite3` handles 100,000+ writes/second. Chess moves every 5-30s are trivial. |
| **ACID**                | Transactions ensure move + game state update are atomic.                              |
| **Deployment**          | One file (`chess.db`). Copy it to back up everything.                                 |

#### Operations

```typescript
import Database from 'better-sqlite3';
const db = new Database('chess.db');

// Create game
db.prepare(
  `INSERT INTO games (gameId, white, fen, status, createdAt, lastActivityAt)
  VALUES (?, ?, ?, 'waiting', ?, ?)`,
).run(gameId, nickname, START_FEN, new Date().toISOString(), new Date().toISOString());

// Join game
db.prepare(
  `UPDATE games SET black = ?, status = 'active', lastActivityAt = ? WHERE gameId = ?`,
).run(nickname, new Date().toISOString(), gameId);

// Record move (within transaction)
const recordMove = db.transaction((gameId: string, move: MoveRecord, fen: string, pgn: string) => {
  db.prepare(
    `INSERT INTO moves (gameId, moveIndex, san, fromSquare, toSquare, color, promotion)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(gameId, move.index, move.san, move.from, move.to, move.color, move.promotion);
  db.prepare(
    `UPDATE games SET fen = ?, pgn = ?, moveCount = moveCount + 1, lastActivityAt = ? WHERE gameId = ?`,
  ).run(fen, pgn, new Date().toISOString(), gameId);
});

// Game over
db.prepare(
  `UPDATE games SET status = 'finished', result = ?, winner = ?, finishedAt = ?, lastActivityAt = ?
  WHERE gameId = ?`,
).run(result, winner, new Date().toISOString(), new Date().toISOString(), gameId);

// Lobby (waiting games)
const lobby = db
  .prepare(`SELECT gameId, white, createdAt FROM games WHERE status = 'waiting'`)
  .all();

// Crash recovery
const activeGames = db.prepare(`SELECT * FROM games WHERE status != 'finished'`).all();
```

### Game Over Flow

```typescript
function handleGameOver(gameId: string, result: string, winner: string | null) {
  // Single atomic update — no migration needed
  db.prepare(
    `UPDATE games SET status = 'finished', result = ?, winner = ?, finishedAt = ?, lastActivityAt = ?
    WHERE gameId = ?`,
  ).run(result, winner, new Date().toISOString(), new Date().toISOString(), gameId);

  // Notify players
  broadcastToRoom(gameId, { type: 'game_over', result, winner });

  // Cleanup in-memory state
  gameSockets.get(gameId)?.forEach((s) => {
    socketToGame.delete(s);
    s.leave(gameId);
  });
  gameSockets.delete(gameId);
  chessInstances.delete(gameId);
  pendingDrawOffers.delete(gameId);
  for (const [token, data] of tokenToPlayer) {
    if (data.gameId === gameId) tokenToPlayer.delete(token);
  }
}
```

### In-Memory Structures

SQLite stores persistent state. WebSocket connections and chess.js instances remain in memory (they can't be serialized to disk).

```typescript
// chess.js instances — rebuilt from FEN on server restart
const chessInstances = new Map<string, Chess>();

// WebSocket routing — unavoidable in-memory state
const socketToGame = new Map<Socket, string>();
const gameSockets = new Map<string, Socket[]>();

// Pending draw offers — ephemeral state, not persisted
const pendingDrawOffers = new Map<string, { offeredBy: string; offeredAt: number }>();

// Token → player mapping — for destructive operation auth
const tokenToPlayer = new Map<string, { gameId: string; nickname: string; color: string }>();
```

#### Crash Recovery Flow

```
Server restarts →
  1. Query: SELECT * FROM games WHERE status != 'finished'
  2. For each active game:
     a. Create new Chess instance
     b. If game.pgn exists: chess.loadPgn(game.pgn)
        Else (waiting game, no moves): chess.load(game.fen)
     c. Store in chessInstances map
  3. Players reconnect via WebSocket → server sends state_sync with FEN
  4. Waiting games (status = 'waiting') remain in lobby until joined
```

Note: `pendingDrawOffers` is purely in-memory and is lost on server restart. This is acceptable for a TFM — server restarts should be rare.

### NestJS Module Structure

```
src/
├── games/
│   ├── games.module.ts
│   ├── games.controller.ts      # REST endpoints
│   ├── games.service.ts         # Game logic, room management, SQLite queries
│   ├── games.gateway.ts         # WebSocket gateway
│   └── dto/
│       ├── create-game.dto.ts
│       └── join-game.dto.ts
├── database/
│   ├── database.module.ts
│   └── database.service.ts      # SQLite connection, schema init, crash recovery
└── common/
    └── interfaces/
        └── game.interfaces.ts   # Shared types
```

### Key Rules

1. **Server is authoritative.** The server's `chess.js` instance is the single source of truth. Client chess instances are for optimistic UI only.
2. **Never trust the client.** All move validation happens server-side.
3. **Turn enforcement.** Only accept moves from the player whose turn it is.
4. **SQLite for everything.** Active games and history share the same database. Game over is a status update, not a migration.
5. **Atomic moves.** Each move is wrapped in a SQLite transaction (INSERT move + UPDATE game state). No partial writes.
6. **Crash recovery.** On startup, rebuild all in-memory state (chess.js instances, socket maps) from SQLite. Games with `status != 'finished'` are restored.
7. **Reconnection grace period.** If a player disconnects, the game persists in SQLite. Opponent sees "waiting for reconnection" with a configurable timeout before forfeit.

### Authentication

For a TFM, full user registration is out of scope. Instead, use a lightweight token system for destructive operations:

**Nickname** — used for:

- WebSocket connection (`?gameId={id}&nickname={name}`)
- Moves, draw offers, draw responses
- Reconnection (server matches nickname to existing player slot)

**Token** — used for destructive operations:

- `DELETE /games/{id}` (cancel waiting game)
- `POST /games/{id}/resign` (forfeit game)

#### Token Flow

1. **Generate token** on `POST /games` and `POST /games/{id}/join`:

   ```typescript
   import { nanoid } from 'nanoid';
   const playerToken = nanoid(16);
   ```

2. **Return token** in response:

   ```json
   {
     "gameId": "abc123",
     "color": "white",
     "token": "V1StGXR8_Z5jdHi6B"
   }
   ```

3. **Client stores token** (e.g., in memory or sessionStorage) and sends it for destructive operations:

   ```json
   // DELETE /games/{id}
   { "nickname": "Alice", "token": "V1StGXR8_Z5jdHi6B" }

   // POST /games/{id}/resign
   { "nickname": "Alice", "token": "V1StGXR8_Z5jdHi6B" }
   ```

4. **Server validates** token matches the player before executing destructive action.

5. **Store token → player mapping** in memory:
   ```typescript
   const tokenToPlayer = new Map<string, { gameId: string; nickname: string; color: string }>();
   ```

This prevents impersonation for game-ending actions while keeping reconnection simple (nickname-based).
