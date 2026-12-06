export type PreviewMark = { d: string; tone?: 'signal' | 'quiet'; fill?: boolean };
/** The latest completed run of one station (#290). `key` is its headline value; `size` the sample size. */
export type PreviewRecord = {
  version: number;
  station: string;
  key: { label: string; value: number };
  size: number;
  seed: number;
  marks: PreviewMark[];
};
export type PreviewStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const PREVIEW_VERSION: number;
export const PREVIEW_LIMIT: number;
export const PREVIEW_PREFIX: string;
export const PREVIEW_INDEX: string;
export function validPreview(record: unknown): PreviewRecord | null;
export function putPreview(cache: Map<string, PreviewRecord>, key: string, record: unknown): Map<string, PreviewRecord>;
export function touchPreview(cache: Map<string, PreviewRecord>, key: string): PreviewRecord | undefined;
export function readPreview(storage: PreviewStorage | null | undefined, station: string): PreviewRecord | null;
export function writePreview(storage: PreviewStorage, record: unknown): boolean;
