import { createEngineSupervisor, type EngineSupervisor } from '@flip-bo/engine-node';

const globalForEngine = globalThis as typeof globalThis & {
  flipBoEngineSupervisor?: EngineSupervisor;
};

export function getEngineSupervisor(): EngineSupervisor {
  if (!globalForEngine.flipBoEngineSupervisor) {
    globalForEngine.flipBoEngineSupervisor = createEngineSupervisor();
  }

  return globalForEngine.flipBoEngineSupervisor;
}
