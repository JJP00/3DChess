# 3D Chess — Backend Implementation

## Tech Stack

### Frontend (`apps/3dchess_front`)

| Layer              | Technology                     |
| ------------------ | ------------------------------ |
| **Framework**      | React 19                       |
| **Language**       | TypeScript 6                   |
| **Bundler**        | Vite 6                         |
| **Routing**        | react-router-dom 7             |
| **3D Rendering**   | @react-three/fiber 9 + drei 10 |
| **3D Engine**      | Three.js 0.174                 |
| **Animation**      | GSAP 3                         |
| **Chess Engine**   | chess.js 1.4.0                 |
| **WebSocket**      | socket.io-client 4.8           |
| **Shader Support** | vite-plugin-glsl               |

### Backend (`apps/3dchess_back`)

| Layer            | Technology                                  |
| ---------------- | ------------------------------------------- |
| **Framework**    | NestJS 11                                   |
| **Runtime**      | Node.js                                     |
| **Language**     | TypeScript 5                                |
| **HTTP Layer**   | Express (via @nestjs/platform-express)      |
| **Chess Engine** | chess.js 1.4.0                              |
| **WebSocket**    | @nestjs/websockets + socket.io 4.8          |
| **Config**       | @nestjs/config (CORS via env `CORS_ORIGIN`) |
| **API Docs**     | Swagger (@nestjs/swagger) at `/api/docs`    |
| **Database**     | SQLite via better-sqlite3 + TypeORM 0.3     |
| **Testing**      | Jest 29 + Supertest 7                       |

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

### Service Return Types

All `IGameService` methods return `Either<DomainError, T>`. The controller maps these to HTTP responses:

- `createGame` / `joinGame` service methods return `GameState`, but the controller extracts `{roomId, playerId}` into `RoomPlayerDTO` for the REST response.
- `leaveGame` returns `void`; the controller returns a confirmation message.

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

Implemented in `GameRoomGateway` (`src/presentation/gateway/GameRoom.gateway.ts`). Uses Socket.IO on namespace `/games`. CORS is enabled globally in `main.ts` via `app.enableCors()`. All handlers call `IGameService` methods — the same service as the REST controller. Errors are mapped via `emitWsError()` to `room:error` events.

### Connection

```
ws://host/games
```

Socket.IO namespace: `/games`. On connect, the client sends `client:joinRoom` with their `roomId` and `playerId` (UUID from REST response). The gateway validates the playerId against the room's `whitePlayerId`/`blackPlayerId`, prevents duplicate connections, and emits either `room:ready` (second player joins) or `room:waiting` (first player joins). Reconnection is automatic — same `playerId` gets the same spot. Disconnected sockets broadcast `room:playerDisconnect` to the room.

### Lifecycle Hooks

| Hook               | Behavior                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `handleConnection` | Logs `Player connected: {socket.id}`                                                                                         |
| `handleDisconnect` | Logs `Player disconnected: {socket.id}`, emits `room:playerDisconnect` (only if `client.data.roomId` and `playerId` are set) |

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
│   │   ├── RoomIdDTO.ts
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
  imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule, PersistenceModule],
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

---

# 3D Chess — Frontend Implementation

## Architecture Overview

The frontend is a single-page React 19 application rendered with React Three Fiber (R3F). The 3D scene lives inside `<Canvas>` (hosted by `AppLayout.tsx`), while HTML overlays (menus, buttons, game-over screen) are rendered as a **sibling** of `<Canvas>` via a `<DomOverlays>` component. This separation is critical: R3F uses a custom reconciler that maps JSX elements to THREE.js objects, so HTML elements (`<button>`, `<div>`) inside `<Canvas>` crash with `R3F: Button is not part of the THREE namespace`.

### App Tree

