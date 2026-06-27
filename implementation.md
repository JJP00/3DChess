# 3D Chess — Backend Implementation

## Tech Stack

### Frontend (`apps/3dchess_front`)

| Layer              | Technology                     |
| ------------------ | ------------------------------ |
| **Framework**      | React 19                       |
| **Language**       | TypeScript                     |
| **Bundler**        | Vite 6                         |
| **3D Rendering**   | @react-three/fiber 9 + drei 10 |
| **3D Engine**      | Three.js 0.174                 |
| **Chess Engine**   | chess.js 1.4.0                 |
| **Debug UI**       | leva 0.10                      |
| **Shader Support** | vite-plugin-glsl               |

### Backend (`apps/3dchess_back`)

| Layer            | Technology                               |
| ---------------- | ---------------------------------------- |
| **Framework**    | NestJS 11                                |
| **Runtime**      | Node.js                                  |
| **Language**     | TypeScript 5                             |
| **HTTP Layer**   | Express (via @nestjs/platform-express)   |
| **Chess Engine** | chess.js 1.4.0                           |
| **WebSocket**    | @nestjs/websockets + socket.io 4.8       |
| **API Docs**     | Swagger (@nestjs/swagger) at `/api/docs` |
| **Database**     | SQLite via better-sqlite3 + TypeORM 0.3  |
| **Testing**      | Jest 29 + Supertest 7                    |

### Shared (`libs/shared`)

| Purpose                 | Contents                                       |
| ----------------------- | ---------------------------------------------- |
| **WS event constants**  | `WS` object — all client/server event names    |
| **WS type definitions** | `ClientToServerEvents`, `ServerToClientEvents` |
| **Shared types**        | `GameState`, `MoveResult`, `MoveRecord`, etc.  |
| **Shared enums**        | `GameStatus`, `GameResult`, `PlayerColor`      |

---

## Service Methods — Transport Mapping

All 10 `IGameService` methods are implemented in `GameService` and exposed through controllers and/or the WebSocket gateway.

| Method                                             | REST                     | Socket.IO             | Notes                                           |
| -------------------------------------------------- | ------------------------ | --------------------- | ----------------------------------------------- |
| `createGame(whitePlayerName)`                      | `POST /games`            |                       | Returns `roomId` + `playerId` (UUID)            |
| `joinGame(roomId, blackPlayerName)`                | `POST /games/:id/join`   |                       | Returns `roomId` + `playerId` (UUID)            |
| `leaveGame(roomId, playerId)`                      | `POST /games/:id/leave`  |                       | Only white can leave a waiting game             |
| `makeMove(roomId, playerId, from, to, promotion?)` |                          | `client:makeMove`     | Broadcasts `room:move` to room                  |
| `offerDraw(roomId, playerId)`                      |                          | `client:drawOffer`    | Sends `room:drawOffer` to rival                 |
| `respondToDraw(roomId, playerId, accept)`          |                          | `client:drawResponse` | Broadcasts `room:drawResponse` to room          |
| `resign(roomId, playerId)`                         |                          | `client:resignGame`   | Broadcasts `room:resign` to room                |
| `getGameState(roomId)`                             | `GET /games/:id`         | `client:getGameState` | REST for page load; WS `room:gameStateResponse` |
| `getGameHistory(roomId)`                           | `GET /games/:id/history` |                       | REST only                                       |
| `listGames(status?, limit?, offset?)`              | `GET /games`             |                       | Paginated, filterable by status                 |

### Why this split?

- **REST** for one-shot actions (create, join, leave, list, history, state fetch)
- **Socket.IO** for real-time gameplay (move, draw, resign) and reconnection
- **Both** for `getGameState` — REST serves the first page load; WS for reconnection

---

## REST Endpoints

All 6 endpoints are implemented in `GameController` (`src/presentation/controllers/Game.controller.ts`) with full Swagger documentation via `@nestjs/swagger` decorators. Error responses use `throwHttpError()` which maps `DomainError` subtypes to appropriate HTTP status codes (404, 409, 422, 500).

