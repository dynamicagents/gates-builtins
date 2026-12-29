/**
 * Wait until `done()` holds, for what a built-in delivers after the workflow that
 * dispatched it has finished: its reply travels through agents-core's task workflow
 * and push callback, so nothing a spec awaits says it has landed.
 */
export async function eventually(
  done: () => boolean | Promise<boolean>,
  timeoutMs = 20_000
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await done())) {
    if (Date.now() > deadline) throw new Error("eventually: timed out");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
