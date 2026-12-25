import type { StartedEngine } from './startEngine.js';
import { startEngine } from './startEngine.js';

export type EngineSupervisor = {
  addr: () => Promise<string>;
  stop: () => void;
};

export type CreateEngineSupervisorOptions = {
  start?: typeof startEngine;
};

type SupervisorState = {
  startup: Promise<StartedEngine> | null;
  engine: StartedEngine | null;
  crashTimes: number[];
  stderrTail: string;
  stopped: boolean;
};

const CRASH_WINDOW_MS = 30_000;
const MAX_CRASHES = 3;

function appendStderrTail(state: SupervisorState, chunk: string) {
  state.stderrTail = (state.stderrTail + chunk).slice(-8000);
}

function registerShutdown(stop: () => void) {
  const once = (() => {
    let done = false;
    return () => {
      if (done) {
        return;
      }

      done = true;
      stop();
    };
  })();

  process.once('exit', once);
  process.once('SIGINT', () => {
    once();
    process.exit(130);
  });

  process.once('SIGTERM', () => {
    once();
    process.exit(143);
  });
}

export function createEngineSupervisor(
  options: CreateEngineSupervisorOptions = {},
): EngineSupervisor {
  const start = options.start ?? startEngine;
  const external = process.env.FLIP_BO_ENGINE_ADDR?.trim();

  if (external) {
    return {
      addr: async () => external,
      stop: () => undefined,
    };
  }

  const state: SupervisorState = {
    startup: null,
    engine: null,
    crashTimes: [],
    stderrTail: '',
    stopped: false,
  };

  const failIfCrashLimit = () => {
    const now = Date.now();
    state.crashTimes = state.crashTimes.filter((t) => now - t < CRASH_WINDOW_MS);

    if (state.crashTimes.length < MAX_CRASHES) {
      return;
    }

    throw new Error(
      `engine crashed ${MAX_CRASHES} times within ${CRASH_WINDOW_MS}ms; last stderr:\n${state.stderrTail}`,
    );
  };

  const attachChild = (engine: StartedEngine) => {
    state.engine = engine;
    engine.child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      appendStderrTail(state, text);
      process.stderr.write(`[engine] ${text}`);
    });

    engine.child.once('exit', () => {
      state.engine = null;
      state.startup = null;
      state.crashTimes.push(Date.now());
    });
  };

  const spawnEngine = () => {
    failIfCrashLimit();
    const promise = start().then((engine) => {
      attachChild(engine);
      return engine;
    });

    state.startup = promise;
    return promise;
  };

  const stop = () => {
    state.stopped = true;
    state.startup = null;
    state.engine?.stop();
    state.engine = null;
  };

  registerShutdown(stop);

  return {
    async addr() {
      if (state.stopped) {
        throw new Error('engine supervisor stopped');
      }

      if (state.engine) {
        return state.engine.addr;
      }

      if (state.startup) {
        return (await state.startup).addr;
      }

      return (await spawnEngine()).addr;
    },
    stop,
  };
}