### `POST /games` — Create a game

Creates a new game and assigns the creator as White. Status: `waiting`.

**Request:**

```json
{
  "playerName": "Alice"
}
```

**Response `201`:**

```json
{
  "roomId": "ABCD1234",
  "playerId": "00000000-0000-4000-8000-000000000001"
}
```

**Errors:** `422` (invalid name), `500` (server/repository error)

---

### `POST /games/:roomId/join` — Join a game

Assigns the joining player as Black. Game transitions to `active`.

**Request:**

```json
{
  "playerName": "Bob"
}
```

**Response `201`:**

```json
{
  "roomId": "ABCD1234",
  "playerId": "00000000-0000-4000-8000-000000000002"
}
```

**Errors:** `404` (room not found), `409` (game full/finished), `422` (invalid name), `500`

---

### `POST /games/:roomId/leave` — Leave a waiting game

Allows the white player to cancel a game that hasn't started yet (status = `waiting`).

**Request:**

```json
{
  "playerId": "00000000-0000-4000-8000-000000000001"
}
```

**Response `200`:**

```json
{
  "message": "Successfully left the game"
}
```

**Errors:** `404` (room not found), `409` (game not in waiting state or not white player), `500`

---

### `GET /games/:roomId` — Current game state

Returns the full game state. Used for reconnection after page refresh or network loss.

**Response `200`:**

```json
{
  "gameId": "ABCD1234",
  "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
  "turn": "b",
  "players": {
    "white": "Alice",
    "black": "Bob"
  },
  "playersId": {
    "white": "00000000-0000-4000-8000-000000000001",
    "black": "00000000-0000-4000-8000-000000000002"
  },
  "check": false,
  "checkmate": false,
  "stalemate": false,
  "draw": false,
  "gameOver": false,
  "moveCount": 1,
  "pendingDrawOffer": null,
  "status": "active",
  "createdAt": "2025-06-18T10:30:00.000Z",
  "lastActivityAt": "2025-06-18T10:35:00.000Z"
}
```

**Errors:** `404` (room not found), `500`

---

### `GET /games/:roomId/history` — Move history

Returns the ordered list of moves and the full PGN string.

**Response `200`:**

```json
{
  "moves": [
    { "san": "e4", "from": "e2", "to": "e4", "color": "w" },
    { "san": "e5", "from": "e7", "to": "e5", "color": "b" }
  ],
  "pgn": "1. e4 e5"
}
```

**Errors:** `404` (room not found), `500`

---

### `GET /games` — List games (lobby/history)

Paginated list of games, optionally filtered by status.

**Query parameters:**

- `status` (optional) — Filter: `waiting`, `active`, `finished`
- `limit` (optional, default: 20) — Max results per page
- `offset` (optional, default: 0) — Pagination offset

**Example:** `GET /games?status=waiting&limit=10&offset=0`

**Response `200`:**

```json
{
  "items": [
    {
      "gameId": "ABCD1234",
      "players": { "white": "Alice" },
      "status": "waiting",
      "createdAt": "2025-06-18T10:30:00.000Z"
    }
  ],
  "total": 42,
  "limit": 10,
  "offset": 0
}
```

**Errors:** `500`

---

## WebSocket — Real-time Gameplay

Implemented in `GameRoomGateway` (`src/presentation/gateway/GameRoom.gateway.ts`). Uses Socket.IO on namespace `/games` with CORS enabled. All handlers call `IGameService` methods — the same service as the REST controller. Errors are mapped via `emitWsError()` to `room:error` events.

### Connection

```
ws://host/games
```

Socket.IO namespace: `/games`. On connect, the client sends `client:joinRoom` with their `roomId` and `playerId` (UUID from REST response). The gateway validates the playerId against the room's `whitePlayerId`/`blackPlayerId`, prevents duplicate connections, and emits either `room:ready` (second player joins) or `room:waiting` (first player joins). Reconnection is automatic — same `playerId` gets the same spot. Disconnected sockets broadcast `room:playerDisconnect` to the room.

