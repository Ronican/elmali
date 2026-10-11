export function createActiveClock(startedAt: number, budgetMs: number, expired: () => void) {
  let waitingMs = 0; let waitingAt: number | undefined; let stoppedAt: number | undefined;
  let timer: NodeJS.Timeout | undefined;
  function metrics() {
    const now = stoppedAt ?? Date.now(); const wallMs = Math.max(0, now - startedAt);
    const waiting = waitingMs + (waitingAt === undefined ? 0 : now - waitingAt);
    return { wallMs, waitingMs: waiting, activeMs: Math.max(0, wallMs - waiting) };
  }
  const remaining = () => Math.max(0, budgetMs - metrics().activeMs);
  function arm() { clearTimeout(timer); if (waitingAt === undefined && stoppedAt === undefined) timer = setTimeout(expired, remaining()); }
  arm();
  return { metrics, remaining, paused: () => waitingAt !== undefined,
    deadline: () => new Date(startedAt + budgetMs + metrics().waitingMs).toISOString(),
    pause() { if (waitingAt === undefined && stoppedAt === undefined) { waitingAt = Date.now(); clearTimeout(timer); } },
    resume() { if (waitingAt !== undefined && stoppedAt === undefined) { waitingMs += Date.now() - waitingAt; waitingAt = undefined; arm(); } },
    stop() { if (stoppedAt === undefined) stoppedAt = Date.now(); clearTimeout(timer); return metrics(); },
  };
}
