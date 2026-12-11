import type { FigureRef, Lecture, Step } from './script';

/** Every lecture script in `web/src/app/content/lectures/LNN.json`: one lazy chunk per script, fetched by loadLectures(). */
const files = import.meta.glob<Lecture>('../content/lectures/L[0-9][0-9].json', { import: 'default' });
/** The loaded scripts, in lecture order: empty until loadLectures() resolves (filled in place, so imports stay live). */
export const lectures: Lecture[] = [];
let loading: Promise<Lecture[]> | null = null;
/** Fetches the lecture scripts once (every call returns the same promise). */
export function loadLectures(): Promise<Lecture[]> {
  loading ??= Promise.all(Object.values(files).map((load) => load())).then((all) => {
    lectures.splice(0, lectures.length, ...all.sort((a, b) => a.lecture - b.lecture));
    return lectures;
  }, (error) => { loading = null; throw error; });
  return loading;
}
export const findLecture = (n: number) => lectures.find((l) => l.lecture === n) ?? null;

/** Each step's figure: its own, or the last one before it (story lectures, #110). */
export function resolveFigures(steps: Step[]): FigureRef[] {
  let last: FigureRef = steps.find((s) => s.figure)?.figure ?? { id: 'clt-factory', beat: 'source' };
  return steps.map((s) => (last = s.figure ? { ...s.figure, params: { ...(s.figure.id === last.id ? last.params : {}), ...s.figure.params } } : last));
}
