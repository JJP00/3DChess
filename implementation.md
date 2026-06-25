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

## Service Methods — Transport Mapping

All gameplay logic lives in `IGameService`. The service layer (`GameService`) is implemented; controllers and the gateway that expose it are still mostly planned.

| Method                                             | REST | Socket.IO | Status                 | Notes                                             |
| -------------------------------------------------- | :--: | :-------: | ---------------------- | ------------------------------------------------- |
| `createGame(whitePlayerName)`                      |  ✓   |           | Wired in controller    | `POST /games` — returns `roomId` + `playerId`     |
| `joinGame(roomId, blackPlayerName)`                |  ✓   |           | Wired in controller    | `POST /games/{roomId}/join` — returns `playerId`  |
| `leaveGame(roomId, playerId)`                      |  ✓   |           | Implemented in service | `DELETE /games/{roomId}` — deletes waiting game   |
| `makeMove(roomId, playerId, from, to, promotion?)` |      |     ✓     | Implemented in service | Real-time with acknowledgement → `MoveResult`     |
| `offerDraw(roomId, playerId)`                      |      |     ✓     | Implemented in service | Real-time, broadcast to both players              |
| `respondToDraw(roomId, playerId, accept)`          |      |     ✓     | Implemented in service | Real-time, accept/decline                         |
| `resign(roomId, playerId)`                         |      |     ✓     | Implemented in service | Forfeit via WS (could also be REST with token)    |
| `getGameState(roomId)`                             |  ✓   |     ✓     | Wired in controller    | `GET /games/{roomId}/state` — WS for reconnection |
| `getGameHistory(roomId)`                           |  ✓   |           | Wired in controller    | `GET /games/{roomId}/history` — REST only         |
| `listGames(status?, limit?, offset?)`              |  ✓   |           | Wired in controller    | `GET /games` — lobby + history, paginated         |

### Why this split?

- **REST** for one-shot actions (create, join, list, history) and initial state fetch
- **Socket.IO** for real-time gameplay (move, draw, resign) — acknowledgements give request/reply semantics over the persistent connection
- **Both** for `getGameState` — REST serves the first page load; WS delivers `state_sync` on reconnect

> **Note:** Only `GET /` is wired to a controller today. The `GameService` methods above are callable from tests or future controllers/gateways but are not yet exposed over HTTP or WebSocket.

---

## REST Endpoints

> **Implementation status:** Only `GET /` is wired in `AppController`. All `/games/*` endpoints below are planned and rely on the already-implemented `GameService`.

### `POST /games` — Create a game (planned)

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

### `GET /games` — List games (lobby/history) (planned)

Returns paginated games. Filter by status: `waiting` (lobby), `active` (in-progress), `finished` (history).

**Query parameters:**

- `status` (optional) — Filter: `'waiting'`, `'active'`, `'finished'`
- `limit` (optional, default: 20) — Max results per page
- `offset` (optional, default: 0) — Pagination offset

**Example:** `GET /games?status=waiting&limit=10&offset=0`

**Response `200`:**

```json
{
  "items": [
    {
      "gameId": "abc123",
      "players": { "white": "Alice" },
      "status": "waiting",
      "createdAt": "2025-06-18T10:30:00Z"
    }
  ],
  "total": 42,
  "limit": 10,
  "offset": 0
}
```

---

### `POST /games/{id}/join` — Join a game (planned)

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

### `GET /games/{id}/state` — Current game state (planned)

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

### `GET /games/{id}/history` — Move history for a game (planned)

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

### `DELETE /games/{id}` — Cancel a waiting game (planned)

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

### `GET /games/history` — Past games (planned)

Convenience alias for `GET /games?status=finished`. Accepts the same `limit`/`offset` pagination parameters.

**Query parameters:**

- `limit` (optional, default: 20) — Max results
- `offset` (optional, default: 0) — Pagination offset

**Response `200`:**

```json
{
  "items": [
    {
      "gameId": "xyz789",
      "players": { "white": "Alice", "black": "Bob" },
      "result": "checkmate",
      "winner": "white",
      "moveCount": 42,
      "finishedAt": "2025-06-18T11:45:00Z"
    }
  ],
  "total": 128,
  "limit": 10,
  "offset": 0
}
```

---

## WebSocket — Real-time Gameplay (planned)

Planned to use **Socket.IO** (`@nestjs/platform-socket.io`) with **acknowledgements** (request/reply pattern). The gateway will call `IGameService` methods — same service as the future REST controllers. Not implemented yet.

```typescript
@WebSocketGateway({
  cors: { origin: 'http://localhost:5173' },
  namespace: 'game',
})
export class GameGateway {
  constructor(private readonly gameService: IGameService) {}

  @SubscribeMessage('move')
  async handleMove(
    client: Socket,
    [data, callback]: [MovePayload, Function],
  ) {
    const result = await this.gameService.makeMove(...);
    callback(result.isLeft() ? { error: result.value.errorMessage } : result.value);
  }
}
```

Rooms map `roomId → socket.join(roomId)`. Reconnection via `connectionStateRecovery` (Socket.IO v4.6+).

