export type EngineAddr = {
  host: string;
  port: number;
};

/** Parses `host:port` (`FLIP_BO_ENGINE_ADDR` or `startEngine` output). */
export function parseEngineAddr(addr = process.env.FLIP_BO_ENGINE_ADDR): EngineAddr {
  if (!addr) {
    throw new Error('FLIP_BO_ENGINE_ADDR is not set (spawn with startEngine or set the env var)');
  }

  const colon = addr.lastIndexOf(':');
  if (colon <= 0 || colon === addr.length - 1) {
    throw new Error(`invalid FLIP_BO_ENGINE_ADDR: ${addr}`);
  }

  const host = addr.slice(0, colon);
  const port = Number(addr.slice(colon + 1));
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`invalid port in FLIP_BO_ENGINE_ADDR: ${addr}`);
  }

  return { host, port };
}

export function formatEngineAddr(host: string, port: number): string {
  return `${host}:${port}`;
}
