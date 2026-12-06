export type MathPart = { math: boolean; value: string };
export function splitMath(text: string): MathPart[];
export type EmphasisPart = { kind: 'text' | 'strong' | 'em'; value: string };
export function splitEmphasis(text: string): EmphasisPart[];
export function texToPlain(tex: string): string;
export function mathToPlain<T>(text: T): T;
