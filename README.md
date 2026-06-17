verano joven 
# 3D Chess — React Three Fiber

A 3D chess game built with **React Three Fiber** and **Three.js**, using **chess.js v1.4.0** as the chess engine. The board is rendered in 3D with animated piece movement, and all game rules are delegated to `chess.js`.

## Tech Stack

- **React 18** + **TypeScript**
- **Vite** (bundler)
- **@react-three/fiber** + **@react-three/drei** (3D rendering)
- **chess.js v1.4.0** (chess engine)

## Installation

This is an **npm workspaces monorepo** with two apps:
- `apps/3dchess_front` — React frontend
- `apps/3dchess_back` — NestJS backend

### Install all dependencies

From the project root:

```bash
npm install
# or
pnpm install
```

This installs dependencies for both workspaces. Shared packages are hoisted to the root `node_modules`.

> **Note:** If you previously installed with a different package manager, delete all `node_modules` folders first:
> ```bash
> rm -rf node_modules apps/*/node_modules
> ```

### Add a new dependency

**For the frontend:**
```bash
npm install <package> --workspace=3dchess_front
# or
pnpm add <package> --filter 3dchess_front
```

**For the backend:**
```bash
npm install <package> --workspace=3dchess_back
# or
pnpm add <package> --filter 3dchess_back
```

**Dev dependencies:**
```bash
npm install <package> --save-dev --workspace=3dchess_back
# or
pnpm add -D <package> --filter 3dchess_back
```

### Common scripts

| Command              | Description                          |
| -------------------- | ------------------------------------ |
| `npm run dev`        | Start both frontend and backend      |
| `npm run dev:front`  | Start frontend only (Vite)           |
| `npm run dev:back`   | Start backend only (NestJS)          |
| `npm run build`      | Build both apps                      |
| `npm run lint`       | Run ESLint in both workspaces        |
| `npm run lint:fix`   | Auto-fix lint issues                 |
| `npm run format`     | Format all files with Prettier       |
| `npm run format:check` | Check formatting without writing   |

## Architecture

The project uses a **dual-state** architecture:

- **Logical state** — A `useRef<Chess>` instance from `chess.js` is the source of truth. It tracks piece positions, turn, castling rights, en passant square, and move history.
- **Visual state** — A `Piece[]` React state drives the 3D scene. Each piece has an `id`, 3D `pos`, `geometry`, `material`, and `color`.

When a move is made, `chess.js` validates it. If legal, the visual `pieces[]` array is updated to reflect the new board state (piece movement, captures, castling rook repositioning, promotion swaps).

### Coordinate Mapping

| Axis | Range          | Meaning                      |
| ---- | -------------- | ---------------------------- |
| X    | `3.5` → `-3.5` | Files `a` → `h`              |
| Y    | `0.03`         | Slightly above board surface |
| Z    | `-3.5` → `3.5` | Ranks `1` → `8`              |

Utility functions `cardinalToSquare()` and `squareToCardinal()` in `src/utils/fenTranscription.ts` convert between 3D coordinates and chess algebraic notation.

---

## Implemented Features

| Feature                  | Details                                                                                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Full move validation** | All piece movement rules enforced by `chess.js` — pawns, rooks, knights, bishops, queens, kings. Pins, check restrictions, and blocking are all handled.                                 |
| **Turn management**      | Tracked by `chess.js`, enforced in UI — only the current turn's color can be selected.                                                                                                   |
| **Castling**             | Kingside and queenside for both colors. Rook visually moves alongside the king via `resolveCastling()` in `src/utils/castleLogic.ts`.                                                    |
| **En passant**           | Detected by `chess.js`. Capture logic in `src/utils/captureLogic.ts` correctly resolves the captured pawn's position (which differs from the target square in en passant).               |
| **Pawn promotion**       | Full UI portal with 4 piece choices (Queen, Rook, Bishop, Knight). Requires double-click to confirm. Piece geometry and material are swapped on promotion via `getPromotionPieceData()`. |
| **Captured pieces**      | Captured pieces are animated off the board to a "graveyard" position (x = ±6, stacked with 0.8 unit spacing).                                                                            |
| **3D piece animation**   | Pieces smoothly animate between positions using lerped movement.                                                                                                                         |
| **Square highlighting**  | Selected piece and valid move squares are visually highlighted.                                                                                                                          |

## Unimplemented Features

These features are **supported by `chess.js`** but have no UI or wiring in the frontend:

| Feature                   | `chess.js` API               | Notes                                                                                                      | Done |
| ------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------- | ---- |
| **Check detection**       | `chess.isCheck()`            | No visual indicator (e.g., king highlight) when a king is in check.                                        | DONE |
| **Checkmate detection**   | `chess.isCheckmate()`        | No game-over screen or message. Board stays interactive after checkmate.                                   |
| **Stalemate detection**   | `chess.isStalemate()`        | No feedback when the game ends in stalemate.                                                               |
| **Draw detection**        | `chess.isDraw()`             | Covers 50-move rule, threefold repetition, and insufficient material. None are surfaced to the user.       |
| **Game-over state**       | `chess.isGameOver()`         | No guard preventing moves after the game has ended.                                                        |
| **Move history display**  | `chess.history()`            | Move list exists internally but no UI panel shows it.                                                      |
| **Undo move**             | `chess.undo()`               | Not implemented. Would require reconciling the visual `pieces[]` state with the reverted `chess.js` state. |
| **Turn indicator**        | `chess.turn()`               | No "White/Black to move" label in the UI.                                                                  | DONE |
| **New game / restart**    | `new Chess()`                | No reset button to start a fresh game.                                                                     |
| **PGN / FEN export**      | `chess.pgn()`, `chess.fen()` | One-liner calls, but no UI to trigger or display them.                                                     |
| **Illegal move feedback** | `try/catch` on `.move()`     | Currently only `console.error`. No toast or message for the user.                                          |
| **Captured pieces list**  | Derivable from move history  | Pieces go to a visual graveyard but there's no dedicated UI panel listing captures.                        |

---

## Backend Introduction — Multiplayer

### Why a Backend?

Currently the game runs entirely in the browser — both players share the same screen. For online multiplayer, a server is needed to:

1. **Authorize moves** — The server runs its own `chess.js` instance as the single source of truth. Clients propose moves; the server validates and broadcasts them.
2. **Manage game sessions** — Create, join, and track active games.
3. **Sync state** — Both players see the same board in real time.

### Proposed Architecture

```
┌──────────┐         WebSocket          ┌──────────┐
│ Player A │ ◄─────────────────────────► │          │
│ (Browser)│                             │  Server  │
└──────────┘                             │ (Node.js)│
                                         │          │
┌──────────┐         WebSocket          │ chess.js │
│ Player B │ ◄─────────────────────────► │ (source  │
│ (Browser)│                             │  of      │
└──────────┘                             │  truth)  │
                                         └──────────┘
```

### Server Responsibilities

| Responsibility             | Details                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Game creation**          | Generate a unique game ID. Initialize a `new Chess()` instance server-side.                                                                |
| **Player assignment**      | Assign connecting players to White or Black. Reject a third connection to the same game.                                                   |
| **Move validation**        | Receive `{ from, to, promotion? }` from a client. Run `chess.move()` server-side. If illegal, reject. If legal, broadcast to both players. |
| **Turn enforcement**       | Only accept moves from the player whose turn it is.                                                                                        |
| **Game state broadcast**   | After each move, send the updated state (FEN, turn, check/checkmate/draw flags) to both clients.                                           |
| **Disconnection handling** | Detect disconnects. Optionally implement a timeout before forfeit, or allow reconnection within a grace period.                            |
| **Game history**           | Store move history for replay, PGN export, or post-game analysis.                                                                          |

### Client Changes Required

| Change                         | Details                                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **WebSocket connection**       | Replace local `chessGame.current.move()` with sending the move to the server. Listen for server responses to update local state.         |
| **Color assignment**           | The client needs to know which color it controls. Only allow selecting/moving pieces of that color.                                      |
| **Server-authoritative state** | After sending a move, wait for server confirmation before updating the visual board. This prevents desync from illegal moves or latency. |
| **Lobby / matchmaking**        | UI to create a game (get a shareable code/link) or join an existing game.                                                                |
| **Opponent moves**             | Listen for incoming moves from the server and animate them on the local board.                                                           |
| **Game-over handling**         | Display checkmate/stalemate/draw messages received from the server.                                                                      |

### Suggested Tech Stack for the Backend

| Layer                   | Technology                                                                     |
| ----------------------- | ------------------------------------------------------------------------------ |
| **Runtime**             | Node.js                                                                        |
| **Framework**           | Express (HTTP for lobby) + `ws` or `socket.io` (WebSocket for real-time moves) |
| **Chess engine**        | `chess.js` (same library as the frontend — shared validation logic)            |
| **Database** (optional) | PostgreSQL or MongoDB for persistent game records, ratings, user accounts      |
| **Deployment**          | Any Node.js host (Railway, Fly.io, Render, VPS)                                |

### Minimal Server Flow

```
1. Player A creates a game → Server generates game ID, returns it
2. Player B joins with game ID → Server assigns colors, notifies both
3. Player A makes a move → Client sends { from: "e2", to: "e4" }
4. Server validates with chess.js → Legal → Broadcasts move to both clients
5. Both clients update their local board
6. Repeat until game over
7. Server detects checkmate/stalemate/draw → Broadcasts result
```

### Key Considerations

- **Never trust the client.** All move validation must happen server-side. The client's `chess.js` instance is for optimistic UI only.
- **Latency.** Consider optimistic rendering — animate the move locally while waiting for server confirmation, then roll back if rejected.
- **Clocks / timers.** Chess clocks (e.g., 5+0 blitz) are expected in multiplayer. The server should track time per player and auto-forfeit on timeout.
- **Reconnection.** Players may refresh or lose connection. The server should allow rejoining an active game and send the full board state (FEN) on reconnect.
- **Rating / ELO** (optional). If adding competitive play, integrate a rating system (Glicko-2 or Elo) server-side.