### Lifecycle Hooks

| Hook               | Behavior                                               |
| ------------------ | ------------------------------------------------------ |
| `handleConnection` | Logs `Player connected: {socketId}`                    |
| `handleDisconnect` | Logs disconnect, emits `room:playerDisconnect` to room |

### Client → Server Events

| Event                 | Payload                                      | Handler              | Description                    |
| --------------------- | -------------------------------------------- | -------------------- | ------------------------------ |
| `client:joinRoom`     | `{ roomId, playerId }`                       | `handleJoinRoom`     | Validate and join a game room  |
| `client:makeMove`     | `{ roomId, playerId, from, to, promotion? }` | `handleMakeMove`     | Play a move on the board       |
| `client:drawOffer`    | `{ roomId, playerId }`                       | `handleDrawOffer`    | Offer a draw to the opponent   |
| `client:drawResponse` | `{ roomId, playerId, accept }`               | `handleDrawResponse` | Accept or decline a draw offer |
| `client:resignGame`   | `{ roomId, playerId }`                       | `handlePlayerResign` | Resign from the game           |
| `client:getGameState` | `{ roomId }`                                 | `handleGetGameState` | Request current game state     |

### Server → Client Events

| Event                    | Payload                                              | Description                         |
| ------------------------ | ---------------------------------------------------- | ----------------------------------- |
| `room:error`             | `{ message: string }`                                | Rejected action or server error     |
| `room:ready`             | `GameState`                                          | Both players connected, game starts |
| `room:waiting`           | `GameState`                                          | First player joined, waiting        |
| `room:playerDisconnect`  | `{ playerId: string }`                               | A player disconnected               |
| `room:move`              | `MoveResult` (san, from, to, fen, turn, check, etc.) | A legal move was made               |
| `room:drawOffer`         | `{ roomId, offeredBy, offeredAt }`                   | Opponent offered a draw             |
| `room:drawResponse`      | `GameState`                                          | Draw was accepted or declined       |
| `room:resign`            | `GameState`                                          | A player resigned                   |
| `room:gameStateResponse` | `GameState`                                          | Full state (reconnection)           |

### Error Mapping

`emitWsError()` maps domain errors to `room:error` with contextual messages:

| Domain Error            | Message                                    |
| ----------------------- | ------------------------------------------ |
| `GameNotFound`          | `errorMessage` or `"Game room not found."` |
| `GameError`             | `errorMessage` or `"Invalid game action."` |
| `InvalidGameStatus`     | `errorMessage` or `"Invalid game action."` |
| `PlayerValidationError` | `errorMessage` or `"Invalid player data."` |
| `RepositoryError`       | Fallback message from handler              |

---

## Server Architecture

### Data Persistence — SQLite

All game data (active and completed) lives in a single SQLite database at `apps/3dchess_back/data/3dchess.sqlite`. No migration step needed — game over is just a status update. TypeORM's `synchronize: true` creates the schema on startup.

#### Schema

```sql
CREATE TABLE game_entity (
  id TEXT PRIMARY KEY,              -- UUID, internal identity
  roomId TEXT NOT NULL,             -- 8-char public room code (e.g. "ABCD1234")
  whitePlayer TEXT NOT NULL,        -- Display name
  whitePlayerId TEXT NOT NULL,      -- Player UUID (survives roundtrips)
  blackPlayer TEXT,                 -- Display name (null until joined)
  blackPlayerId TEXT,               -- Player UUID (null until joined)
  fen TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn TEXT,                         -- Full move history (null for waiting games)
  status TEXT NOT NULL DEFAULT 'waiting',  -- 'waiting' | 'active' | 'finished'
  result TEXT,                      -- 'checkmate' | 'stalemate' | 'draw' | 'resignation' | 'timeout' | null
  winner TEXT,                      -- 'w' | 'b' (PlayerColor values) | null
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

#### ID Architecture

| Field             | Purpose                                                               | Unique?                                          |
| ----------------- | --------------------------------------------------------------------- | ------------------------------------------------ |
| `id` (UUID)       | Internal PK, aggregate identity, survives roundtrips via `GameMapper` | Yes (PK)                                         |
| `roomId` (8-char) | Human-readable code for sharing/joining (`nanoid` generated)          | No (non-unique, collisions handled at app level) |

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
  White = 'w',
  Black = 'b',
}
```

