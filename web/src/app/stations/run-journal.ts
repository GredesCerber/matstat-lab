/**
 * The run journal in the browser (#268, #269): one journal over localStorage, the kernels of saved runs loaded on
 * demand, file downloads, and the import and storage errors in the reader's language.
 */
import { createJournal, JournalError, type Journal } from '../../functional/research-data/journal.mjs';
import type { RunFileError } from '../../functional/research-data/run-file.mjs';
import { findStation } from './catalog';
import { isKernel, type Kernel } from './kernel-contract';
import { keyFor, sources } from './kernel-sources';
import { t } from '../i18n';

/** localStorage, read on each call: a blocked storage throws there, and the journal turns that into a named error. */
const storage = {
  getItem: (k: string) => window.localStorage.getItem(k),
  setItem: (k: string, v: string) => window.localStorage.setItem(k, v),
};
let journal: Journal | null = null;
export const runJournal = (): Journal => (journal ??= createJournal(storage));

/** Listeners told when the journal changes (a save from the station while the panel is open). */
const listeners = new Set<() => void>();
export const onJournalChange = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const journalChanged = () => listeners.forEach((l) => l());

const kernels = new Map<string, Promise<Kernel | null>>();
/** The kernel of a kernel station, loaded once; null for a station that has none. */
export function stationKernel(stationId: string): Promise<Kernel | null> {
  const station = findStation(stationId);
  if (!station || station.kind !== 'kernel') return Promise.resolve(null);
  const importer = sources[keyFor(station.kernel)];
  if (!importer) return Promise.resolve(null);
  let out = kernels.get(station.kernel);
  if (!out) {
    out = importer().then((mod) => {
      const k = (mod as { default?: unknown }).default ?? mod;
      return isKernel(k) ? k : null;
    }, () => null);
    kernels.set(station.kernel, out);
  }
  return out;
}

/** Saves a text as a file the browser downloads. */
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A storage error of the journal, in the reader's language. */
export function journalErrorText(e: unknown): string {
  const code = e instanceof JournalError ? e.code : null;
  switch (code) {
    case 'storage_full': return t('Browser storage is full: the run was not saved.', 'Хранилище браузера переполнено: прогон не сохранён.');
    case 'storage_blocked': return t('Browser storage is blocked: the journal cannot be read or changed.', 'Хранилище браузера заблокировано: журнал нельзя прочитать или изменить.');
    case 'corrupt': return t('The saved journal is damaged and cannot be read.', 'Сохранённый журнал повреждён и не читается.');
    case 'not_found': return t('This run is no longer in the journal.', 'Этого прогона уже нет в журнале.');
    case 'invalid_run': return t('The run is missing required fields and was not saved.', 'У прогона не хватает обязательных полей, он не сохранён.');
    default: return t(`The journal failed: ${String(e)}`, `Ошибка журнала: ${String(e)}`);
  }
}

/** Why an imported file was refused, naming the problem, in the reader's language. */
export function runFileErrorText(e: RunFileError): string {
  const v = JSON.stringify(e.value);
  switch (e.code) {
    case 'too_large': return t('The file is too large to be a run file.', 'Файл слишком велик для файла прогона.');
    case 'not_json': return t('The file is not valid JSON.', 'Файл — не корректный JSON.');
    case 'not_a_run_file': return t('The file is JSON but not a STATUM LAB run file.', 'Файл в формате JSON, но это не файл прогона STATUM LAB.');
    case 'missing_format_version': return t('The file has no format version.', 'В файле не указана версия формата.');
    case 'unknown_format_version': return t(`Unknown format version ${v}: this lab reads version 1.`, `Неизвестная версия формата ${v}: лаборатория читает версию 1.`);
    case 'unknown_station': return t(`This lab has no station ${v}.`, `В лаборатории нет станции ${v}.`);
    case 'unknown_param': return t(`The station has no parameter "${e.field}".`, `У станции нет параметра «${e.field}».`);
    case 'missing_param': return t(`The parameter "${e.field}" is missing.`, `Не указан параметр «${e.field}».`);
    case 'param_out_of_range': return t(`The parameter "${e.field}" = ${v} is outside its allowed range ${e.min} to ${e.max}.`, `Параметр «${e.field}» = ${v} вне допустимого диапазона от ${e.min} до ${e.max}.`);
    case 'param_off_step': return t(`The parameter "${e.field}" = ${v} is not on its step.`, `Параметр «${e.field}» = ${v} не попадает на шаг сетки.`);
    case 'bad_text': return t(`The typed parameter "${e.field}" is not valid.`, `Введённый параметр «${e.field}» недопустим.`);
    case 'bad_field': return t(`The field "${e.field}" is not valid.`, `Поле «${e.field}» недопустимо.`);
    default: return e.message;
  }
}

/** The station a run file names, read leniently so its kernel can load before the file is checked. */
export function peekStation(text: string): string | null {
  try {
    const data = JSON.parse(text.replace(/^﻿/, '')) as { station?: unknown };
    return typeof data?.station === 'string' ? data.station : null;
  } catch {
    return null;
  }
}