```
index.tsx
├── <GameContextProvider>                  # Global state (session, socket, UI state)
│   └── <CapturedPiecesProvider>          # Captured pieces tracking
│       └── <RouterProvider>              # React Router 7 (createBrowserRouter)
│           └── <AppLayout>               # Canvas host + overlay sibling + navigation guard
│               ├── <Canvas>              # R3F — 3D only, no HTML
│               │   └── <Suspense>
│               │       └── <Outlet>      # Router children
│               │           ├── "/" → <MainMenu>   # 3D title + lobby overlays
│               │           └── "/play" → <GameScene>
│               │               ├── <Chessboard>   # 3D board, pieces, camera
│               │               └── <CapturedHud>  # 3D captured pieces display
│               ├── <DomOverlays>          # HTML sibling — reads context + route
│               │   ├── <CameraControls>   # Reset camera + snap toggle
│               │   ├── <GameActions>      # Resign / draw buttons (online only)
│               │   └── <GameOverScreen>   # Result modal (online only)
│               └── <NavigationGuard>      # Blocks navigation during online games
```

### Key Design Decision: Canvas/DOM Split

All HTML overlays are rendered **outside** `<Canvas>` through `<DomOverlays>`. Shared state (turn, game state, camera controls ref, snap toggle) flows through `GameContext` — the 3D components write to it, the DOM components read from it. This avoids both the R3F reconciler crash and the need for `createPortal` workarounds.

### Canvas Props Stability

Canvas props (`dpr`, `gl`, `camera`) are extracted to module-level constants in `AppLayout.tsx`. This prevents R3F from recreating the camera on every context re-render (which would reset the camera and retrigger animations).

---

## Module Structure

```
apps/3dchess_front/src/
├── index.tsx                        # React root — providers + RouterProvider
├── AppLayout.tsx                    # Canvas host + DomOverlays + NavigationGuard
├── style.css                        # Global styles + overlay panel CSS
├── index.html                       # Vite entry (inside src/, not workspace root)
├── context/
│   ├── GameContext.tsx              # Session/socket/UI state provider + hook
│   └── CapturedPiecesContext.tsx    # Captured pieces state (shared across Canvas/DOM)
├── Screens/
│   ├── MainMenu.tsx                 # 3D title screen + GSAP camera intro + lobby
│   └── GameScene.tsx                # Game route — renders <Chessboard> + <CapturedHud>
├── components/
│   ├── Chessboard.tsx               # Core: board, pieces, move logic, WS listeners
│   ├── AnimatedPiece.tsx            # Individual piece with lerp animation
│   ├── SquareHighlight.tsx          # Shader-based move/check highlight
│   ├── PawnPromotion.tsx            # 3D promotion UI (drei <Html>)
│   ├── CameraSnap.tsx               # R3F — orbit angle snapping after drag
│   ├── GameCameraIntro.tsx          # R3F — GSAP fly-in animation on game start
│   ├── TurnIndicator.tsx            # 3D text showing current turn
│   ├── CapturedHud.tsx              # 3D captured pieces display
│   ├── CreateRoomOverlay.tsx        # 3D overlay — create room → waiting → navigate
│   ├── EnterRoomOverlay.tsx         # 3D overlay — join room → waiting → navigate
│   ├── DomOverlays.tsx              # HTML sibling — route-aware overlay dispatcher
│   ├── CameraControls.tsx           # HTML — reset camera + snap toggle
│   ├── GameActions.tsx              # HTML — resign/draw offer/accept/decline
│   ├── GameOverScreen.tsx           # HTML — result display + return to menu
│   ├── LoadingScreen.tsx            # HTML loading fallback (Suspense boundary)
│   └── NavigationGuard.tsx          # Blocks browser navigation during online games
├── types/
│   ├── Piece.ts                     # Piece interface (id, geometry, material, pos, color)
│   ├── Gamestate.ts                 # Local GameState (5 booleans for UI)
│   └── Interactionstate.ts          # Selection UI state (selectedId, highlights, promoting)
├── data/
│   ├── initialPieces.ts             # Builds 32-piece array from GLTF nodes
│   └── promotionPieces.ts           # 4 promo piece options + geometry resolver
├── utils/
│   ├── fenTranslation.ts            # cardinalToSquare / squareToCardinal
│   ├── fenToPieces.ts               # FEN string → Piece[] (for reconnection)
│   ├── moveExecution.ts             # computeNextPieces()
│   ├── captureLogic.ts              # resolveCapture() — normal + en passant
│   ├── castleLogic.ts               # resolveCastling() — rook movement
│   └── cameraFit.ts                 # FOV-based board-fitting camera math
├── services/
│   ├── socket.ts                    # connectToGame + type-safe emit helpers
│   ├── api.ts                       # REST API functions (3 exported, 3 internal)
│   └── apiTypes.ts                  # Local API type definitions
└── shaders/
    ├── squareHighlights/            # GLSL .vert.glsl + .frag.glsl for move/check
    └── glass/                       # GLSL .vert.glsl + .frag.glsl for glass effects
```

