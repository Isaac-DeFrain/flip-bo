import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createEngineSupervisor } from './engineSupervisor.js';
import type { StartedEngine } from './startEngine.js';

function fakeEngine(addr: string): StartedEngine {
  const child = new EventEmitter() as ChildProcess & { killed: boolean };
  const stderr = new EventEmitter();

  child.killed = false;
  child.stderr = stderr as ChildProcess['stderr'];
  child.kill = () => {
    child.killed = true;
    child.emit('exit', 0, null);
    return true;
  };

  return {
    child,
    port: Number(addr.split(':')[1]),
    host: '127.0.0.1',
    addr,
    stop() {
      child.kill();
    },
  };
}

describe('createEngineSupervisor', () => {
  const savedAddr = process.env.FLIP_BO_ENGINE_ADDR;

  afterEach(() => {
    if (savedAddr === undefined) {
      delete process.env.FLIP_BO_ENGINE_ADDR;
    } else {
      process.env.FLIP_BO_ENGINE_ADDR = savedAddr;
    }
  });

  it('uses FLIP_BO_ENGINE_ADDR without spawning', async () => {
    process.env.FLIP_BO_ENGINE_ADDR = '127.0.0.1:9999';
    const start = vi.fn();
    const sup = createEngineSupervisor({ start });

    await expect(sup.addr()).resolves.toBe('127.0.0.1:9999');
    expect(start).not.toHaveBeenCalled();
  });

  it('respawns after child exit', async () => {
    delete process.env.FLIP_BO_ENGINE_ADDR;

    let n = 0;
    const start = vi.fn(async () => {
      n += 1;
      const engine = fakeEngine(`127.0.0.1:${9000 + n}`);
      return engine;
    });

    const sup = createEngineSupervisor({ start });
    await expect(sup.addr()).resolves.toBe('127.0.0.1:9001');

    const first = (await start.mock.results[0]?.value) as StartedEngine;
    first.child.emit('exit', 0, null);

    await expect(sup.addr()).resolves.toBe('127.0.0.1:9002');
    expect(start).toHaveBeenCalledTimes(2);
    sup.stop();
  });

  it('fails after repeated crashes', async () => {
    delete process.env.FLIP_BO_ENGINE_ADDR;

    const start = vi.fn(async () => {
      const engine = fakeEngine('127.0.0.1:9010');
      queueMicrotask(() => engine.child.emit('exit', 1, null));
      return engine;
    });

    const sup = createEngineSupervisor({ start });
    for (let i = 0; i < 3; i += 1) {
      await expect(sup.addr()).resolves.toBe('127.0.0.1:9010');
      const engine = (await start.mock.results[i]?.value) as StartedEngine;
      engine.child.emit('exit', 1, null);
    }

    await expect(sup.addr()).rejects.toThrow(/engine crashed 3 times/);
    sup.stop();
  });
});