Used across all layers: domain aggregate `GameProps`, TypeORM entity, REST/WS DTOs, the `GameMapper`, and the shared library (`libs/shared`).

#### Why SQLite?

| Concern                 | Detail                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------- |
| **Zero infrastructure** | File-based. No server process, no configuration, no hosting cost.                     |
| **Crash recovery**      | On restart, load all games WHERE status != 'finished' into memory. Done.              |
| **No migration**        | Game over = `UPDATE games SET status = 'finished'`. Single atomic write.              |
| **Performance**         | `better-sqlite3` handles 100,000+ writes/second. Chess moves every 5-30s are trivial. |
| **ACID**                | Transactions ensure move + game state update are atomic.                              |
| **Deployment**          | One file (`3dchess.sqlite`). Copy it to back up everything.                           |

### Game Over Flow

Game over is handled by the aggregate inside `move()` / `respondToDraw()` / `resign()` — sets `status = Finished`, `result`, `winner`, `finishedAt`. The service persists via `GameMapper.toPersistence()`. The gateway broadcasts the updated `GameState` to the room.

```typescript
// Inside Game.move():
if (this.props.chessBoard.isGameOver()) {
  this.props.status = GameStatus.Finished;
  this.props.finishedAt = new Date().toISOString();
  if (this.props.chessBoard.isCheckmate()) {
    this.props.result = GameResult.Checkmate;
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

### Module Structure

Current layout (as implemented):

```
apps/3dchess_back/src/
├── main.ts                        # Bootstrap + Swagger setup at /api/docs
├── app.module.ts                  # Root module — wires everything
├── domain/
│   ├── aggregates/
│   │   ├── Game.ts                # AggregateRoot — game lifecycle, move validation
│   │   ├── Game.spec.ts
│   │   ├── Player.ts              # AggregateRoot — player name validation
│   │   └── Player.spec.ts
│   ├── entity/
│   │   └── GameEntity.ts          # TypeORM entity (DB schema + indexes)
│   ├── interfaces/
│   │   └── game.interfaces.ts     # Re-exports shared types
│   └── repository/
│       └── IGameRepository.ts     # Repository interface (7 methods)
├── application/
│   └── service/
│       ├── IGameService.ts        # Symbol token + interface (10 methods)
│       ├── Game.service.ts        # Implementation — 3-step load→mutate→save
│       ├── Game.service.spec.ts
│       └── app.service.ts
├── infrastructure/
│   ├── config/
│   │   └── database.module.ts     # TypeORM forRoot (better-sqlite3)
│   └── persistence/
│       ├── persistence.module.ts  # Wires IGameRepository token
│       ├── MemoryTypeORMRepository.ts  # Caching TypeORM repository
│       └── GameMapper.ts          # GameEntity ↔ Game aggregate
├── presentation/
│   ├── controllers/
│   │   ├── app.controller.ts      # GET /
│   │   ├── app.controller.spec.ts
│   │   ├── Game.controller.ts     # 6 REST endpoints with Swagger
│   │   └── Game.controller.spec.ts
│   ├── dto/
│   │   ├── DrawResponseDTO.ts
│   │   ├── GameHistoryDTO.ts
│   │   ├── GameStateDTO.ts
│   │   ├── LeaveGameDTO.ts
│   │   ├── LeaveGameResponseDTO.ts
│   │   ├── ListGamesQueryDTO.ts
│   │   ├── MoveDTO.ts
│   │   ├── MoveRecordDTO.ts
│   │   ├── PaginatedGamesDTO.ts
│   │   ├── PlayerNameDTO.ts
│   │   └── RoomPlayerDTO.ts
│   └── gateway/
│       ├── GameRoom.gateway.ts    # 7 WS event handlers + lifecycle hooks
│       └── GameRoom.gateway.spec.ts
└── shared/
    ├── ddd.ts                     # Entity<T>, AggregateRoot<T>, UniqueEntityID
    ├── domainError.ts             # DomainError + 6 error classes
    ├── either.ts                  # Either<L, A> monad for error handling
    ├── enums.ts                   # Re-exports GameStatus, GameResult, PlayerColor
    ├── httpErrorMapper.ts         # DomainError → NestJS HTTP exceptions
    ├── wsErrorMapper.ts           # DomainError → WebSocket error events
    └── repository.ts
