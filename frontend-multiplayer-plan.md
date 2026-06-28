# Frontend Online Multiplayer — Implementation Plan

## 1. Current State Analysis

### What exists

- **Local two-player chess**: fully functional — piece selection, legal move validation, captures, en passant, castling, pawn promotion, check detection, turn indicator
- **REST API layer** (`src/services/api.ts`): `createGame`, `joinGame`, `leaveGame`, `getRoomState`, `getMoveHistory`, `getGameList` — complete and wired
- **WebSocket layer** (`src/services/socket.ts`): `connectToGame` creates a typed `Socket<ServerToClientEvents, ClientToServerEvents>`, connects to `/games` namespace, auto-emits `client:joinRoom` on connect. `disconnectFromGame` tears down.
- **Lobby overlays**: `CreateRoomOverlay.tsx` and `EnterRoomOverlay.tsx` with multi-step UI (nickname input → room creation/joining → waiting screen). Both call REST APIs and then `connectToGame`.
- **Shared library** (`libs/shared`): `WS` constants, `ServerToClientEvents`, `ClientToServerEvents`, `GameState`, `MoveResult` — all typed and consumable from frontend.

### What's missing

- **WebSocket event listeners**: no `room:move`, `room:ready`, `room:resign`, `room:drawOffer`, `room:drawResponse` handlers are registered anywhere
- **Navigation from lobby to game**: overlays never call `navigate('/play')`
- **playerId/roomId propagation**: socket is created in overlays but never reaches Chessboard
- **Online move flow**: Chessboard applies moves locally, never sends them to server
- **Game actions UI**: no resign/draw buttons
- **Game-over screen**: no result display
- **FEN restoration**: no way to restore board from server FEN (for reconnection)
- **Camera per player color**: no camera initialization based on player side

### Current file structure (relevant files)

```
apps/3dchess_front/src/
├── index.tsx                        # React root + Canvas + BrowserRouter
├── Experience.tsx                   # Routes: / → MainMenu, /play → GameScene
├── style.css                        # Global styles (overlay panel CSS)
├── components/
│   ├── Chessboard.tsx               # Core: board, pieces, click handling, move logic
│   ├── AnimatedPiece.tsx            # Individual piece with lerp animation
│   ├── SquareHighlight.tsx          # Shader-based move/check highlight
│   ├── PawnPromotion.tsx            # Portal-based promotion UI
│   ├── CameraSnap.tsx               # Orbit camera snap to fixed angles
│   ├── TurnIndicator.tsx            # 3D text showing current turn
│   ├── GlassPanel.tsx               # Frosted glass post-processing
│   ├── GlassButton.tsx              # Interactive glass button
│   ├── CreateRoomOverlay.tsx        # HTML: create room → waiting
│   └── EnterRoomOverlay.tsx         # HTML: join room → waiting
├── Screens/
│   ├── MainMenu.tsx                 # 3D title + Create/Enter/Explore buttons
│   └── GameScene.tsx                # Wraps Chessboard + debug overlays
├── types/
│   ├── Piece.ts                     # Piece interface
│   ├── Gamestate.ts                 # Local GameState (5 booleans)
│   └── Interactionstate.ts          # Selection UI state
├── data/
│   ├── initialPieces.ts             # Builds 32-piece array from GLTF
│   └── promotionPieces.ts           # 4 promo piece options
├── utils/
│   ├── fenTranslation.ts            # cardinalToSquare / squareToCardinal
│   ├── moveExecution.ts             # computeNextPieces()
│   ├── captureLogic.ts              # resolveCapture()
│   └── castleLogic.ts               # resolveCastling()
├── services/
│   ├── socket.ts                    # connectToGame / disconnectFromGame
│   ├── api.ts                       # REST API functions
│   └── apiTypes.ts                  # Local API type definitions
└── shaders/                         # GLSL shaders (unchanged)
```

---

## 2. Architecture Decisions

### 2.1 Local vs Online Mode

Both modes are preserved:

| Mode       | Trigger                                 | Flow                                                                                                                             |
| ---------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Local**  | MainMenu → "Explore"                    | Navigates to `/play?mode=local`. Chessboard works as-is (two players, same screen).                                              |
| **Online** | MainMenu → "Create Room" / "Enter Room" | REST API → WS connect → navigate to `/play?mode=online`. Chessboard sends moves to server, applies moves from server broadcasts. |

Chessboard detects mode via props: no `multiplayerConfig` → local mode (unchanged behavior). With `multiplayerConfig` → online mode (new behavior).

### 2.2 Move Flow (Online)

```
┌──────────────┐    click piece     ┌──────────────┐
│  Player A    │ ──────────────────▶│  Chessboard   │
│  (White)     │                    │  (local.js)   │
└──────────────┘                    │  validate     │
                                    │  highlight    │
                                    └──────┬───────┘
                                           │ client:makeMove
                                           ▼
                                    ┌──────────────┐
                                    │  Server       │
                                    │  validate     │
                                    │  persist      │
                                    └──────┬───────┘
                                           │ room:move (to ALL in room)
                                           ▼
                     ┌─────────────────────────────────────┐
                     │  ALL clients apply:                 │
                     │  chessGame.move() + computePieces() │
                     │  update turn + emitGameState        │
                     └─────────────────────────────────────┘
```

