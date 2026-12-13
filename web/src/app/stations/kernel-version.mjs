// The version of a kernel's output (#268): `<kernel id>@<meta.version>`, version 1 when the kernel declares none.
// A run is replayed exactly only by the same kernel version; tests/unit/kernel-version-268.test.mjs keeps a fingerprint
// of every kernel's readouts and fails when they change while the version stays the same.

/** The version string a run is saved with, e.g. `lecture-distribution-explorer@1`. */
export function kernelVersion(kernel) {
  const v = kernel?.meta?.version;
  return `${kernel?.meta?.id ?? 'unknown'}@${Number.isInteger(v) && v > 0 ? v : 1}`;
}