---

## Game State Architecture

### Three State Layers

| Layer                     | Type             | Location                         | Purpose                                                     |
| ------------------------- | ---------------- | -------------------------------- | ----------------------------------------------------------- |
| **Logical (chess.js)**    | `Chess` instance | `Chessboard.tsx` `useRef<Chess>` | Rule validation, turn enforcement, PGN/FEN                  |
| **Visual (pieces array)** | `Piece[]`        | `Chessboard.tsx` `useState`      | 3D rendering — positions, geometry, material                |
| **Session (shared)**      | `GameSession`    | `GameContext.tsx`                | Cross-component: roomId, playerId, color, connection status |

The logical and visual states are kept in sync by hand — any chess.js-driven feature must update BOTH. The session state is shared across the Canvas/DOM boundary via React Context.

### GameContext

`GameContext.tsx` is the central state hub. It carries:

```typescript
interface GameSession {
  roomId: string | null;
  playerId: string | null;
  playerColor: PlayerColor | null;       // 'w' | 'b'
  gameState: SharedGameState | null;     // from @3dchess/shared (server state)
  connectionStatus: ConnectionStatus;    // 'idle' | 'connecting' | 'waiting' | 'playing'
  drawOfferStatus: DrawOfferStatus;      // 'none' | 'offered' | 'received'
}

interface GameContextValue {
  session: GameSession;
  socket: GameSocket | null;
  setSession: (patch: Partial<GameSession>) => void;
  setSocket: (s: GameSocket | null) => void;
  clearSession: () => void;
  // UI state shared across Canvas/DOM boundary:
  turn: 'w' | 'b';
  localGameState: GameState;             // 5 booleans for UI
  snapEnabled: boolean;
  showGameOver: boolean;
  controlsRef: React.RefObject<...>;     // OrbitControls ref
  setTurn / setLocalGameState / setSnapEnabled / setShowGameOver;
}
```

`clearSession()` disconnects the socket and resets all state to initial values. The provider wraps the entire app (inside `<BrowserRouter>`, outside `<Canvas>`) so both 3D and HTML components can access it.

---

## Game Modes

| Mode       | Trigger                                 | URL                 | Behavior                                                    |
| ---------- | --------------------------------------- | ------------------- | ----------------------------------------------------------- |
| **Local**  | MainMenu → "Explore"                    | `/play?mode=local`  | Two players, same screen. No socket. Moves applied locally. |
| **Online** | MainMenu → "Create Room" / "Enter Room" | `/play?mode=online` | REST create/join → WS connect → server-authoritative moves. |

`GameScene` reads the `mode` query param and builds a `MultiplayerConfig` only for online mode. `Chessboard` receives `multiplayer={undefined}` for local, `multiplayer={{socket, playerColor, roomId, playerId}}` for online.

---

## Dual-Mode Chessboard

`Chessboard.tsx` is the core component, handling both local and online play. The mode is determined by the `multiplayer` prop — when absent, local behavior applies.

### Local Mode (unchanged from original)

1. Click piece → validate via chess.js → highlight legal moves
2. Click target → `chessGame.move({from, to})` → `computeNextPieces()` → update visual state
3. Promotion: show `PawnPromotion` UI → user picks → `chessGame.move({from, to, promotion})` → swap geometry

### Online Mode

**Key principle**: The server is authoritative. The client's chess.js is for optimistic UI validation only. Moves are applied ONLY when `room:move` arrives from the server — never on local click alone.

#### Move Flow (Online)

