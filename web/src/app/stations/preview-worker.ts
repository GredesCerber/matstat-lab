/// <reference lib="webworker" />
/**
 * #290: computes home-card demos off the main thread, one request at a time (preview-demo.ts sends the next only
 * after this one answers), so the scene and the globe never wait for a kernel.
 */
import { computeDemo } from './preview-demo-run';

export type DemoRequest = { id: number; station: string; kernel: string };
export type DemoReply = { id: number; snapshot: unknown; error?: string };

self.onmessage = async (e: MessageEvent<DemoRequest>) => {
  const { id, station, kernel } = e.data;
  try {
    const snapshot = await computeDemo(station, kernel);
    (self as unknown as Worker).postMessage({ id, snapshot } satisfies DemoReply);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, snapshot: null, error: err instanceof Error ? err.message : String(err) } satisfies DemoReply);
  }
};