### Connection

```
ws://host/game
```

On connection, the client sends a `join` event with the room code. The server identifies the player by their stored `playerId` (UUID) — no nickname matching needed since the UUID survives DB roundtrips.

```typescript
socket.emit('join', { roomId: 'ABC12345', playerId: 'uuid-...' }, (res) => {
  if (res.error) showError(res.error);
  // res contains current GameState for reconnection
});
```

The gateway validates `playerId` against `whitePlayerId`/`blackPlayerId` in the entity. Reconnection is automatic — same `playerId` gets the same spot.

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

#### Resign

```json
{
  "type": "resign"
}
```

No extra data needed — the server identifies the player from their socket's `playerId`.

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
CREATE TABLE game_entity (
  id TEXT PRIMARY KEY,              -- UUID, internal identity
  roomId TEXT NOT NULL,             -- 8-char public room code (e.g. "ABC12345")
  whitePlayer TEXT NOT NULL,        -- Display name
  whitePlayerId TEXT NOT NULL,      -- Player UUID (survives roundtrips)
  blackPlayer TEXT,                 -- Display name (null until joined)
  blackPlayerId TEXT,               -- Player UUID (null until joined)
  fen TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn TEXT,                         -- Full move history (null for waiting games)
  status TEXT NOT NULL DEFAULT 'waiting',  -- 'waiting' | 'active' | 'finished'
  result TEXT,                      -- 'checkmate' | 'stalemate' | 'draw' | 'resignation' | 'timeout' | null
  winner TEXT,                      -- 'white' | 'black' | null
  createdAt TEXT NOT NULL,
  finishedAt TEXT,
  lastActivityAt TEXT NOT NULL
);
```

No separate `moves` table — move history is encoded in `pgn`. The `Game.restore()` method reconstructs the full chess.js state from `pgn` (preferred) or `fen` (fallback).

#### Indexes

```sql
CREATE INDEX idx_game_status_created ON game_entity(status, createdAt);
CREATE INDEX idx_game_status_activity ON game_entity(status, lastActivityAt);
CREATE INDEX idx_game_room_status ON game_entity(roomId, status);
```

#### Id Architecture

| Field             | Purpose                                                               | Unique?                                         |
| ----------------- | --------------------------------------------------------------------- | ----------------------------------------------- |
| `id` (UUID)       | Internal PK, aggregate identity, survives roundtrips via `GameMapper` | Yes (PK)                                        |
| `roomId` (8-char) | Human-readable code for sharing/joining                               | No (non-unique, collision handled at app level) |

Two IDs because:

- UUID guarantees no PK collision
- `roomId` is the user-facing identifier; keep it short and typable
- `findOneBy({ roomId })` returns one game — status differentiates if a rare collision occurs

#### Domain Enums

```typescript
export enum GameStatus {
  Waiting = 'waiting',
  Active = 'active',
  Finished = 'finished',
}
export enum GameResult {
  Checkmate = 'checkmate',
  Stalemate = 'stalemate',
  Draw = 'draw',
  Resignation = 'resignation',
  Timeout = 'timeout',
}
export enum PlayerColor {
  White = 'white',
  Black = 'black',
}
```

Used across all layers: domain aggregate `GameProps`, TypeORM entity, REST/webSocket DTOs, and the `GameMapper`.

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

### Game Over Flow

Game over is handled by the aggregate inside `move()` / `respondToDraw()` / `resign()` — sets `status = Finished`, `result`, `winner`, `finishedAt`. The service persists via `GameMapper.toPersistence()`. No separate cleanup — the gateway emits `game_over` to the room.

```typescript
// Inside Game.move():
if (this.props.chessBoard.isGameOver()) {
  this.props.status = GameStatus.Finished;
  this.props.finishedAt = new Date().toISOString();
  if (this.props.chessBoard.isCheckmate()) {
    this.props.result = GameResult.Checkmate;
    // The side that just moved delivered checkmate.
    // chessBoard.turn() is the loser (no legal moves remain).
    this.props.winner =
      this.props.chessBoard.turn() === 'w' ? PlayerColor.Black : PlayerColor.White;
  } else if (this.props.chessBoard.isStalemate()) {
    this.props.result = GameResult.Stalemate;
    this.props.winner = null;
  } else {
    this.props.result = GameResult.Draw;
    this.props.winner = null;
  }
}
```

### Crash Recovery

No manual recovery needed. TypeORM's `synchronize: true` creates tables on startup, and `MemoryTypeORMRepository.hydrateOnStartup()` reloads recent waiting/active games into the in-memory cache. Each request loads the aggregate from DB or cache (`GameMapper.toDomain`) → mutates → saves.

### NestJS Module Structure

Current layout (as implemented):

```
src/
├── domain/
│   ├── aggregates/
│   │   ├── Game.ts              # AggregateRoot — game lifecycle, move validation
│   │   └── Player.ts            # AggregateRoot — player name validation
│   ├── entity/
│   │   └── GameEntity.ts        # TypeORM entity (DB schema)
│   ├── interfaces/
│   │   └── game.interfaces.ts   # GameState, MoveResult, GameRestoreParams, MoveRecord
│   └── repository/
│       └── IGameRepository.ts   # Repository interface
├── application/
│   └── service/
│       ├── IGameService.ts      # Interface — all game operations
│       ├── Game.service.ts      # GameService — current implementation
│       └── app.service.ts       # Default NestJS hello endpoint
├── infrastructure/
│   ├── config/
│   │   └── database.module.ts   # TypeORM + better-sqlite3 setup
│   └── persistence/
│       ├── persistence.module.ts       # Repository provider wiring
│       ├── MemoryTypeORMRepository.ts  # Caching TypeORM repository
│       └── GameMapper.ts               # GameEntity ↔ Game aggregate
├── presentation/
│   └── controllers/
│       ├── app.controller.ts    # GET / (only endpoint wired today)
│       └── app.controller.spec.ts
└── shared/
    ├── ddd.ts                   # Entity<T>, AggregateRoot<T>, UniqueEntityID
    ├── domainError.ts           # DomainError, UnexpectedError, GameError, GameNotFound, InvalidGameStatus
    ├── either.ts                # Either<L, A> monad for error handling
    ├── enums.ts                 # GameStatus, GameResult, PlayerColor
    └── repository.ts
