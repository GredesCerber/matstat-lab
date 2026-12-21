import type { KernelParam, KernelResult, Readout } from './kernel-contract';

export type PreviewFamily = 'histogram' | 'line' | 'scatter' | 'flow' | 'intervals' | 'regions';
export type Short = { en: string; ru: string };
export type PreviewValue = { key: string; label: string; short?: Short; observed: number | string; theory: number | null };
export type PreviewMarks =
  | { lo: number; hi: number; bins: number[]; ref?: number[]; rules?: number[] }
  | { lo: number; hi: number; lines: (number | null)[][]; levels?: number[]; ref?: (number | null)[]; log?: 1 }
  | { x: [number, number]; y: [number, number]; pts: number[]; total: number; segments?: number[][] }
  | { bars: number[]; at?: number[]; observed?: number[]; picked?: (0 | 1)[]; names?: string[] }
  | { truth: number; items: [number, number, 0 | 1][]; hits: number | null; total: number | null }
  | { lo: number; hi: number; region: (0 | 1)[]; bins?: number[]; ref?: number[]; cuts?: number[]; marker?: number; rejected?: [number, number] };
export type PreviewSnapshot = {
  v: 1;
  station: string;
  kernel: string;
  kv: number;
  provenance: 'run' | 'demo';
  seed: number;
  params: Record<string, number>;
  texts?: Record<string, string>;
  sizes: { key: string; value: number }[];
  model: string | null;
  value: PreviewValue | null;
  family: PreviewFamily;
  // The marks of the snapshot's family; read them through previewPaths and describePreview.
  marks: PreviewMarks & Record<string, unknown>;
  at: number;
};
export type PreviewCache = Record<string, PreviewSnapshot>;
export type PreviewMark = { d: string; tone: 'default' | 'quiet' | 'signal'; fill: boolean };

export declare const PREVIEW_STORAGE_KEY: 'statum-lab:previews:v1';
export declare const PREVIEW_SCHEMA: 1;
export declare const PREVIEW_LIMITS: Readonly<Record<
  'stations' | 'points' | 'lines' | 'levels' | 'rules' | 'bars' | 'intervals' | 'segments' | 'label' | 'short' | 'params' | 'texts' | 'text' | 'value' | 'recordBytes' | 'totalBytes',
  number
>>;
export declare const DEMO_SEED: 2048;
export declare const DEMO_REPLICATES: number;
export declare const PREVIEW_FAMILIES: readonly PreviewFamily[];
export declare const PREVIEW_KERNEL_VERSIONS: Readonly<Record<string, number>>;
export declare const STATION_PREVIEWS: Readonly<Record<string, { family: PreviewFamily; demo?: Record<string, number>; keys: [string | RegExp, Short | null][] }>>;
export declare const PREVIEW_BOX: Readonly<{ width: number; height: number; base: number; top: number }>;

export declare function r4(v: number): number;
export declare function rebin(values: number[], max?: number): number[];
export declare function previewMarks(result: KernelResult, family: PreviewFamily): { family: PreviewFamily; marks: PreviewMarks } | null;
export declare function previewValue(stationId: string, readouts: Readout[]): PreviewValue | null;
export declare function previewModel(result: KernelResult): string | null;
export declare function applies(when: unknown, params: Record<string, number>): boolean;
export declare function previewSizes(declared: KernelParam[], params: Record<string, number>): { key: string; value: number }[];
export declare function demoParams(declared: KernelParam[], stationId: string): Record<string, number>;
export declare function buildSnapshot(input: {
  station: string; kernel: string; version?: number; seed: number; params: Record<string, number>; texts?: Record<string, string>;
  declared?: KernelParam[]; result: KernelResult; provenance: 'run' | 'demo'; at?: number;
}): PreviewSnapshot | null;
export declare function labSnapshot(input: {
  seed: number; params: Record<string, number>; means: ArrayLike<number>; mu: number; sigma: number; n: number; provenance: 'run' | 'demo'; at?: number;
}): PreviewSnapshot | null;
export declare function checkSnapshot(s: unknown): s is PreviewSnapshot;
export declare function parsePreviewCache(text: string | null | undefined, versions?: Record<string, number>): PreviewCache;
export declare function storeSnapshot(cache: PreviewCache, snap: PreviewSnapshot): PreviewCache;
export declare function serializePreviewCache(cache: PreviewCache): string;
export type PreviewWriter = { offer(snap: PreviewSnapshot | (() => PreviewSnapshot | null) | null): void; flush(): void; cancel(): void };
export declare function createPreviewWriter(
  write: (snap: PreviewSnapshot) => void,
  options?: { delay?: number; minGap?: number; now?: () => number; setTimer?: (fn: () => void, ms: number) => unknown; clearTimer?: (id: unknown) => void },
): PreviewWriter;
export declare function previewPaths(snap: PreviewSnapshot): PreviewMark[];
export declare function describePreview(snap: PreviewSnapshot, lang?: 'en' | 'ru', text?: (s: string) => string | null): string;
