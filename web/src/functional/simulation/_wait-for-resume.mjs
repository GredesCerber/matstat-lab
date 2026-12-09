/** Let a reset release a suspended run even if its caller never resumes it. */
export async function waitForResume(resume, signal) {
  if (!signal || resume === undefined) {
    await resume;
    return;
  }

  let onAbort;
  try {
    await new Promise((resolve, reject) => {
      onAbort = resolve;
      Promise.resolve(resume).then(resolve, reject);
      if (signal.aborted) resolve();
      else signal.addEventListener('abort', onAbort, { once: true });
    });
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}
