// #115, #293: one tick of the trials machine and when its timer runs, kept apart from the component so they can be tested.

/**
 * One tick: the next queued row enters (it is returned as `row`), and the oldest row in flight lands once more than
 * `landingRows` rows are in flight (or, with no row left to enter, one per tick). Mutates `queue` and `landing`.
 * `idle` is true once nothing is queued or in flight: the timer can stop until the next draw feeds the machine.
 */
export function machineTick(queue, landing, landingRows) {
  const row = queue.shift();
  if (row) landing.push(row);
  const landed = landing.length > (row ? landingRows : 0) ? landing.shift() : undefined;
  return { row, landed, idle: queue.length === 0 && landing.length === 0 };
}

/** The machine's timer runs only with work to show, motion allowed, the figure on screen and the tab visible. */
export const machineRuns = ({ reduced, onScreen, busy }) => !reduced && onScreen && busy;