```

Planned but not yet created: `dto/`, `gateways/`, `GameController`.

#### DDD Layering

```
HTTP / WebSocket
    │
    ▼
Controller / Gateway  ── calls ──►  IGameService (interface)
                                         │
                                         ▼
                                   GameService
                                         │
                           ┌─────────────┼─────────────┐
                           ▼             ▼             ▼
                       GameMapper   IGameRepository   Game Aggregate
                       (mapping)    (MemoryTypeORMRepository)
                                      (TypeORM + in-memory cache)
```

**Service pattern** (all methods follow the same 3-step flow):

```typescript
async makeMove(...): Promise<Either<DomainError, MoveResult>> {
  // 1. Load aggregate from DB (or cache)
  const loaded = await this.loadGame(roomId);
  if (loaded.isLeft()) return left(loaded.value);

  const game = loaded.value;

  // 2. Call domain method (validates, mutates in-memory)
  const result = game.move(playerId, from, to, promotion);
  if (result.isLeft()) return left(result.value);

  // 3. Persist updated state (write-through cache + DB)
  const saveResult = await this.gameRepository.save(game);
  if (saveResult.isLeft()) return left(saveResult.value);
  return right(result.value);
}
```

**Future: Transactional wrapper** — wrap read→mutate→save in `dataSource.transaction()` so DB failures don't leave aggregate dirty. Discussed, deferred to later iteration.

**GameMapper** — single source of truth for `GameEntity ↔ Game` conversion:

```typescript
// DB → domain
GameMapper.toDomain(entity); // calls Game.restore() with stored data

// Domain → DB
GameMapper.toPersistence(game); // extracts state into Partial<GameEntity>
```

### In-Memory Structures

SQLite stores persistent state. Active and waiting games are also cached in memory by `MemoryTypeORMRepository` to avoid repeated DB round-trips:

- **Hydration:** on module init, the repository loads the most recent waiting/active games into a `Map<string, Game>`.
- **Write-through:** `save()` writes to the DB and updates the cache; finished games are evicted immediately.
- **Eviction:** a periodic sweep removes finished games and games idle for longer than `IDLE_TIMEOUT_MS` (10 minutes).

The `Game` aggregate and chess.js instance are rebuilt from DB on cache miss (via `GameMapper.toDomain`). Draw offers survive in the aggregate's `pendingDrawOffer` field and are persisted on every action.

Player tokens for destructive operations are planned but not yet implemented.

### Key Rules

1. **Server is authoritative.** The server's `Game` aggregate (backed by chess.js) is the single source of truth. Client chess instances are for optimistic UI only.
2. **Never trust the client.** All move validation happens server-side via `Game.move()`.
3. **Turn enforcement.** The aggregate checks `player.color !== chessBoard.turn()` before each move.
4. **SQLite for everything.** Active and finished games share the same database. Game over is a status update, not a migration.
5. **Service with in-memory cache.** `MemoryTypeORMRepository` keeps recent active/waiting games in memory for performance; persistence remains the source of truth.
6. **Player identity.** UUIDs survive DB roundtrips via `whitePlayerId`/`blackPlayerId`. Reconnection matches by UUID.
7. **Future: Transactions.** Move → save should be wrapped in `dataSource.transaction()` for atomicity.

### Authentication

For a TFM, full user registration is out of scope. A lightweight token system is planned for destructive operations:

**PlayerId (UUID)** — generated on game creation/join, stored in `whitePlayerId`/`blackPlayerId`. Used for:

- WebSocket reconnection (match by UUID)
- Move validation (`Game.findPlayerById`)
- All game actions (move, draw, resign)

**Token** — planned for destructive operations:

- `DELETE /games/{id}` (cancel waiting game)
- `POST /games/{id}/resign` (forfeit game)
