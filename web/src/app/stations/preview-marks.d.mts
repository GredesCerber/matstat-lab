export type PreviewMarkPath = { d: string; tone?: 'signal' | 'quiet'; fill?: boolean };
export const MAX_PREVIEW_MARKS: number;
export function marksFromResult(result: unknown, box?: { width: number; height: number; base: number }): PreviewMarkPath[];
