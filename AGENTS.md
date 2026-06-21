# 3D Chess — Agent Notes

npm-workspaces monorepo (`apps/*`). Frontend = React 19 + R3F 9 + Three.js + `chess.js@1.4.0`. Backend = NestJS 11 + TypeORM (better-sqlite3) + `chess.js@1.4.0`. Both sides pin the same chess engine so rule logic stays identical.

## Commands (run from repo root)

- `npm install` — root + both workspaces.
- `npm run dev` / `dev:front` / `dev:back` — Vite / Nest / both.
- `npm run build` / `build:front` / `build:back`.
- `npm run lint` / `lint:fix` — ESLint in both workspaces.
- `npm run test:back` — Jest unit tests in `apps/3dchess_back/src` (rootDir `src`, `*.spec.ts`).
- `npm run test:e2e` — Jest e2e in `apps/3dchess_back/test/` (`test/jest-e2e.json`, `*.e2e-spec.ts`).
- `npm run format` / `format:check` — root Prettier over `**/*.{ts,tsx,js,jsx,json,css,md}` (config in `prettier.config.js`, ignores in `.prettierignore`).
- `npm run doctor` (inside `apps/3dchess_front`) — `npx react-doctor@latest` (config: `apps/3dchess_front/doctor.config.ts`). Also runs in CI via `.github/workflows/react-doctor.yml` on PRs and pushes to `main`.

There is **no `test` script in the frontend workspace** — only the backend has tests.

## Frontend (`apps/3dchess_front`)

- Entry: `src/index.tsx` mounts `<Canvas><Experience/></Canvas>`. Game state lives in `src/components/Chessboard.tsx`.
- Vite quirks (`vite.config.ts`):
  - `root: 'src/'` — `index.html` is inside `src/`, not at the workspace root.
  - `publicDir: '../public/'` — static assets in `apps/3dchess_front/public/`.
  - `build.outDir: '../dist'` — output in `apps/3dchess_front/dist/`.
  - `vite-plugin-restart` watches `../public/**` for changes.
  - `server.open: false` in CodeSandbox (`SANDBOX_URL` / `CODESANDBOX_HOST`).
- 3D model: `public/models/Chess4-Draco.glb` (preloaded at the bottom of `Chessboard.tsx`). Three models exist in `public/models/` (Chess2/3/4) — only `Chess4` is wired. Swap by editing the `useGLTF` call.
- GLSL shaders in `src/shaders/squareHighlights/` are imported by `SquareHighlight.tsx:5-6` via `vite-plugin-glsl`. Use `.vert.glsl` / `.frag.glsl` — the plugin depends on those extensions.
- Imports use `.tsx`/`.ts` extensions explicitly (e.g. `index.tsx:4` → `import Experience from './Experience.tsx'`). `tsconfig.json` sets `allowImportingTsExtensions: true` + `noEmit: true` — required for Vite. Do not "fix" by removing the extensions.
- `tsconfig.json` enables `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`.
- Debug overlays always on: `r3f-perf` panel at top-left (`Experience.tsx:41`) and `leva` panel exposing `wireframe` + `snapEnabled` (`Experience.tsx:34-37`). Strip them before screenshots/demos.
- ESLint (`eslint.config.js`) downgrades several `unsafe-*` and `no-unused-vars` rules to `warn` (existing violations to fix incrementally). Don't re-escalate them without coordination.

### Dual-state architecture (the "trick" of this app)

Two sources of truth, kept in sync by hand:

1. **Logical state** — `chessGame = useRef<Chess>(null!)` in `Chessboard.tsx:79-80`. Source of truth for rules, turn, validation, PGN, FEN.
2. **Visual state** — `useState<Piece[]>` driven by `getInitialPieces()` (`src/data/initialPieces.ts`), mutated via `computeNextPieces()` (`src/utils/moveExecution.ts`), which delegates captures to `captureLogic.ts` and castling to `castleLogic.ts`.

Any new chess.js-driven feature must update BOTH states — chess.js for validation and the `pieces[]` array for rendering. Easy to forget one half.

