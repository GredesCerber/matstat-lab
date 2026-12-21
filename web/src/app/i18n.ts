/**
 * Translated content: kernel output, lecture scripts, scientists (i18n/README.md).
 * The language itself and the UI helpers live in i18n-core.ts (no bundler-only imports, so node tests can load them).
 */
import { compileDictionary, decimalComma, translateText } from './i18n/translate.mjs';
import { getLang, texDec } from './i18n-core';

export * from './i18n-core';

// ---------------------------------------------------------------- kernel text
type Dict = ReturnType<typeof compileDictionary>;
// The Russian dictionaries are lazy chunks, not part of the entry: loadKernelTexts() fetches them where a station opens
// (app.tsx), and until then kernelText returns the English text unchanged.
const kernelFiles = import.meta.glob<Record<string, string>>('./content/i18n/ru/kernels/*.json', { import: 'default' });
const kernelSources = new Map<string, Record<string, string>>();
const kernelDicts = new Map<string, Dict>();
let kernelLoad: Promise<void> | null = null;
/** Fetches the Russian kernel dictionaries once (every call returns the same promise). */
export function loadKernelTexts(): Promise<void> {
  // Publish the files only once all of them are in: a half-loaded set would compile (and cache) a partial dictionary.
  kernelLoad ??= Promise.all(Object.entries(kernelFiles).map(async ([path, load]) => [path, await load()] as const))
    .then((loaded) => { for (const [path, dict] of loaded) kernelSources.set(path, dict); }, (error) => { kernelLoad = null; throw error; });
  return kernelLoad;
}
/** Whether the Russian kernel dictionaries are in (reads state only: it never starts the fetch). */
export const kernelTextsReady = () => kernelSources.has('./content/i18n/ru/kernels/_common.json');
/** Text a station kernel computed, in the current language. */
export function kernelText(kernel: string, text: string): string;
export function kernelText(kernel: string, text: string | undefined): string | undefined;
export function kernelText(kernel: string, text: string | undefined) {
  if (getLang() === 'en' || !text) return text;
  let dict = kernelDicts.get(kernel);
  if (!dict) {
    const common = kernelSources.get('./content/i18n/ru/kernels/_common.json');
    if (!common) return text; // dictionaries not loaded yet
    dict = compileDictionary(common, kernelSources.get(`./content/i18n/ru/kernels/${kernel}.json`));
    kernelDicts.set(kernel, dict);
  }
  return translateText(text, dict);
}

// ---------------------------------------------------------------- lectures and scientists
const lectureFiles = import.meta.glob<Record<string, string>>('./content/i18n/ru/lectures/L[0-9][0-9].json', { import: 'default' });
const lectureSources = new Map<string, Record<string, string>>();
let ruScientists: Record<string, { name?: string; contribution?: string; years?: string; more?: string }> | null = null;
let lectureLoad: Promise<void> | null = null;
/** Fetches the Russian lecture dictionaries and the scientists' names once (every call returns the same promise). */
export function loadLectureTexts(): Promise<void> {
  lectureLoad ??= Promise.all([
    import('./content/i18n/ru/scientists.json').then((m) => { ruScientists = m.default as NonNullable<typeof ruScientists>; }),
    ...Object.entries(lectureFiles).map(async ([path, load]) => { lectureSources.set(path, await load()); }),
  ]).then(() => undefined, (error) => { lectureLoad = null; throw error; });
  return lectureLoad;
}
const lectureDicts = new Map<number, Dict>();
/** A lecture script's text (title, step, example, notes, a formula line) in the current language. */
export function lectureText(n: number, text: string): string;
export function lectureText(n: number, text: string | undefined): string | undefined;
export function lectureText(n: number, text: string | undefined) {
  if (getLang() === 'en' || !text) return text;
  let dict = lectureDicts.get(n);
  if (!dict) {
    const source = lectureSources.get(`./content/i18n/ru/lectures/L${String(n).padStart(2, '0')}.json`);
    if (!source) return text; // dictionaries not loaded yet
    dict = compileDictionary(source);
    lectureDicts.set(n, dict);
  }
  return translateText(text, dict);
}
/** A display formula line (TeX without `$`): its words and decimals in the current language. */
export function lectureFormula(n: number, tex: string) {
  if (getLang() === 'en') return tex;
  return texDec(lectureText(n, tex));
}

/** A scientist's name or contribution in the current language. */
export function scientistText(slug: string, field: 'name' | 'contribution' | 'years' | 'more', en: string) {
  if (getLang() === 'en') return en;
  return decimalComma(ruScientists?.[slug]?.[field] || en);
}
