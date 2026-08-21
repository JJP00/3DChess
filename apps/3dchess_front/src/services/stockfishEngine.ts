export type AiLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

interface LevelConfig {
  skill?: number;
  uciElo?: number;
  goCommand: string;
}

export const LEVEL_ELO_LABELS: Record<AiLevel, string> = {
  1: '~800',
  2: '~1100',
  3: '~1350',
  4: '~1500',
  5: '~1700',
  6: '~1900',
  7: '~2100',
  8: '~2300',
  9: '~2600',
  10: '~3000+',
};

const LEVEL_CONFIGS: Record<AiLevel, LevelConfig> = {
  1: { skill: 0, goCommand: 'go depth 1' },
  2: { skill: 3, goCommand: 'go depth 2' },
  3: { uciElo: 1350, goCommand: 'go movetime 400' },
  4: { uciElo: 1500, goCommand: 'go movetime 500' },
  5: { uciElo: 1700, goCommand: 'go movetime 500' },
  6: { uciElo: 1900, goCommand: 'go movetime 600' },
  7: { uciElo: 2100, goCommand: 'go movetime 700' },
  8: { uciElo: 2300, goCommand: 'go movetime 800' },
  9: { uciElo: 2600, goCommand: 'go movetime 900' },
  10: { skill: 20, goCommand: 'go depth 16' },
};

const ENGINE_JS = '/stockfish/stockfish-18-lite-single.js';
const ENGINE_WASM = '/stockfish/stockfish-18-lite-single.wasm';

let worker: Worker | null = null;
let readyPromise: Promise<void> | null = null;
let pendingResolve: ((move: string) => void) | null = null;
let pendingReject: ((reason: Error) => void) | null = null;

function extractLine(data: string | { data?: unknown }): string {
  if (typeof data === 'string') return data;
  const inner = data?.data;
  return typeof inner === 'string' ? inner : '';
}

function onWorkerMessage(event: MessageEvent<string | { data?: string }>) {
  const line = extractLine(event.data);
  for (const part of line.split('\n')) {
    if (part.startsWith('bestmove')) {
      const move = part.split(/\s+/)[1];
      if (pendingResolve && move && move !== '(none)') {
        const resolve = pendingResolve;
        pendingResolve = null;
        pendingReject = null;
        resolve(move);
      }
    }
  }
}

function ensureEngine(): Promise<Worker> {
  if (worker) return readyPromise!.then(() => worker!);

  worker = new Worker(`${ENGINE_JS}#${ENGINE_WASM}`);
  worker.onmessage = onWorkerMessage;
  worker.onerror = () => {
    pendingReject?.(new Error('Stockfish engine failed to load'));
    cleanupPending();
  };

  readyPromise = new Promise<void>((resolve, reject) => {
    const onMessage = (event: MessageEvent) => {
      const line = typeof event.data === 'string' ? event.data : '';
      if (line.includes('uciok')) {
        worker!.removeEventListener('message', onMessage);
        resolve();
      }
    };
    worker!.addEventListener('message', onMessage);
    worker!.postMessage('uci');
    setTimeout(() => reject(new Error('Stockfish engine timed out')), 15000);
  });

  return readyPromise.then(() => worker!);
}

function cleanupPending() {
  pendingResolve = null;
  pendingReject = null;
}

function configure(level: AiLevel) {
  const config = LEVEL_CONFIGS[level];

  send('setoption name Skill Level value ' + (config.skill ?? 20));
  if (config.uciElo != null) {
    send('setoption name UCI_LimitStrength value true');
    send('setoption name UCI_Elo value ' + config.uciElo);
  } else {
    send('setoption name UCI_LimitStrength value false');
  }
  return config;
}

function send(command: string) {
  worker?.postMessage(command);
}

export async function requestBestMove(fen: string, level: AiLevel): Promise<string> {
  await ensureEngine();

  return new Promise<string>((resolve, reject) => {
    pendingResolve = resolve;
    pendingReject = reject;

    const config = LEVEL_CONFIGS[level];
    send('ucinewgame');
    send(`position fen ${fen}`);
    configure(level);
    send(config.goCommand);
  });
}

export function disposeEngine() {
  if (!worker) return;
  worker.terminate();
  worker = null;
  readyPromise = null;
  cleanupPending();
}