**Key principle**: The server is authoritative. Client chess.js is for optimistic UI only. Moves are applied ONLY when the `room:move` event arrives from the server — never on local click alone.

**Promotion flow (online)**:

```
Click pawn → validate local → promotion needed?
  → Show PawnPromotion UI
  → User picks piece (double-click)
  → Confirm → emit client:makeMove({from, to, promotion: 'q'|'r'|'b'|'n'})
  → Wait for room:move (server broadcasts including promotion piece type)
  → Apply move + swap piece geometry/material
```

After sending `client:makeMove`, the board is disabled (no further clicks accepted) until `room:move` arrives. This prevents race conditions and ensures the server's version of the move is what gets rendered.

### 2.3 Camera Strategy

| Player | Initial Position | LookAt    | Rationale                               |
| ------ | ---------------- | --------- | --------------------------------------- |
| White  | `[0, 2.5, -8]`   | `[0,0,0]` | Behind own pieces, looking toward black |
| Black  | `[0, 2.5, 8]`    | `[0,0,0]` | Behind own pieces, looking toward white |

- OrbitControls **enabled** (`makeDefault`, enabled=true) — user can rotate freely
- **Reset Camera button** (HTML overlay) — animates camera back to initial position via `useFrame` lerp
- **Snap toggle checkbox** (HTML overlay) — enables/disables CameraSnap (replaces leva `snapEnabled`)

The initial camera position is set in Chessboard's `useEffect` on mount:

```typescript
useEffect(() => {
  if (!multiplayerConfig) return;
  const pos: [number, number, number] =
    multiplayerConfig.playerColor === 'w' ? [0, 2.5, -8] : [0, 2.5, 8];
  // useThree().camera.position.set(...pos) won't work directly in useEffect
  // because OrbitControls takes over. Instead, we set the controls target
  // and camera position via the controlsRef.
}, [multiplayerConfig]);
```

### 2.4 GameContext Design

A React Context to carry game session data across the app, eliminating prop drilling:

```typescript
// src/context/GameContext.tsx

interface GameSession {
  roomId: string | null;
  playerId: string | null;
  playerColor: PlayerColor | null; // 'w' | 'b'
  gameState: SharedGameState | null; // from @3dchess/shared
  connectionStatus: 'idle' | 'connecting' | 'waiting' | 'playing';
  drawOfferStatus: 'none' | 'offered' | 'received'; // for GameActions dropdown
}

interface GameContextValue {
  session: GameSession;
  socket: GameSocket | null;
  setSession: (patch: Partial<GameSession>) => void;
  setSocket: (s: GameSocket | null) => void;
  clearSession: () => void;
}
```

**Provider placement**: wraps entire app in `index.tsx` inside `<BrowserRouter>` but outside `<Canvas>` (since we need access to context in HTML overlays that are siblings to Canvas).

**Data flow**:

```
CreateRoomOverlay / EnterRoomOverlay
  → setSession({ roomId, playerId, playerColor: 'w'|'b' })
  → setSocket(connectToGame({ roomId, playerId }))
  → socket listens for room:ready
  → setSession({ connectionStatus: 'playing', gameState })
  → navigate('/play?mode=online')

GameScene
  → reads session + socket from context
  → passes multiplayerConfig to Chessboard
  → renders GameActions + GameOverScreen based on session state

Chessboard
  → receives multiplayerConfig via props (or reads from context directly)
  → listens for room:move, room:resign, room:drawOffer, room:drawResponse, room:error
```

### 2.5 Draw / Resign Flow

**Resign**:

```
Player clicks "Resign"
  → emit client:resignGame({ roomId, playerId })
  → server validates, sets game as finished with winner = opponent
  → server broadcasts room:resign (full GameState) to room
  → ALL clients receive room:resign
  → set gameOver = true, show GameOverScreen
```

**Draw offer**:

```
Player A clicks "Offer Draw"
  → emit client:drawOffer({ roomId, playerId })
  → server validates, sets pendingDrawOffer
  → server sends room:drawOffer to opponent (Player B)
  → Player A sees "Draw offered (waiting...)"
  → Player B sees "Accept Draw" / "Decline Draw"
  → Player B clicks Accept
    → emit client:drawResponse({ roomId, playerId, accept: true })
    → server processes, game ends as draw
    → server broadcasts room:drawResponse (GameState) to room
    → ALL clients show GameOverScreen "Draw by agreement"
  → OR Player B clicks Decline
    → emit client:drawResponse({ roomId, playerId, accept: false })
    → server clears pendingDrawOffer
    → server broadcasts room:drawResponse (GameState) to room
    → Both players return to normal play
```

### 2.6 Debug UI Removal

| Removed                                        | Reason                                         |
| ---------------------------------------------- | ---------------------------------------------- |
| `leva` + `useControls({ wireframe })`          | Debug-only wireframe toggle                    |
| `leva` + `useControls({ snapEnabled })`        | Replaced by HTML toggle                        |
| `<Perf position="top-left" />` from `r3f-perf` | FPS monitor, not needed in final build         |
| `<WireframeToggle>` component                  | Depends on leva wireframe                      |
| `snapEnabled` from leva                        | Replaced by `useState` + CameraControls toggle |

Note: `leva` and `r3f-perf` packages are **not** removed from `package.json` — they may be useful during development. They are simply not rendered in the component tree.

---

## 3. Component Tree (Target State)