```
Player clicks piece → validate locally (chess.js) → highlight moves
Player clicks target → sendMove(socket, {roomId, playerId, from, to})
  → awaitingServer = true (board disabled)
  → clearSelection (deselect piece)
Server validates → broadcasts room:move (MoveResult) to ALL clients
ALL clients receive room:move:
  → chessGame.move(san) — apply via SAN to get full Move object
  → find piece at move.from (by position matching)
  → computeNextPieces() — move piece visually
  → if promotion: swap geometry/material via getPromotionPieceData
  → awaitingServer = false (board re-enabled)
  → update turn + emitGameState
```

#### Turn Guard

```typescript
const isMyTurn = !multiplayer || (turn === multiplayer.playerColor && !awaitingServer.current);
```

All click handlers (plane `onClick`, piece `onClick`) return early if `!isMyTurn`. This prevents moving on the opponent's turn or while waiting for server confirmation.

#### Promotion Flow (Online)

```
Click pawn → validate locally → promotion needed?
  → show PawnPromotion UI
  → user picks piece (double-click)
  → sendMove(socket, {from, to, promotion: 'q'|'r'|'b'|'n'})
  → await server's room:move (MoveResult includes SAN with =Q)
  → apply via san → swap piece geometry
```

The `MoveResult` type from `@3dchess/shared` does not carry a `promotion` field, so remote moves are applied via `san` (e.g. `e8=Q`), which encodes the promotion piece. The resulting `Move` object from chess.js has `.promotion` set, which triggers the geometry swap.

---

## WebSocket Integration

### Socket Layer (`services/socket.ts`)

```typescript
export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const connectToGame = (joinRoomPayload: JoinRoomPayload): GameSocket => { ... };

// Type-safe emit helpers:
export const sendMove = (socket, payload: MakeMovePayload) => ...;
export const sendDrawOffer = (socket, payload: JoinRoomPayload) => ...;
export const sendDrawResponse = (socket, payload: DrawResponsePayload) => ...;
export const sendResign = (socket, payload: JoinRoomPayload) => ...;
export const sendGetGameState = (socket, payload: RoomIdPayload) => ...;
```

`connectToGame` creates a Socket.IO connection to the `/games` namespace and auto-emits `client:joinRoom` on connect. The socket is stored in `GameContext` so all components can access it.

### Lobby → Game Transition

Both `CreateRoomOverlay` and `EnterRoomOverlay` follow the same pattern:

1. Call REST API (`createGame` / `joinGame`) → get `{roomId, playerId}`
2. `setSession({ roomId, playerId, playerColor, connectionStatus: 'connecting' })`
3. `connectToGame({ roomId, playerId })` — attach `room:ready` / `room:waiting` listeners **before** the socket connects (so events are never missed)
4. On `room:ready`: `setSession({ gameState, connectionStatus: 'playing' })` → `navigate('/play?mode=online')`
5. On `room:waiting`: `setSession({ gameState, connectionStatus: 'waiting' })`
6. `setSocket(socket)` — store in context for Chessboard to use

The creator is always White; the joiner is always Black.

### Chessboard WS Listeners

Chessboard registers 7 event listeners in a `useEffect` (only when `multiplayer` is provided):

| Event                    | Handler                   | Action                                                  |
| ------------------------ | ------------------------- | ------------------------------------------------------- |
| `room:move`              | `applyRemoteMove`         | Apply move via SAN, update pieces, re-enable board      |
| `room:resign`            | `handleResign`            | Set game over, show GameOverScreen                      |
| `room:drawOffer`         | `handleDrawOffer`         | Set `drawOfferStatus: 'received'` (if from opponent)    |
| `room:drawResponse`      | `handleDrawResponse`      | If `status === 'finished'`: game over; else clear offer |
| `room:gameStateResponse` | `handleGameStateResponse` | Restore board from FEN (reconnection)                   |
| `room:error`             | `handleError`             | Re-enable board, log error                              |
| `room:playerDisconnect`  | `handlePlayerDisconnect`  | Set `connectionStatus: 'waiting'`                       |

All listeners are cleaned up on unmount.

### Draw/Resign Flow

