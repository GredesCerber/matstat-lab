export type TickGuard<J> = {
  begin(job: J): number;
  live(generation: number): boolean;
  cancel(): void;
  readonly job: J | null;
};
export function createTickGuard<J = { seed: number; grow: number; params: Record<string, number>; texts: Record<string, string> }>(): TickGuard<J>;
