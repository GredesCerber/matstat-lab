export interface SavedRun { id:string; station:string; seed:number; kernelVersion:string; params:Record<string, unknown>; summary:Record<string, unknown>; note:string; savedAt:string }
export interface Comparison { a:Histogram; b:Histogram; rows:ComparisonRow[] }
export interface Histogram { edges:number[]; counts:number[]; heights:number[] }
export interface ComparisonRow { key:string; label:string; theory:number|string|null; theoryA:unknown; theoryB:unknown; a:unknown; b:unknown; difference:number|null }
export function newestFirst(runs:SavedRun[]):SavedRun[];
export function compareRuns(a:SavedRun, b:SavedRun):Comparison;

