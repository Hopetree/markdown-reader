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
