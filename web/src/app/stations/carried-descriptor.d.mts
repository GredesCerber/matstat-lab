export type { Descriptor } from './carried-sample.mjs';
import type { Descriptor } from './carried-sample.mjs';
export function encodeDescriptor(d: Descriptor): string;
export function decodeDescriptor(raw: string): Descriptor | null;
