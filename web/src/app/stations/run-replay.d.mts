import type { Kernel, KernelResult } from './kernel-contract';
import type { NewRun, RunPrediction, Summary } from '../../functional/research-data/journal.mjs';
import type { StationDescription } from '../../functional/research-data/run-file.mjs';

export function describeStation(kernel: Kernel, station: string): StationDescription;
export function runRecord(kernel: Kernel, station: string, job: { params: Record<string, number>; texts?: Record<string, string>; seed: number }, result: KernelResult,
  options?: { prediction?: RunPrediction | null; note?: string }): NewRun;
export function replayRun(kernel: Kernel, run: { station: string; seed: number; params: Record<string, number>; texts?: Record<string, string> }): { result: KernelResult; summary: Summary };
export function runExportFile(run: NewRun, now?: Date): { name: string; json: string };
