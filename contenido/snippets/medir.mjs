export async function measurePhase({requestId, phase, report, clock = () => performance.now()}, run) {
  const start = clock();
  let outcome = 'error';
  try {
    const result = await run();
    outcome = 'ok';
    return result;
  } finally {
    try {
      report({requestId, phase, outcome, durationMs: clock() - start});
    } catch {
      // Un fallo de telemetría no altera la operación medida.
    }
  }
}
