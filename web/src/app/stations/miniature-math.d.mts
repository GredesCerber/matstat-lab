export type MiniatureMark = { d: string; tone?: 'signal' | 'quiet'; fill?: boolean };
export function miniatureMarks(id: string): MiniatureMark[] | null;
export const MINIATURE_IDS: readonly string[];
export const MINIATURE_BOX: { width: number; height: number; base: number };