```
index.tsx
├── <BrowserRouter>
│   └── <GameContext.Provider>                    // NEW
│       └── <Canvas camera={...}>
│           └── <Experience>
│               <Suspense>
│                 <Routes>
│                   <Route path="/" element={<MainMenu />}>
│                     [MainMenu 3D scene]
│                     ├── <CreateRoomOverlay />    // MODIFIED
│                     └── <EnterRoomOverlay />     // MODIFIED
│                   </Route>
│                   <Route path="/play" element={<GameScene />}>
│                     [GameScene]
│                     ├── <Chessboard />           // MODIFIED (multiplayer mode)
│                     │   ├── <OrbitControls />
│                     │   ├── <CameraSnap />       // snap toggle from state
│                     │   ├── board meshes
│                     │   ├── <AnimatedPiece /> x32
│                     │   ├── <PawnPromotion />
│                     │   └── <TurnIndicator />
│                     ├── <CameraControls />       // NEW: HTML overlay
│                     │   ├── Reset Camera button
│                     │   └── Snap toggle checkbox
│                     ├── <GameActions />           // NEW: HTML overlay
│                     │   ├── Resign button
│                     │   ├── Offer Draw button
│                     │   └── Accept/Decline Draw (contextual)
│                     └── <GameOverScreen />        // NEW: HTML overlay
│                         ├── Result text
│                         └── Return to Menu button
│                   </Route>
│                 </Routes>
│               </Suspense>
│       </Canvas>
```

Note: HTML overlays (`CameraControls`, `GameActions`, `GameOverScreen`) are rendered as siblings to `<Canvas>` inside `GameScene`, not inside the 3D canvas. They use absolute positioning via CSS.

---

## 4. Detailed Design

### 4.1 `src/context/GameContext.tsx` (NEW)

```typescript
import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { PlayerColor, GameState as SharedGameState } from '@3dchess/shared';
import { GameSocket } from '../services/socket.ts';

interface GameSession {
  roomId: string | null;
  playerId: string | null;
  playerColor: PlayerColor | null;
  gameState: SharedGameState | null;
  connectionStatus: 'idle' | 'connecting' | 'waiting' | 'playing';
  drawOfferStatus: 'none' | 'offered' | 'received';
}

interface GameContextValue {
  session: GameSession;
  socket: GameSocket | null;
  setSession: (patch: Partial<GameSession>) => void;
  setSocket: (s: GameSocket | null) => void;
  clearSession: () => void;
}

const INITIAL_SESSION: GameSession = {
  roomId: null,
  playerId: null,
  playerColor: null,
  gameState: null,
  connectionStatus: 'idle',
  drawOfferStatus: 'none',
};

const GameContext = createContext<GameContextValue>(null!);

export function GameContextProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<GameSession>(INITIAL_SESSION);
  const [socket, setSocket] = useState<GameSocket | null>(null);

  const updateSession = useCallback((patch: Partial<GameSession>) => {
    setSessionState(prev => ({ ...prev, ...patch }));
  }, []);

  const clearSession = useCallback(() => {
    if (socket) {
      socket.disconnect();
    }
    setSessionState(INITIAL_SESSION);
    setSocket(null);
  }, [socket]);

  return (
    <GameContext.Provider value={{ session, socket, setSession: updateSession, setSocket, clearSession }}>
      {children}
    </GameContext.Provider>
  );
}

export function useGameContext() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGameContext must be used within GameContextProvider');
  return ctx;
}
```

### 4.2 `src/utils/fenToPieces.ts` (NEW)

Converts a FEN string (from server `GameState.fen`) into a `Piece[]` array for rendering. Needed for:

- Reconnection via `room:gameStateResponse`
- Initial board restoration if server sends non-starting FEN on `room:ready`

**Algorithm**:

```
parseFen(fen):
  placement = fen.split(' ')[0]   // "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR"
  ranks = placement.split('/')     // 8 strings, rank 8 → rank 1
  pieces = []

  pieceCounters = { wPawn:0, bPawn:0, wRook:0, bRook:0, wKnight:0, bKnight:0, wBishop:0, bBishop:0 }

  for each rank (i = 0..7):
    file = 0  // a-h
    for each char in ranks[i]:
      if char is digit:
        file += digit
      else:
        color = char.isUpper ? 'w' : 'b'
        type = char.toUpper
        pieceId = `${color}${type}${pieceCounters[color+type]++}`
        pos3d = squareToCardinal(file + rank)  // file = a-h, rank = 8-i
        geometry = getGeometry(nodes, type, pieceId)
        material = color === 'w' ? materials.Lights : materials.Darks
        rotation = getRotation(type)
        pieces.push({ id, geometry, material, pos, color, rotation })
        file++

  return pieces
```

**Piece ID counter ensures uniqueness**: `wPawn0..7`, `bRook0..1`, etc. The counter increments per type+color so IDs match the `computeNextPieces`/`resolveCastling`/`resolveCapture` expectations.

### 4.3 `src/services/socket.ts` (MODIFIED)

Add type-safe emit helpers:

