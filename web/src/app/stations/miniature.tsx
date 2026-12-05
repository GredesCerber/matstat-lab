import { miniatureMarks, MINIATURE_BOX, type MiniatureMark } from './miniature-math.mjs';

/**
 * #289: a small mathematical picture of what a lecture station shows, for its card on the orbit.
 * Without `marks` the marks come from closed-form laws or a fixed seed (miniature-math.mjs): a demonstration.
 * With `marks` (#290) they are the path marks of the station's saved completed run. Nothing here runs a kernel.
 */
export function StationMiniature({ id, label, marks: given }: { id: string; label: string; marks?: readonly MiniatureMark[] }) {
  const marks = given ?? miniatureMarks(id);
  if (!marks) return null;
  const { width, height, base } = MINIATURE_BOX;
  return (
    <svg className="station-miniature" data-testid="station-miniature" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={label}>
      <path d={`M0,${base}H${width}`} className="station-miniature-axis" />
      {marks.map((m, i) => (
        <path key={i} d={m.d} className="station-miniature-mark" data-tone={m.tone} data-fill={m.fill || undefined} />
      ))}
    </svg>
  );
}
