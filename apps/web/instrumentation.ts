export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { getEngineSupervisor } = await import('./lib/engine');
    await getEngineSupervisor().addr();
  }
}