```

**AppModule** (`app.module.ts`) registers all components directly:

```typescript
@Module({
  imports: [DatabaseModule, PersistenceModule],
  controllers: [AppController, GameController],
  providers: [AppService, { provide: IGameService, useClass: GameService }, GameRoomGateway],
})
export class AppModule {}
```

There is no `PresentationModule` — controllers, DTOs, and the gateway are flat under `AppModule`.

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

#### Shared Library (`libs/shared`)

Common types and constants shared between frontend and backend via the npm workspace `@3dchess/shared`:

```
libs/shared/src/
├── index.ts              # Barrel export
├── enums.ts              # GameStatus, GameResult, PlayerColor
├── game.types.ts         # GameState, MoveResult, MoveRecord, PaginatedGames, GameRestoreParams
└── gateway.types.ts      # WS event constants, ClientToServerEvents, ServerToClientEvents, payload types
```

Both sides pin `chess.js@1.4.0` so rule logic stays identical.

### In-Memory Structures

SQLite stores persistent state. Active and waiting games are also cached in memory by `MemoryTypeORMRepository` to avoid repeated DB round-trips:

- **Hydration:** on module init, the repository loads the most recent waiting/active games into a `Map<string, Game>`.
- **Write-through:** `save()` writes to the DB and updates the cache; finished games are evicted immediately.
- **Eviction:** a periodic sweep removes finished games and games idle for longer than `IDLE_TIMEOUT_MS` (10 minutes).

The `Game` aggregate and chess.js instance are rebuilt from DB on cache miss (via `GameMapper.toDomain`). Draw offers survive in the aggregate's `pendingDrawOffer` field and are persisted on every action.

### Key Rules

1. **Server is authoritative.** The server's `Game` aggregate (backed by chess.js) is the single source of truth. Client chess instances are for optimistic UI only.
2. **Never trust the client.** All move validation happens server-side via `Game.move()`.
3. **Turn enforcement.** The aggregate checks `player.color !== chessBoard.turn()` before each move.
4. **SQLite for everything.** Active and finished games share the same database. Game over is a status update, not a migration.
5. **Service with in-memory cache.** `MemoryTypeORMRepository` keeps recent active/waiting games in memory for performance; persistence remains the source of truth.
6. **Player identity.** UUIDs survive DB roundtrips via `whitePlayerId`/`blackPlayerId`. Reconnection matches by UUID.
7. **Error handling.** All service methods return `Either<DomainError, T>`. Controllers throw HTTP exceptions via `throwHttpError()`. Gateway emits `room:error` via `emitWsError()`.

### Authentication

For a TFM, full user registration is out of scope. Identity is UUID-based:

**PlayerId (UUID)** — generated on game creation/join, stored in `whitePlayerId`/`blackPlayerId`. Used for:

- WebSocket reconnection (match by UUID)
- Move validation (`Game.findPlayerById`)
- All game actions (move, draw, resign)
- Leave game authorization

No token system is implemented. The `POST /games/:id/leave` endpoint uses `playerId` for authorization (only the white player can leave a waiting game).