```typescript
import {
  ClientToServerEvents,
  JoinRoomPayload,
  MakeMovePayload,
  DrawResponsePayload,
  RoomIdPayload,
  ServerToClientEvents,
  WS,
} from '@3dchess/shared';
import { io, Socket } from 'socket.io-client';

const API_URL = import.meta.env.VITE_BACK_URL;
const API_PORT = import.meta.env.VITE_BACK_PORT;

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const connectToGame = (joinRoomPayload: JoinRoomPayload): GameSocket => {
  const socket: GameSocket = io(`${API_URL}:${API_PORT}/games`, {
    reconnection: true,
  });
  socket.on('connect', () => {
    socket.emit(WS.JoinRoom, joinRoomPayload);
  });
  return socket;
};

export const disconnectFromGame = (socket: GameSocket) => {
  socket.disconnect();
};

// ── Type-safe emit helpers ──

export const sendMove = (socket: GameSocket, payload: MakeMovePayload) => {
  socket.emit(WS.MakeMove, payload);
};

export const sendDrawOffer = (
  socket: GameSocket,
  payload: RoomIdPayload & { playerId: string },
) => {
  socket.emit(WS.DrawOffer, payload);
};

export const sendDrawResponse = (socket: GameSocket, payload: DrawResponsePayload) => {
  socket.emit(WS.DrawResponse, payload);
};

export const sendResign = (socket: GameSocket, payload: RoomIdPayload & { playerId: string }) => {
  socket.emit(WS.ResignGame, payload);
};

export const sendGetGameState = (socket: GameSocket, payload: RoomIdPayload) => {
  socket.emit(WS.GetGameState, payload);
};
```

### 4.4 `src/components/CreateRoomOverlay.tsx` (MODIFIED)

**Current behavior**: Calls `createGame()` → shows room ID → calls `connectToGame()` → shows "Waiting..." → does nothing further.

**New behavior**: After connecting WS, listens for `room:ready` to trigger navigation.

Changes:

1. Import `useGameContext` and `useNavigate`
2. On `createGame` success:
   - `setSession({ roomId, playerId, playerColor: 'w', connectionStatus: 'connecting' })`
   - `socket = connectToGame({ roomId, playerId })`
   - `setSocket(socket)`
   - Register `socket.on(WS.Ready, (gameState) => { setSession({ gameState, connectionStatus: 'playing' }); navigate('/play?mode=online'); })`
   - Register `socket.on(WS.Waiting, (gameState) => { setSession({ gameState, connectionStatus: 'waiting' }) })`
   - If already receiving `room:ready` immediately (second player already in room), navigate
3. Cleanup on unmount/leave: `clearSession()`

**Leave button**: Calls `leaveGame()` REST API + `clearSession()` (which disconnects socket).

### 4.5 `src/components/EnterRoomOverlay.tsx` (MODIFIED)

Same pattern as CreateRoomOverlay but:

- Calls `joinGame(roomId, playerName)` REST API
- `playerColor = 'b'` (joiner is always black)
- Same WS listener registration for `room:ready` / `room:waiting`

### 4.6 `src/components/Chessboard.tsx` (MODIFIED)

**New props**:

```typescript
interface ChessboardProps extends React.JSX.IntrinsicElements['group'] {
  onTurnChange?: (turn: 'w' | 'b') => void;
  onGameStateChange?: (state: GameState) => void;
  multiplayer?: {
    socket: GameSocket;
    playerColor: 'w' | 'b';
    roomId: string;
    playerId: string;
  };
}
```

**New `useEffect` — WS listeners** (only when `multiplayer` is provided):

```typescript
useEffect(() => {
  if (!multiplayer) return;
  const { socket } = multiplayer;

  const handleMove = (moveResult: MoveResult) => {
    const move = chessGame.current.move({
      from: moveResult.from,
      to: moveResult.to,
      promotion: moveResult.promotion,
    });
    if (move) {
      const movingPieceId = findPieceIdAt(moveResult.from);
      setPieces((prev) => computeNextPieces(prev, movingPieceId, targetPos, move));
      // If promotion, swap geometry/material
      if (moveResult.promotion) {
        /* swap piece geometry */
      }
      setTurn(chessGame.current.turn());
      emitGameState();
    }
  };

  const handleResign = (gameState: GameState) => {
    // update local gameState, show game over
  };

  const handleDrawOffer = (data) => {
    // update context drawOfferStatus = 'received'
  };

  const handleDrawResponse = (gameState: GameState) => {
    // update gameState, if draw → game over
  };

  const handleError = (error) => {
    // show error, re-enable board
  };

  socket.on(WS.Move, handleMove);
  socket.on(WS.Resign, handleResign);
  socket.on(WS.DrawOffer, handleDrawOffer);
  socket.on(WS.DrawResponse, handleDrawResponse);
  socket.on(WS.GameStateResponse, handleGameStateResponse);
  socket.on(WS.Error, handleError);

  return () => {
    socket.off(WS.Move, handleMove);
    socket.off(WS.Resign, handleResign);
    socket.off(WS.DrawOffer, handleDrawOffer);
    socket.off(WS.DrawResponse, handleDrawResponse);
    socket.off(WS.GameStateResponse, handleGameStateResponse);
    socket.off(WS.Error, handleError);
  };
}, [multiplayer]);
```

**Modified click handler** (in `handleSquareClick`):

Before the existing local logic, add early exit for online mode:

