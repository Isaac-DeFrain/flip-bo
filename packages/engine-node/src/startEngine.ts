import { spawn, type ChildProcess } from 'node:child_process';

import { create } from '@bufbuild/protobuf';

import { PingSchema, RequestSchema, ResponseSchema } from './gen/flip_bo/engine/v1/engine_pb.js';
import { connectEngine } from './client.js';
import { engineBinExists, resolveEngineBin } from './resolveEngineBin.js';
import { formatEngineAddr } from './parseEngineAddr.js';

const START_TIMEOUT_MS = 10_000;

export type StartedEngine = {
  child: ChildProcess;
  port: number;
  host: string;
  addr: string;
  stop: () => void;
};

export type StartEngineOptions = {
  engineBin?: string;
  /** When true (default), verify the daemon with a Ping RPC before returning. */
  ping?: boolean;
};

/** Spawn `flip-bo-engine serve` and parse `ENGINE_PORT=` from stderr. */
export async function startEngine(options: StartEngineOptions = {}): Promise<StartedEngine> {
  const engineBin = options.engineBin ?? resolveEngineBin();
  if (!engineBinExists(engineBin)) {
    throw new Error(
      `engine binary not found or not executable: ${engineBin} (run pnpm build:lean first)`,
    );
  }

  const child = spawn(engineBin, ['serve', '--watch-stdin'], {
    stdio: ['pipe', 'inherit', 'pipe'],
  });
  child.stdin?.write('\n');

  let stderr = '';
  let port: number | undefined;

  const portPromise = new Promise<number>((resolve, reject) => {
    const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
      reject(
        new Error(
          `engine exited before reporting ENGINE_PORT (code=${code}, signal=${signal}); stderr:\n${stderr}`,
        ),
      );
    };
    child.once('exit', onExit);

    const timer = setTimeout(() => {
      reject(new Error(`timed out waiting for ENGINE_PORT after ${START_TIMEOUT_MS} ms`));
    }, START_TIMEOUT_MS);

    const onStderr = (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      const match = stderr.match(/ENGINE_PORT=(\d+)/);
      if (match) {
        clearTimeout(timer);
        child.off('exit', onExit);
        child.stderr?.off('data', onStderr);
        child.stderr?.on('data', (chunk: Buffer) => {
          process.stderr.write(`[engine] ${chunk.toString('utf8')}`);
        });

        child.stderr?.resume();
        resolve(Number(match[1]));
      }
    };

    child.stderr?.on('data', onStderr);
  });

  try {
    port = await portPromise;
  } catch (err) {
    child.kill();
    throw err;
  }

  const host = '127.0.0.1';
  const addr = formatEngineAddr(host, port);
  const stop = () => {
    if (!child.killed) {
      child.kill();
    }
  };

  if (options.ping !== false) {
    const conn = await connectEngine(addr);
    try {
      const response = await conn.call(
        create(RequestSchema, { payload: { case: 'ping', value: create(PingSchema) } }),
      );

      if (response.payload.case !== 'ping' || response.payload.value.message !== 'pong') {
        throw new Error(`unexpected Ping response: ${JSON.stringify(response.payload)}`);
      }
    } finally {
      conn.close();
    }
  }

  return { child, port, host, addr, stop };
}