**Resign** (`GameActions.tsx`):

- Button shows confirmation dialog (`window.confirm`)
- On confirm: `sendResign(socket, { roomId, playerId })`
- Server broadcasts `room:resign` (GameState) → `handleResign` sets `isGameOver: true`

**Draw offer**:

- Player A clicks "Offer Draw" → `sendDrawOffer()` → `setSession({ drawOfferStatus: 'offered' })`
- Server sends `room:drawOffer` to opponent only
- Player B's `handleDrawOffer` sets `drawOfferStatus: 'received'` → UI shows Accept/Decline
- Player B clicks Accept → `sendDrawResponse({ accept: true })`
- Server: `respondToDraw()` sets `status = Finished`, `result = Draw` → broadcasts `room:drawResponse` (GameState)
- Both clients: `handleDrawResponse` checks `gameState.status === GameStatus.Finished` → game over

**Important backend fix**: `Game.getState()` originally derived `gameOver` from `chessBoard.isGameOver()` — chess.js doesn't know about agreement draws, so it returned `false`. Fixed to: `gameOver: chessBoard.isGameOver() || status === GameStatus.Finished`.

---

## Camera System

### Camera Fit Math (`utils/cameraFit.ts`)

Shared utility using FOV-based distance calculation (same technique as `MainMenu.tsx`):

```typescript
function cameraDistanceForHeight(height, fovRad) {
  return height / 2 / Math.tan(fovRad / 2);
}
function cameraDistanceForWidth(width, fovRad, aspect) {
  return width / 2 / (Math.tan(fovRad / 2) * aspect);
}

export function computeBoardCameraFit(fov, aspect, playerColor): CameraFit {
  const dist = Math.max(
    cameraDistanceForHeight(8, fovRad) * 1.25, // board height + margin
    cameraDistanceForWidth(8, fovRad, aspect) * 1.25,
  );
  // White: behind own pieces → [0, 4.5, -4-dist]
  // Black: behind own pieces → [0, 4.5, 4+dist]
  // Local: top-down → [0, 6+dist, 0.01] (tiny Z avoids polar singularity)
}
```

### Game Start Animation (`GameCameraIntro.tsx`)

R3F component inside `<Canvas>`. On mount:

1. Captures the camera's current position (wherever MainMenu left it)
2. Calls `computeBoardCameraFit()` with the camera's FOV + viewport aspect
3. Disables `OrbitControls` during animation
4. GSAP animates a `target` ref over 2s with `power3.inOut` easing to the fitted position
5. `useFrame` applies `target` to `camera.position` + `controls.target` each frame
6. On complete: re-enables `OrbitControls`, syncs target to `[0, 0, 0]`

### Reset Camera (`CameraControls.tsx`)

HTML component outside `<Canvas>`. Uses `requestAnimationFrame` (not `useFrame`) since it's in the DOM tree:

- Reads camera FOV from `controlsRef.current.object`
- Computes fit via `computeBoardCameraFit()` with `window.innerWidth/innerHeight` for aspect
- Lerp-animates camera position + controls target to the fitted position

### Snap Toggle (`CameraSnap.tsx`)

R3F component that snaps the orbit angle to 45° increments after the user finishes dragging. Enabled/disabled via the Snap checkbox in `CameraControls`.

---

## FEN Restoration (`utils/fenToPieces.ts`)

Converts a FEN string (from server `GameState.fen`) into a `Piece[]` array for rendering. Used for:

- Reconnection via `room:gameStateResponse`
- Restoring board state after server-side events

**Algorithm**:

1. Parse FEN placement field (rank 8 → rank 1)
2. For each piece character: determine color (case), type (letter), 3D position (`squareToCardinal`)
3. Assign piece IDs matching the `castleLogic` / `captureLogic` expectations:
   - Rooks on home squares: `wRook1` (a1), `wRook2` (h1), `bRook1` (a8), `bRook2` (h8) — required for castling
   - Promoted rooks: `wRook3`, `wRook4`, etc.
   - Pawns: `wPawn0..7`, `bPawn0..7` (sequential)
   - King: `wKing` / `bKing` (single)
   - Queen: first is `wQueen`, extras are `wQueen2`, `wQueen3`
