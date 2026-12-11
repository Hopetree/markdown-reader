/**
 * Attaches a rejection handler to a fire-and-forget task. Event listeners cannot
 * await, so every async handler goes through this helper to keep a rejected
 * promise from becoming an unhandled rejection.
 */
export function guardAsync(
  task: Promise<unknown>,
  onError: (error: unknown) => void,
): void {
  void task.catch(onError);
}

/**
 * Runs a synchronous UI mutation behind an error boundary. Renderers can throw
 * on malformed content; a click handler must not let that become an uncaught
 * exception, so the caller decides how to surface the failure.
 */
export function runGuarded(
  action: () => void,
  onError: (error: unknown) => void,
): void {
  try {
    action();
  } catch (error) {
    onError(error);
  }
}