```typescript
if (multiplayer) {
  // Guard: only allow clicks on own turn
  if (chessGame.current.turn() !== multiplayer.playerColor) return;

  // ... validate locally (same as before) ...
  // ... if promoting: set pendingPromotion + show UI ...

  // Send move to server
  const payload = {
    roomId: multiplayer.roomId,
    playerId: multiplayer.playerId,
    from,
    to,
    promotion: undefined, // set if pawn promotion
  };
  sendMove(multiplayer.socket, payload);

  // Disable interaction until server responds
  dispatch({ type: 'deselect' });
  return; // Don't apply locally — wait for room:move
}

// ── Existing local-only logic below ──
```

**Modified promotion handler** (in `handlePromotionClick`):

Similar split: in online mode, emit `client:makeMove` with promotion, wait for `room:move`. Don't apply locally.

**Camera initialization**:

```typescript
const controlsRef = useRef<ElementRef<typeof OrbitControls>>(null);

useEffect(() => {
  if (!multiplayer) return;
  const pos = multiplayer.playerColor === 'w' ? ([0, 2.5, -8] as const) : ([0, 2.5, 8] as const);
  // Wait a tick for OrbitControls to mount
  requestAnimationFrame(() => {
    controlsRef.current?.object.position.set(...pos);
    controlsRef.current?.target.set(0, 0, 0);
    controlsRef.current?.update();
  });
}, [multiplayer]);
```

**New helper — findPieceIdAt(square)**:

Needed to identify which piece moved in `room:move` handler:

```typescript
const findPieceIdAt = (square: Square): string => {
  const pos = squareToCardinal(square);
  const piece = pieces.find(
    (p) => Math.abs(p.pos[0] - pos[0]) < 0.1 && Math.abs(p.pos[2] - pos[2]) < 0.1,
  );
  return piece?.id ?? '';
};
```

**Board interaction guard**:

When it's not the player's turn (online), or while waiting for server response, the interaction plane's `onClick` and piece `onClick` should be no-ops. A `isMyTurn` flag can be computed:

```typescript
const isMyTurn = !multiplayer || chessGame.current.turn() === multiplayer.playerColor;
```

Pass to piece `onClick` and plane `onClick` handlers: return early if `!isMyTurn`.

### 4.7 `src/Screens/GameScene.tsx` (MODIFIED)

**New responsibilities**:

1. Read `mode` from URL search params (`?mode=local` or `?mode=online`)
2. Read `GameContext` for online session data
3. Pass `multiplayer` config to Chessboard
4. Render HTML overlays: `CameraControls`, `GameActions`, `GameOverScreen`
5. Remove leva controls, r3f-perf, WireframeToggle

```typescript
import { useSearchParams } from 'react-router-dom';
import { Suspense, useState } from 'react';
import Chessboard from '../components/Chessboard.tsx';
import CameraControls from '../components/CameraControls.tsx';
import GameActions from '../components/GameActions.tsx';
import GameOverScreen from '../components/GameOverScreen.tsx';
import { useGameContext } from '../context/GameContext.tsx';
import { GameState } from '../types/Gamestate.ts';

export default function GameScene() {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') as 'local' | 'online' | null;
  const { session, socket } = useGameContext();

  const [turn, setTurn] = useState<'w' | 'b'>('w');
  const [gameState, setGameState] = useState<GameState>({
    isCheckmate: false,
    isStalemate: false,
    isDraw: false,
    isGameOver: false,
    isCheck: false,
  });
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [showGameOver, setShowGameOver] = useState(false);

  const multiplayerConfig = mode === 'online' && socket && session.playerColor
    ? { socket, playerColor: session.playerColor, roomId: session.roomId!, playerId: session.playerId! }
    : undefined;

  return (
    <>
      <Suspense>
        <Chessboard
          onTurnChange={setTurn}
          onGameStateChange={(gs) => {
            setGameState(gs);
            if (gs.isGameOver) setShowGameOver(true);
          }}
          multiplayer={multiplayerConfig}
        />
      </Suspense>

      {mode === 'online' && (
        <>
          <CameraControls
            snapEnabled={snapEnabled}
            onSnapToggle={setSnapEnabled}
            playerColor={session.playerColor!}
          />
          <GameActions
            socket={socket!}
            roomId={session.roomId!}
            playerId={session.playerId!}
            drawOfferStatus={session.drawOfferStatus}
            isGameOver={gameState.isGameOver}
          />
        </>
      )}

      {showGameOver && (
        <GameOverScreen
          gameState={gameState}
          sharedGameState={session.gameState}
          playerColor={session.playerColor}
        />
      )}
    </>
  );
}
```

### 4.8 `src/components/CameraControls.tsx` (NEW)

HTML overlay with:

- **Reset Camera** button: triggers animation to default position per player color
- **Snap toggle** checkbox: enables/disables CameraSnap

```typescript
interface CameraControlsProps {
  snapEnabled: boolean;
  onSnapToggle: (enabled: boolean) => void;
  playerColor: 'w' | 'b';
  controlsRef?: React.RefObject<...>;
}
```

The reset camera animation needs access to `OrbitControls`. Options:

1. Accept `controlsRef` as prop (drilled down from Chessboard → GameScene → CameraControls)
2. Use a callback pattern

**Choice**: Accept `controlsRef` as optional prop. GameScene passes it from Chessboard via a ref forwarding pattern OR we lift the controlsRef to GameScene.

**Simpler approach**: Lift `controlsRef` to GameScene level. Chessboard and CameraControls both receive it.

Implementation detail for reset animation:

