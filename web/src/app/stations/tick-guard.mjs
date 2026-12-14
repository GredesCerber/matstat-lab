/**
 * Bookkeeping of the autoplay tick (#579). A tick is a low-priority transition: React may render it after the person
 * has acted (a step, a jump, a pause). `begin` records the tick and returns its generation; any person-driven change
 * calls `cancel`, after which the tick is no longer `live` (its updaters become no-ops) and no job counts as a tick,
 * so the person's own draw lands at once and is exactly one draw.
 */
export function createTickGuard() {
  let gen = 0;
  let job = null;
  return {
    begin(next) {
      job = next;
      return gen;
    },
    live: (g) => g === gen,
    cancel() {
      gen += 1;
      job = null;
    },
    /** The tick job asked for last, or null once a person acted since. */
    get job() {
      return job;
    },
  };
}