4. Apply correct geometry (from GLTF nodes) + material (Lights/Darks) + rotation (black knights/bishops flipped)

---

## Coordinate System

Defined in `utils/fenTranslation.ts`:

| Direction | Range          | Mapping             |
| --------- | -------------- | ------------------- |
| X (file)  | `3.5` → `-3.5` | files `a` → `h`     |
| Y         | `0.03`         | above board surface |
| Z (rank)  | `-3.5` → `3.5` | ranks `1` → `8`     |

```typescript
cardinalToSquare(x, z): Square  // [3.5, -3.5] → "a1"
squareToCardinal(square): [x, z] // "a1" → [3.5, -3.5]
```

All coordinate conversions must go through these functions — never hand-derive.

---

## Piece IDs

| Piece  | White IDs                    | Black IDs                    |
| ------ | ---------------------------- | ---------------------------- |
| Pawn   | `wPawn0..7`                  | `bPawn0..7`                  |
| Rook   | `wRook1` (a1), `wRook2` (h1) | `bRook1` (a8), `bRook2` (h8) |
| Knight | `wKnight1`, `wKnight2`       | `bKnight1`, `bKnight2`       |
| Bishop | `wBishop1`, `wBishop2`       | `bBishop1`, `bBishop2`       |
| Queen  | `wQueen`                     | `bQueen`                     |
| King   | `wKing`                      | `bKing`                      |

Rook IDs are position-based (not sequential) because `castleLogic.ts` references them by hardcoded ID: `wRook1` for queenside, `wRook2` for kingside. `fenToPieces` assigns these IDs based on home squares.

---

## Interaction State

A `useReducer` manages selection UI state separately from game state:

```typescript
interface InteractionState {
  selectedId: string | null; // Currently selected piece
  highlightedSquares: Square[]; // Legal move targets
  promoting: boolean; // Show promotion UI?
}

type InteractionAction = 'select' | 'deselect' | 'promote';
```

Actions: `select` (pick piece + show moves), `deselect` (clear selection), `promote` (show promotion UI).

---

## Removed Dependencies

The following debug utilities were used during development but have been fully removed from the build:

| Removed    | Replacement                                                        |
| ---------- | ------------------------------------------------------------------ |
| `leva`     | `snapEnabled` toggle via `CameraControls` HTML checkbox in context |
| `r3f-perf` | — (removed)                                                        |

The `leva` and `r3f-perf` packages are no longer in `package.json` dependencies.

---

## Vite Configuration Quirks

| Setting               | Value                       | Effect                                            |
| --------------------- | --------------------------- | ------------------------------------------------- |
| `root`                | `'src/'`                    | `index.html` is inside `src/`, not workspace root |
| `publicDir`           | `'../public/'`              | Static assets in `apps/3dchess_front/public/`     |
| `build.outDir`        | `'../dist'`                 | Output in `apps/3dchess_front/dist/`              |
| `vite-plugin-restart` | watches `../public/**`      | Restarts on asset changes                         |
| `vite-plugin-glsl`    | `.vert.glsl` / `.frag.glsl` | GLSL shader imports                               |

Imports use `.tsx`/`.ts` extensions explicitly (e.g. `import Experience from './Experience.tsx'`). `tsconfig.json` sets `allowImportingTsExtensions: true` + `noEmit: true` — required for Vite. Do not "fix" by removing extensions.

---

## Environment Variables

```
VITE_API_BASE_URL=http://localhost:3000
```

Defined in `apps/3dchess_front/src/.env`. Used by `api.ts` and `socket.ts` to construct the backend URL.

---

## Known Limitations

1. **Page refresh during online game**: `GameContext` state is in-memory (not persisted). Refreshing loses `roomId`/`playerId`. The `room:gameStateResponse` + `fenToPieces` plumbing is wired for reconnection, but `localStorage` persistence of IDs is not yet implemented (V2 feature).

2. **No spectator mode**: Only two players can join a room.

3. **No chat**: Communication is limited to draw offers and resignations.
