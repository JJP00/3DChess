# 3D Chess — Agent Notes

npm-workspaces monorepo (`apps/*`, `libs/*`). Frontend = React 19 + R3F 9 + Three.js + `chess.js@1.4.0`. Backend = NestJS 11 + TypeORM (better-sqlite3) + `chess.js@1.4.0`. Both sides pin the same chess engine so rule logic stays identical. Architecture docs: `implementation.md` and `diagrams/`.

## Commands (run from repo root)

- `npm install` — root + all workspaces.
- `npm run dev` / `dev:front` / `dev:back` — Vite / Nest / both.
- `npm run build` / `build:front` / `build:back`.
- `npm run format` / `format:check` — root Prettier over `**/*.{ts,tsx,js,jsx,json,css,md}` (config: `prettier.config.js` — semi, singleQuote, trailingComma all, printWidth 100, tabWidth 2).
- `npm run lint` — runs `lint:front && lint:back` (ESLint).
- `npm run lint:fix` — runs both workspace lints with `--fix`.
- `npm run test:back` — Jest unit tests in `apps/3dchess_back/src` (rootDir `src`, `*.spec.ts`). Filter with `-- --testPathPattern=X`.
- `npm run test:e2e` — Jest e2e in `apps/3dchess_back/test/` (`test/jest-e2e.json`, `*.e2e-spec.ts`).
- `npm run doctor` — in frontend workspace (`apps/3dchess_front`), runs `npx react-doctor@latest` (config: `apps/3dchess_front/doctor.config.ts`).

There is **no `test` script in the frontend workspace** — only the backend has tests.

## Shared library (`libs/shared`)

`@3dchess/shared` is a workspace package consumed by both frontend and backend. It exports:

- **Enums**: `GameStatus`, `GameResult`, `PlayerColor`
- **Types**: `GameState`, `MoveResult`, `MoveRecord`, `PaginatedGames`, `GameRestoreParams`
- **WS constants + types**: `WS` event names, `ClientToServerEvents`, `ServerToClientEvents`, payload interfaces

Backend's `src/domain/interfaces/game.interfaces.ts` is a thin re-export barrel from `@3dchess/shared`. Do not define these types locally.

## Frontend (`apps/3dchess_front`)

- Entry: `src/index.tsx` mounts `<Canvas><Experience/></Canvas>`. Game state lives in `src/components/Chessboard.tsx`.
- Vite quirks (`vite.config.ts`):
  - `root: 'src/'` — `index.html` is inside `src/`, not at the workspace root.
  - `publicDir: '../public/'` — static assets in `apps/3dchess_front/public/`.
  - `build.outDir: '../dist'` — output in `apps/3dchess_front/dist/`.
  - `vite-plugin-restart` watches `../public/**` for changes.
  - `server.open: false` in CodeSandbox (`SANDBOX_URL` / `CODESANDBOX_HOST`).
- 3D model: `public/models/Chess4-Draco.glb` (preloaded at the bottom of `Chessboard.tsx`). Three models exist in `public/models/` (Chess2/3/4) — only `Chess4` is wired. Swap by editing the `useGLTF` call.
- GLSL shaders in `src/shaders/squareHighlights/` are imported by `SquareHighlight.tsx` via `vite-plugin-glsl`. Use `.vert.glsl` / `.frag.glsl` — the plugin depends on those extensions.
- Imports use `.tsx`/`.ts` extensions explicitly (e.g. `index.tsx:4` → `import Experience from './Experience.tsx'`). `tsconfig.json` sets `allowImportingTsExtensions: true` + `noEmit: true` — required for Vite. Do not "fix" by removing the extensions.
- `tsconfig.json` enables `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`.
- Debug overlays always on: `r3f-perf` panel at top-left (`Experience.tsx:41`) and `leva` panel exposing `wireframe` + `snapEnabled` (`Experience.tsx:34-37`). Strip them before screenshots/demos.
- ESLint (`eslint.config.js`) downgrades several `unsafe-*` and `no-unused-vars` rules to `warn` (existing violations to fix incrementally). Don't re-escalate them without coordination.

### Implemented features

- Turn indicator: `TurnIndicator.tsx` renders "White's turn" / "Black's turn" on both sides of the board.
- Check detection: the `GameState` interface (`src/class/Gamestate.ts`) carries `isCheck`, and `Chessboard.tsx:115` computes `checkSquare` to highlight the king in check.
- Camera snap: `CameraSnap.tsx` uses `OrbitControls` ref to animate the camera between black/white views (toggled via `leva` `snapEnabled`).
- Pawn promotion: full UI (`PawnPromotion.tsx`) with 4 piece choices, requires double-click to confirm.
- Castling: kingside and queenside for both colors via `castleLogic.ts`.
- En passant: capture logic in `captureLogic.ts` resolves the captured pawn's position correctly.

### Dual-state architecture

Two sources of truth, kept in sync by hand:

1. **Logical state** — `chessGame = useRef<Chess>(null!)` in `Chessboard.tsx:79-80`. Source of truth for rules, turn, validation, PGN, FEN.
2. **Visual state** — `useState<Piece[]>` driven by `getInitialPieces()` (`src/data/initialPieces.ts`), mutated via `computeNextPieces()` (`src/utils/moveExecution.ts`), which delegates captures to `captureLogic.ts` and castling to `castleLogic.ts`.

Any new chess.js-driven feature must update BOTH states — chess.js for validation and the `pieces[]` array for rendering.