- Interaction state (selection/promotion UI) is a separate `useReducer` over `InteractionState` (`src/class/Interactionstate.ts`). Actions: `select`, `deselect`, `promote`.
- Game status flags surface to `Experience.tsx` via `onGameStateChange` → `src/class/Gamestate.ts` (frontend `GameState`).
- Coordinate mapping (`src/utils/fenTranslation.ts`): X `3.5` → `-3.5` = files `a` → `h`, Y = `0.03` above board, Z `-3.5` → `3.5` = ranks `1` → `8`. Use `cardinalToSquare` / `squareToCardinal` — do not hand-derive.
- Piece IDs: `wPawn0..7`, `bPawn0..7`, `wRook0/1`, `wKnight0/1`, `wBishop0/1`, `wQueen`, `wKing`, mirrors for black.
- White pieces use `materials.Lights`, black pieces use `materials.Darks` from the GLTF nodes (`initialPieces.ts:13,18,...`).
- The `useRef<Chess>(null!); if (chessGame.current === null) chessGame.current = new Chess();` pattern (`Chessboard.tsx:79-80`) is intentional lazy init — do not "fix" the `null!` assertion.

## Backend (`apps/3dchess_back`)

- Entry: `src/main.ts` → bootstraps `AppModule`. Listens on `process.env.PORT ?? 3000`.
- DDD layout: `src/domain/aggregates/`, `src/application/service/`, `src/infrastructure/config/`, `src/presentation/controllers/`, `src/shared/`.
- Only `GET /` is wired today (returns `'Hello from 3D Chess API!'`). The full REST/WS API described in `implementation.md` is **planned but not implemented** — `Game` and `Player` aggregates are in place to support it.
- DB: `apps/3dchess_back/data/3dchess.sqlite` via better-sqlite3, `synchronize: true` (schema auto-migrated). `data/` is gitignored; first run creates the file.
- `daf2913 pnpm -> npm` commit migrated package manager — ensure npm is used, not pnpm.
- Path alias: imports like `src/shared/ddd` resolve from `baseUrl: "./"` in `tsconfig.json`. Don't add extra aliases without updating both `tsconfig.json` files.
- `Game` (`domain/aggregates/Game.ts`) and `Player` (`domain/aggregates/Player.ts`) return `Either<DomainError, T>` for all validation. Use `left(...)`/`right(...)` from `src/shared/either.ts` — do not throw for expected validation failures.
- `Player` rules: 3-30 chars, regex `/^[a-zA-Z0-9_.]+$/`, not in reserved list (`admin`, `root`, `sysadmin`, `support`, `moderator`, `null`).
- Tests: `*.spec.ts` next to source (Jest unit), `.e2e-spec.ts` in `test/` (Jest e2e). `testRegex` differs between modes — e2e uses `test/jest-e2e.json`, unit uses the inline `jest` config in `apps/3dchess_back/package.json`.

## Repo-wide gotchas

- `.opencode/` is a separate package (`@opencode-ai/plugin`) with its own `node_modules` and `.gitignore` — **not** part of the npm workspaces. Do not add it to the root `workspaces` array.
- `.codegraph/` is the local code graph index — read-only cache, do not edit.
- `.agents/skills/react-doctor/SKILL.md` is a local OpenCode skill. Before claiming a frontend change is done, follow it (`npx react-doctor@latest --verbose --diff` in `apps/3dchess_front`) and check the score did not regress.
- Husky pre-commit (`.husky/pre-commit`) runs `format` then `lint --fix` on both workspaces with `|| true`, so it never blocks. Don't rely on it as a hard gate.
- Git: current branch is `develop`; `master` and `3DChess/develop` remote also exist.
- Two `GameState` types share the name: `apps/3dchess_front/src/class/Gamestate.ts` (frontend status flags) and `apps/3dchess_back/src/domain/aggregates/Game.ts:16` (backend aggregate with gameId/players). Do not unify or import across.
- The README references `src/utils/fenTranscription.ts` — the actual file is `src/utils/fenTranslation.ts`. Don't create the older name.
- `chess.js@1.4.0` is pinned on both sides. Bumping it on one side without the other will desync validation from rendering.
