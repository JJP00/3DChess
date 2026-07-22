# 3D Chess

A fully-featured 3D chess game with online multiplayer, built with **React Three Fiber**, **NestJS**, and **Socket.IO** — all in a single monorepo.

![React](https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)
![TypeScript](https://img.shields.io/badge/typescript-%23007ACC.svg?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/vite-%23646CFF.svg?style=for-the-badge&logo=vite&logoColor=white)
![Threejs](https://img.shields.io/badge/threejs-black?style=for-the-badge&logo=three.js&logoColor=white)
![NestJS](https://img.shields.io/badge/nestjs-%23E0234E.svg?style=for-the-badge&logo=nestjs&logoColor=white)
![NodeJS](https://img.shields.io/badge/node.js-6DA55F.svg?style=for-the-badge&logo=node.js&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-black?style=for-the-badge&logo=socket.io&badgeColor=010101)
![SQLite](https://img.shields.io/badge/sqlite-%2307405e.svg?style=for-the-badge&logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/docker-%230db7ed.svg?style=for-the-badge&logo=docker&logoColor=white)
![Vercel](https://img.shields.io/badge/vercel-%23000000.svg?style=for-the-badge&logo=vercel&logoColor=white)
![Jest](https://img.shields.io/badge/-jest-%23C21325?style=for-the-badge&logo=jest&logoColor=white)
![ESLint](https://img.shields.io/badge/ESLint-4B3263?style=for-the-badge&logo=eslint&logoColor=white)
![Prettier](https://img.shields.io/badge/prettier-%23192a32?style=for-the-badge&logo=prettier&logoColor=dc524a)
![CSS3](https://img.shields.io/badge/css3-%231572B6.svg?style=for-the-badge&logo=css3&logoColor=white)
![NPM](https://img.shields.io/badge/NPM-%23CB3837.svg?style=for-the-badge&logo=npm&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-%2388CE02.svg?style=for-the-badge&logo=greensock&logoColor=black)

![Demo](demo/demo.gif)

## Features

- Online multiplayer creating rooms and sharing roomID. 
- Local mode.
- All chess logic thanks to Chess.js
- Multiplayer communication with Socket.IO
- Frontend with Three.js and R3F

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│                      Monorepo                            │
│                                                          │
│  apps/3dchess_front         apps/3dchess_back            │
│  ┌──────────────────┐      ┌───────────────────────┐     │
│  │ React 19 + R3F   │      │ NestJS 11 + Socket.IO │     │
│  │ Vite 6           │ HTTP │ chess.js (source of   │     │
│  │ chess.js (client)│◄────►│   truth)              │     │
│  │ socket.io-client │ WS   │ TypeORM + SQLite      │     │
│  │ GSAP animations  │      │ Swagger @ /api/docs   │     │
│  └──────────────────┘      └───────────────────────┘     │
│            │                         │                   │
│            └─────────┬───────────────┘                   │
│                      ▼                                   │
│              libs/shared                                 │
│              ┌──────────────────────┐                    │
│              │ @3dchess/shared      │                    │
│              │ Shared types, enums, │                    │
│              │ DTOs, and WS events  │                    │
│              └──────────────────────┘                    │
└──────────────────────────────────────────────────────────┘
```



## Tech Stack


| Layer            | Technology                                                 |
| ---------------- | ---------------------------------------------------------- |
| **Frontend**     | React 19, TypeScript 6, Vite 6                             |
| **3D Rendering** | Three.js 0.174, @react-three/fiber 9, @react-three/drei 10 |
| **Animation**    | GSAP 3                                                     |
| **Chess Engine** | chess.js 1.4 (shared between frontend & backend)           |
| **Backend**      | NestJS 11, TypeScript 5.7                                  |
| **Real-time**    | Socket.IO 4.8                                              |
| **Persistence**  | TypeORM 0.3, better-sqlite3                                |
| **Validation**   | chess.js 1.4 (server-authoritative)                        |
| **Shared**       | @3dchess/shared (types, enums, DTOs, WebSocket events)     |
| **Deployment**   | Vercel (frontend), Docker (backend)                        |
| **Testing**      | Jest, Supertest                                            |
| **Linting**      | ESLint flat config, Prettier, oxlint                       |




## Getting Started



### Prerequisites

- Node.js 22+
- npm 10+



### Setup

```bash
git clone <repo-url>
cd 3DChess
npm install
```

This installs dependencies for all three workspaces: `3dchess_front`, `3dchess_back`, and `@3dchess/shared`.

### Configuration

Copy the environment templates:

```bash
cp apps/3dchess_front/.env.template apps/3dchess_front/.env
cp apps/3dchess_back/.env.template apps/3dchess_back/.env
```

Defaults work out-of-the-box for local development.

### Development

```bash
# Start both frontend and backend concurrently
npm run dev

# Or individually
npm run dev:front    # Vite dev server → http://localhost:5173
npm run dev:back     # NestJS watch mode → http://localhost:3000
```



### Production build

```bash
npm run build
```

Builds all workspaces. The frontend outputs to `apps/3dchess_front/dist/`. The backend outputs to `apps/3dchess_back/dist/`.

### Docker (backend)

```bash
cd apps/3dchess_back
docker build -t 3dchess-backend .
docker run -p 3000:3000 3dchess-backend
```



## API



### REST endpoints


| Method | Path                 | Description                                  |
| ------ | -------------------- | -------------------------------------------- |
| `POST` | `/games`             | Create a new game room                       |
| `POST` | `/games/:id/join`    | Join an existing game                        |
| `POST` | `/games/:id/leave`   | Leave a game                                 |
| `GET`  | `/games/:id`         | Get current game state                       |
| `GET`  | `/games/:id/history` | Get move history (PGN)                       |
| `GET`  | `/games`             | List games (paginated, filterable by status) |


Full Swagger UI available at `http://localhost:3000/api/docs` when the backend is running.

### WebSocket events

**Client → Server** (emit on `/games` namespace):


| Event                 | Payload               | Description                       |
| --------------------- | --------------------- | --------------------------------- |
| `client:joinRoom`     | `JoinRoomPayload`     | Join a game room after connecting |
| `client:makeMove`     | `MakeMovePayload`     | Submit a move                     |
| `client:drawOffer`    | —                     | Offer a draw                      |
| `client:drawResponse` | `DrawResponsePayload` | Accept or decline a draw          |
| `client:resignGame`   | `RoomIdPayload`       | Resign                            |
| `client:getGameState` | `RoomIdPayload`       | Request current board state       |


**Server → Client** (broadcast to room):


| Event                    | Payload        | Description                         |
| ------------------------ | -------------- | ----------------------------------- |
| `room:ready`             | —              | Both players connected, game starts |
| `room:waiting`           | —              | Waiting for opponent                |
| `room:move`              | `MoveResult`   | Move applied (broadcast to both)    |
| `room:drawOffer`         | `PlayerColor`  | Draw offered by opponent            |
| `room:drawResponse`      | `DrawResponse` | Draw accepted/declined              |
| `room:resign`            | `PlayerColor`  | Player resigned                     |
| `room:gameStateResponse` | `GameState`    | Full board state (FEN + metadata)   |
| `room:playerDisconnect`  | `PlayerColor`  | Opponent disconnected               |
| `room:error`             | `WsError`      | Error event                         |




## Scripts


| Command                | Scope | Description                           |
| ---------------------- | ----- | ------------------------------------- |
| `npm run dev`          | Root  | Start frontend + backend concurrently |
| `npm run dev:front`    | Root  | Vite dev server                       |
| `npm run dev:back`     | Root  | NestJS in watch mode                  |
| `npm run build`        | Root  | Build all workspaces                  |
| `npm run test:back`    | Root  | Backend unit tests                    |
| `npm run test:e2e`     | Root  | Backend E2E tests                     |
| `npm run lint`         | Root  | ESLint both workspaces                |
| `npm run lint:fix`     | Root  | Auto-fix lint issues                  |
| `npm run format`       | Root  | Prettier all files                    |
| `npm run format:check` | Root  | Check formatting                      |




## License

MIT — see [LICENCE.md](LICENCE.md).