```typescript
function CameraControls({ snapEnabled, onSnapToggle, playerColor, controlsRef }: CameraControlsProps) {
  const [animating, setAnimating] = useState(false);
  const targetPos = useRef<THREE.Vector3>();

  const handleReset = () => {
    if (!controlsRef?.current) return;
    const pos = playerColor === 'w' ? [0, 2.5, -8] : [0, 2.5, 8];
    targetPos.current = new THREE.Vector3(...pos);
    setAnimating(true);
  };

  // Animation loop
  useFrame((_, delta) => {
    if (!animating || !targetPos.current || !controlsRef?.current) return;
    const controls = controlsRef.current;
    controls.target.lerp(new THREE.Vector3(0, 0, 0), 0.05);
    controls.object.position.lerp(targetPos.current, 0.05);
    controls.update();
    if (controls.object.position.distanceTo(targetPos.current) < 0.01) {
      setAnimating(false);
    }
  });

  return (
    <div className="camera-controls">
      <button className="overlay-btn-secondary" onClick={handleReset}>Reset Camera</button>
      <label><input type="checkbox" checked={snapEnabled} onChange={e => onSnapToggle(e.target.checked)} /> Snap</label>
    </div>
  );
}
```

CSS for `.camera-controls`: fixed position, top-right corner, vertical layout.

### 4.9 `src/components/GameActions.tsx` (NEW)

HTML overlay dropdown in bottom-right corner. States:

| State                         | Buttons shown               |
| ----------------------------- | --------------------------- |
| `none` (default)              | Resign, Offer Draw          |
| `offered` (you offered)       | "Draw offered (waiting...)" |
| `received` (opponent offered) | Accept Draw, Decline Draw   |
| game over                     | (hidden)                    |

```typescript
interface GameActionsProps {
  socket: GameSocket;
  roomId: string;
  playerId: string;
  drawOfferStatus: 'none' | 'offered' | 'received';
  isGameOver: boolean;
}

export default function GameActions({ socket, roomId, playerId, drawOfferStatus, isGameOver }: GameActionsProps) {
  if (isGameOver) return null;

  return (
    <div className="game-actions">
      {drawOfferStatus === 'none' && (
        <>
          <button onClick={() => sendResign(socket, { roomId, playerId })}>Resign</button>
          <button onClick={() => sendDrawOffer(socket, { roomId, playerId })}>Offer Draw</button>
        </>
      )}
      {drawOfferStatus === 'offered' && (
        <span>Draw offered — waiting for opponent...</span>
      )}
      {drawOfferStatus === 'received' && (
        <>
          <button onClick={() => sendDrawResponse(socket, { roomId, playerId, accept: true })}>Accept Draw</button>
          <button onClick={() => sendDrawResponse(socket, { roomId, playerId, accept: false })}>Decline Draw</button>
        </>
      )}
    </div>
  );
}
```

### 4.10 `src/components/GameOverScreen.tsx` (NEW)

HTML overlay in center of screen. Shows result text and Return to Menu button.

```typescript
interface GameOverScreenProps {
  gameState: GameState;           // local GameState (5 booleans)
  sharedGameState: SharedGameState | null;  // server GameState (has result, winner)
  playerColor: PlayerColor | null;
}

export default function GameOverScreen({ gameState, sharedGameState, playerColor }: GameOverScreenProps) {
  const navigate = useNavigate();
  const { clearSession } = useGameContext();

  const resultText = getResultText(gameState, sharedGameState, playerColor);

  const handleReturn = () => {
    clearSession();
    navigate('/');
  };

  return (
    <div className="game-over-overlay">
      <div className="game-over-panel">
        <h1>{resultText.title}</h1>
        <p>{resultText.subtitle}</p>
        <button className="overlay-btn-primary" onClick={handleReturn}>Return to Menu</button>
      </div>
    </div>
  );
}
```

**Result text mapping**:

```
| Condition              | Title                    | Subtitle                |
|------------------------|--------------------------|-------------------------|
| Checkmate + you win    | Checkmate! You Win       | "Well played!"          |
| Checkmate + you lose   | Checkmate! You Lose      | "Better luck next time" |
| Stalemate              | Stalemate! Draw          | "The game ends in a draw" |
| Draw (agreed)          | Draw by Agreement        | "Both players agreed to a draw" |
| Resignation + you win  | Opponent Resigned        | "You win by resignation" |
| Resignation + you lose | You Resigned             | "You forfeited the game" |
| Opponent disconnected  | Opponent Disconnected    | "You win by forfeit"    |
```

Use shared `GameState.result` / `GameState.winner` compared against `playerColor` to determine win/loss.

### 4.11 `src/Screens/MainMenu.tsx` (MODIFIED)

Wire the "Explore" button click to navigate with `mode=local`:

```typescript
const navigate = useNavigate();

// In the Explore text3D onClick:
navigate('/play?mode=local');
```

