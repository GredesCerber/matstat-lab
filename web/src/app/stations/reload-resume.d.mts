export type PageLoad = { type: string; hash: string };
export function navigationType(perf?: unknown): string;
export function readPageLoad(perf?: unknown, loc?: { hash?: unknown } | null): PageLoad;
export function opensStopped(load: PageLoad | null | undefined, id: string, opened: boolean, stationOf: (hash: string) => string | null): boolean;
export function pageLoad(): PageLoad;
export function reloadedAt(id: string, stationOf: (hash: string) => string | null): boolean;
export function markStationOpened(): void;
