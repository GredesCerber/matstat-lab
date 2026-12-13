import type { ReactNode } from 'react';

/**
 * #578: a draw model that reveals its rows one by one keeps the height of the finished model. `ghost` is the finished
 * content, laid out in the same grid cell as the rows shown so far: invisible, inert and hidden from assistive
 * technology, so nothing future is seen or announced, but the section never grows or collapses and the charts below
 * stay where they are.
 */
export function Reserve({ ghost, children }: { ghost: ReactNode; children?: ReactNode }) {
  return (
    <div className="dm-reserve">
      <div className="dm-reserve-live">{children}</div>
      <div className="dm-ghost" aria-hidden="true" {...{ inert: true }}>{ghost}</div>
    </div>
  );
}