- Interaction state (selection/promotion UI) is a separate `useReducer` over `InteractionState` (`src/class/Interactionstate.ts`). Actions: `select`, `deselect`, `promote`.
- Game status flags surface to `Experience.tsx` via `onGameStateChange` → `src/class/Gamestate.ts` (`GameState` interface: `isCheckmate`, `isStalemate`, `isDraw`, `isGameOver`, `isCheck`).
- Coordinate mapping (`src/utils/fenTranslation.ts`): X `3.5` → `-3.5` = files `a` → `h`, Y = `0.03` above board, Z `-3.5` → `3.5` = ranks `1` → `8`. Use `cardinalToSquare` / `squareToCardinal` — do not hand-derive.
- Piece IDs: `wPawn0..7`, `bPawn0..7`, `wRook0/1`, `wKnight0/1`, `wBishop0/1`, `wQueen`, `wKing`, mirrors for black.
- White pieces use `materials.Lights`, black pieces use `materials.Darks` from the GLTF nodes (`initialPieces.ts`).
- The `useRef<Chess>(null!); if (chessGame.current === null) chessGame.current = new Chess();` pattern is intentional lazy init — do not "fix" the `null!` assertion.

## Backend (`apps/3dchess_back`)

- Entry: `src/main.ts` → bootstraps `AppModule` + Swagger UI at `/api/docs`. Listens on `process.env.PORT ?? 3000`.
- DDD layout: `src/domain/aggregates/`, `src/application/service/`, `src/infrastructure/`, `src/presentation/`, `src/shared/`.
- **REST**: `GameController` (`src/presentation/controllers/Game.controller.ts`) exposes 6 endpoints under `/games` — `POST /games` (create), `POST /games/:id/join`, `POST /games/:id/leave`, `GET /games/:id` (state), `GET /games/:id/history`, `GET /games` (list, paginated). All decorated with `@nestjs/swagger`.
- **WebSocket**: `GameRoomGateway` (`src/presentation/gateway/GameRoom.gateway.ts`) handles 6 client→server events on namespace `/games` — `client:joinRoom`, `client:makeMove`, `client:drawOffer`, `client:drawResponse`, `client:resignGame`, `client:getGameState`. Plus lifecycle hooks (`handleConnection`, `handleDisconnect`). Errors mapped via `emitWsError()` to `room:error`.
- DTOs in `src/presentation/dto/` are shared between the REST controller and WS gateway where payloads overlap (e.g. `RoomPlayerDTO` used by both `joinGameRoom` and `handleJoinRoom`).
- `IGameService` (symbol token) is implemented by `GameService`. All 10 methods return `Either<DomainError, T>`. Controllers throw HTTP exceptions via `throwHttpError()`, gateway emits `room:error` via `emitWsError()`.
- Persistence: `MemoryTypeORMRepository` (in-memory cache, extends TypeORM `AbstractRepository`) + `GameEntity` mapped via `GameMapper`. Both implement `IGameRepository`.
- DB: `apps/3dchess_back/data/3dchess.sqlite` via better-sqlite3, `synchronize: true` (schema auto-migrated). `data/` is gitignored; first run creates the file.
- `daf2913 pnpm -> npm` commit migrated package manager — ensure npm is used, not pnpm.
- Path alias: imports like `src/shared/ddd` resolve from `baseUrl: "./"` in `tsconfig.json`. Don't add extra aliases without updating both `tsconfig.json` files.
- `Game` (`domain/aggregates/Game.ts`) and `Player` (`domain/aggregates/Player.ts`) return `Either<DomainError, T>` for all validation. Use `left(...)`/`right(...)` from `src/shared/either.ts` — do not throw for expected validation failures.
- `Player` rules: 3-30 chars, regex `/^[a-zA-Z0-9_.]+$/`, not in reserved list (`admin`, `root`, `sysadmin`, `support`, `moderator`, `null`).
- Tests: `*.spec.ts` next to source (Jest unit), `.e2e-spec.ts` in `test/` (Jest e2e). Gateway has its own spec (`GameRoom.gateway.spec.ts`). `testRegex` differs between modes — e2e uses `test/jest-e2e.json`, unit uses the inline `jest` config in `apps/3dchess_back/package.json`.
- ESLint (`eslint.config.mjs`) downgrades `no-floating-promises` and `no-unsafe-argument` to `warn`.

## Repo-wide gotchas

- `.opencode/` is a separate package (`@opencode-ai/plugin`) with its own `node_modules` and `.gitignore` — **not** part of the npm workspaces. Do not add it to the root `workspaces` array.
- `.codegraph/` is the local code graph index — read-only cache, do not edit.
- Husky pre-commit (`.husky/pre-commit`) runs `format`, then `lint:front --fix`, then `lint:back --fix`, all with `|| true` and a final `git add -u`, so it never blocks. Don't rely on it as a hard gate.
- Git: current branch is `develop`; `master` and `3DChess/develop` remote also exist.
- Two `GameState` types share the name: `apps/3dchess_front/src/class/Gamestate.ts` (frontend — `isCheckmate`, `isStalemate`, `isDraw`, `isGameOver`, `isCheck`) and `@3dchess/shared` (shared — `gameId`, `fen`, `turn`, `players`, `check`, `checkmate`, etc., re-exported by `apps/3dchess_back/src/domain/interfaces/game.interfaces.ts`). Do not unify or import across.
- The README references `src/utils/fenTranscription.ts` — the actual file is `src/utils/fenTranslation.ts`. Don't create the older name.
- `chess.js@1.4.0` is pinned on both sides. Bumping it on one side without the other will desync validation from rendering.
- Diagrams live in `diagrams/` (draw.io `.drawio` + exported `.png`/`.svg`). The architecture diagram covers game flow and DDD structure.