The Create/Enter overlay toggle logic is unchanged (they're rendered as siblings, not navigated to).

### 4.12 `src/Experience.tsx` (MINOR CHANGE)

No changes needed. Routes already exist for `/` and `/play`. The `mode` query param is read inside GameScene.

### 4.13 `src/index.tsx` (MODIFIED)

Wrap app with `GameContextProvider`:

```typescript
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Canvas } from '@react-three/fiber';
import { GameContextProvider } from './context/GameContext.tsx';
import Experience from './Experience.tsx';
import './style.css';

const root = ReactDOM.createRoot(document.querySelector('#root')!);
root.render(
  <BrowserRouter>
    <GameContextProvider>
      <Canvas shadows dpr={[1, 2]} gl={{ alpha: true }} camera={{ fov: 60, near: 0.1, far: 200, position: [-2, 2, 8] }}>
        <Experience />
      </Canvas>
    </GameContextProvider>
  </BrowserRouter>
);
```

Note: `GameContextProvider` is inside `BrowserRouter` (because GameOverScreen needs `useNavigate`), and wraps `Canvas`. HTML overlays that use context are rendered inside `Experience` / `GameScene` which is inside Canvas but the overlays themselves are React components that don't use R3F hooks.

**Problem**: HTML overlays (GameActions, GameOverScreen, CameraControls) are rendered inside `<Canvas>` in the React tree, but their DOM output needs to be outside the Canvas DOM. Currently, `CreateRoomOverlay` and `EnterRoomOverlay` in `MainMenu.tsx` use `ReactDOM.createPortal` to render overlays outside the Canvas. We need to do the same for the new overlays.

**Solution**: Use `createPortal` for all HTML overlays, rendering into a dedicated `<div id="overlay-root">` in `index.html`.

Actually, let me check how CreateRoomOverlay currently renders. It might be using `createPortal` or just be a regular component.

Let me check... Actually, looking at the current structure, `CreateRoomOverlay` is rendered inside `<MainMenu>` which is inside `<Canvas>`. React allows rendering non-R3F elements inside Canvas as long as they don't use R3F hooks. HTML elements just render as regular DOM. So the overlays work fine as direct children without portals.

For the new overlays (GameActions, etc.), they'll be rendered inside GameScene which is inside the Routes which are inside Canvas. As long as they don't use R3F hooks (useThree, useFrame, etc.), they'll render as regular HTML.

CameraControls is the exception — it uses `useFrame`. That needs to be an R3F component. Options:

1. Keep CameraControls as an R3F component (renders null, uses useFrame) but use React portals for the button/checkbox HTML
2. Make CameraControls a regular HTML component that communicates with the camera via a callback or ref

**Decision**: CameraControls uses `useFrame` for camera animation. It should be rendered inside the Canvas but use `createPortal` for its HTML UI. Or, split it: a `CameraAnimator` R3F component (useFrame only) + a `CameraControlsUI` HTML component (buttons).

Actually, the simpler approach: have `CameraControls` be inside the Canvas, use `useFrame`, and render its HTML buttons via `createPortal` to `document.body`. This is the pattern that `leva` itself uses.

Let me make CameraControls use `createPortal` for its HTML:

```typescript
import { createPortal } from 'react-dom';
import { useFrame } from '@react-three/fiber';

export default function CameraControls({ ... }) {
  // useFrame for animation
  useFrame(...);

  // HTML via portal
  return createPortal(
    <div className="camera-controls">
      <button onClick={handleReset}>Reset Camera</button>
      <label><input type="checkbox" checked={snapEnabled} onChange={...} /> Snap</label>
    </div>,
    document.body
  );
}
```

GameActions and GameOverScreen don't need useFrame, so they can render normally as HTML elements inside the Canvas React tree (React will place them in the DOM correctly).

### 4.14 `src/types/Gamestate.ts` (MODIFIED — optional)

Extend local `GameState` with fields needed by GameOverScreen:

```typescript
export interface GameState {
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  isGameOver: boolean;
  isCheck: boolean;
  result?: 'checkmate' | 'stalemate' | 'draw' | 'resignation' | 'timeout' | null;
  winner?: 'w' | 'b' | null;
}
```

Or keep `GameState` as-is and pass `sharedGameState` (from context) separately to GameOverScreen for result/winner info.

**Decision**: Keep local `GameState` minimal. Pass shared `GameState` separately. This avoids confusion between the two `GameState` types that already exist (local vs shared).

### 4.15 CSS additions (`src/style.css`)

New classes for the new HTML overlays:

```css
/* Camera controls — top-right */
.camera-controls {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 100;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
}

/* Game actions — bottom-right */
.game-actions {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 100;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* Game over overlay — centered */
.game-over-overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.game-over-panel {
  /* same as .overlay-container */
  width: 420px;
  padding: 32px;
  background: rgba(20, 20, 25, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  text-align: center;
  color: #e4e1dc;
}

.game-over-panel h1 {
  font-size: 28px;
  margin-bottom: 8px;
}

.game-over-panel p {
  color: #8b8b8b;
  margin-bottom: 24px;
}
```

---

## 5. Edge Cases

### 5.1 Opponent disconnects

Server emits `room:playerDisconnect` with `{ playerId }`. Client should:

- Show a non-intrusive notification: "Opponent disconnected. Waiting for reconnection..."
- Keep the game alive (server preserves state)
- If opponent reconnects, resume
- Optionally add a "Leave Game" button during disconnect

**Implementation**: listen for `room:playerDisconnect` in Chessboard's useEffect, update connectionStatus in context.

### 5.2 Page refresh during game

If a player refreshes the browser:

- GameContext is lost (useState — not persisted)
- REST `GET /games/:roomId` to recover game state
- Reconnect WS with same `playerId` (lost unless stored)
- Problem: `playerId` is lost on refresh unless persisted

**Mitigation**: store `roomId` and `playerId` in `localStorage` or `sessionStorage` when creating/joining. On mount, check for stored IDs and attempt reconnection. Use REST `getRoomState(roomId)` to get current board state, then connect WS.

This is a V2 feature. For now, document the limitation: refreshing during a game requires re-entering the room ID.

### 5.3 Promotion in online mode

When a pawn reaches the 8th rank:

1. Chessboard detects promotion needed (local validation)
2. Shows PawnPromotion UI
3. User picks piece → emits `client:makeMove({ from, to, promotion: 'q'|'r'|'b'|'n' })`
4. Server validates, moves, broadcasts `room:move` (includes promotion type in MoveResult)
5. All clients apply: `chessGame.current.move({ from, to, promotion })` + computeNextPieces + swap piece geometry

**Important**: MoveResult from shared library includes `promotion` field. We use this to swap the pawn's geometry to the promoted piece.

```typescript
// In room:move handler
if (moveResult.promotion) {
  const promoData = getPromotionPieceData(nodes, materials, moveResult.color, promotionName);
  setPieces((prev) =>
    prev.map((p) =>
      p.id === movingPieceId
        ? {
            ...p,
            geometry: promoData.geometry,
            material: promoData.material,
            rotation: promoData.rotation,
          }
        : p,
    ),
  );
}
```

### 5.4 Invalid move (server rejection)

If server rejects a move (e.g., out of turn, illegal move, game already finished):

- Server sends `room:error` to the offending client
- Client re-enables board interaction
- Shows error message (toast or inline)

The error is sent only to the client that made the invalid move, not broadcast to the room.

---

## 6. Implementation Order

| Step | Description                                                                                          | Dependencies                            | Verification                      |
| ---- | ---------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------- |
| 1    | `GameContext.tsx` — context provider + hook                                                          | None                                    | TypeScript compiles               |
| 2    | `socket.ts` — add emit helpers                                                                       | None                                    | TypeScript compiles               |
| 3    | `fenToPieces.ts` — FEN → Piece[]                                                                     | `fenTranslation.ts`, `initialPieces.ts` | Manual test with sample FEN       |
| 4    | `Chessboard.tsx` — multiplayer mode (WS listeners, click handler split, camera init, isMyTurn guard) | GameContext, socket helpers             | `npm run lint`                    |
| 5    | `CreateRoomOverlay.tsx` — integrate context + navigate on ready                                      | GameContext, socket                     | Manual test                       |
| 6    | `EnterRoomOverlay.tsx` — integrate context + navigate on ready                                       | GameContext, socket                     | Manual test                       |
| 7    | `MainMenu.tsx` — wire Explore to `/play?mode=local`                                                  | None                                    | Click Explore                     |
| 8    | `GameScene.tsx` — wire multiplayer, render overlays, remove debug UI                                 | Chessboard changes, overlays            | `npm run lint`                    |
| 9    | `CameraControls.tsx` — reset camera + snap toggle                                                    | GameScene                               | Manual test                       |
| 10   | `GameActions.tsx` — resign/draw dropdown                                                             | socket helpers, context                 | Manual test                       |
| 11   | `GameOverScreen.tsx` — result display + return to menu                                               | context, navigate                       | Manual test                       |
| 12   | `index.tsx` — wrap with GameContextProvider                                                          | GameContext                             | `npm run lint`                    |
| 13   | CSS additions — style new overlays                                                                   | All overlay components                  | Visual check                      |
| 14   | Full integration test                                                                                | Everything above                        | Run backend + two browser windows |

---

## 7. What stays unchanged

- `AnimatedPiece.tsx` — animation logic
- `SquareHighlight.tsx` — highlight shader
- `PawnPromotion.tsx` — promotion UI (used in both modes)
- `TurnIndicator.tsx` — 3D turn text
- `GlassPanel.tsx`, `GlassButton.tsx` — UI primitives
- `Piece.ts`, `Interactionstate.ts` — type definitions
- `initialPieces.ts`, `promotionPieces.ts` — piece data
- `moveExecution.ts`, `captureLogic.ts`, `castleLogic.ts` — move logic
- `fenTranslation.ts` — coordinate mapping
- `api.ts` — REST API functions
- `apiTypes.ts` — local API types
- All GLSL shaders

---

## 8. Risks & Open Questions

1. **ControlsRef sharing**: CameraControls needs access to OrbitControls ref for reset animation. Solution: lift `controlsRef` from Chessboard to GameScene, pass to both.

2. **R3F Canvas context for HTML overlays**: CameraControls uses `useFrame` so it must be inside `<Canvas>`. But its HTML (buttons, checkbox) must render outside the 3D canvas in the DOM. Solution: use `createPortal` for the HTML portion.

3. **FEN restoration edge cases**: `fenToPieces` must handle all valid FEN strings including positions after multiple moves (pieces missing, pieces on non-initial squares). Testing with various positions is essential.

4. **Socket event order**: `room:ready` might fire before the React component mounts and registers the listener. The server emits `room:ready` immediately after the second player joins. If the CreateRoomOverlay is the second player, it receives `room:ready` and navigates. But the listener in Chessboard's useEffect won't be registered until Chessboard mounts. For this reason, `room:ready` listening happens in the overlay (before navigation), and the initial game state is passed via context.

5. **Promotion piece geometry swap**: The `getPromotionPieceData` function returns the correct geometry/material for the promoted piece. Need to verify it returns the right node names from the GLTF model.
