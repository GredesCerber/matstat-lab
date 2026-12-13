import { decodeDescriptor, encodeDescriptor, type Descriptor } from './stations/carried-descriptor.mjs';
import '@fontsource-variable/space-grotesk';
import { MathText } from './math';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import './i18n-tables';
import { lazy, StrictMode, Suspense, useCallback, useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { Observatory, SampleRecord } from './observatory';
import { historyPrefix, readLastResults, readLastVisited, writeLastResult, writeLastVisited, type LastResult } from './last-results';
import type { ModuleId } from './modules';
import { LabNotesContent } from './lab-shell';
import { findStation, orbitOfLecture, orbitOfModule, orbits, type OrbitId } from './stations/catalog';
import { isStationOpen, lectureHash, orbitHash, parseRoute, stationHash, type Route } from './stations/route';
// Read how the page was loaded before any station opens: a reload reopens the station stopped on its run (#231).
import './stations/reload-resume.mjs';
import { findLecture, loadLectures } from './lectures/catalog';
// The station UI loads when a station opens, the lecture player and its live figures (with their kernels) when a lecture
// or the lecture list opens: the scene itself starts with neither.
// The Russian dictionaries they print with are lazy chunks too, fetched before the component first renders.
// #581: a station's theory companion prints lecture step titles, so in Russian the lecture dictionaries come first too.
const loadStationTexts = () => Promise.all([loadKernelTexts(), getLang() === 'ru' ? loadLectureTexts() : undefined]).then(() => undefined);
const KernelStation = lazy(() => import('./stations/kernel-station').then(async (m) => { await loadStationTexts(); return { default: m.KernelStation }; }));
const MethodPreview = lazy(() => import('./method-preview').then(async (m) => { await loadKernelTexts(); return { default: m.MethodPreview }; }));
// #258: the Convergence Laboratory has its own screen on the shared LLN and CLT modules (no kernel, no worker).
const ConvergenceLab = lazy(() => import('./stations/convergence-lab').then(async (m) => { await loadStationTexts(); return { default: m.ConvergenceLab }; }));
const LecturePlayer = lazy(() => import('./lectures/player').then(async (m) => { await loadLectureData(); return { default: m.LecturePlayer }; }));
const LectureList = lazy(() => import('./lectures/player').then(async (m) => { await loadLectureData(); return { default: m.LectureList }; }));
// #534: the desktop app asks to update on start. The dialog and the Tauri updater code are a lazy chunk that only the
// desktop app loads; in a browser isDesktopApp() is false and the chunk is never fetched.
// A chunk that fails to load must not take the lab down: it is logged and the app runs without the prompt.
const DesktopUpdate = lazy(() => import('./desktop-update.tsx').catch((error) => {
  console.error('[updater] the update prompt did not load:', error);
  return { default: () => null };
}));
import { isDesktopApp } from './desktop-update.ts';
import { pageQuality } from './quality';
const desktopApp = isDesktopApp();
import { SceneDock } from './stations/station-dock';
import { getLang, lectureText, loadKernelTexts, loadLectureTexts, t, useLang } from './i18n';
import { initialSettings, sources, type Distribution, type RunSettings } from './statistics.ts';

/** The lecture scripts and their Russian texts: lazy chunks, loaded when a lecture or the lecture list opens. */
const loadLectureData = () => Promise.all([loadLectures(), loadLectureTexts()]).then(() => undefined);
/** True once the lecture data is in (starts loading when `wanted`), so `findLecture` and the lecture texts can be read. */
function useLectureData(wanted: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!wanted || ready) return;
    let alive = true;
    loadLectureData().then(() => { if (alive) setReady(true); }, () => {});
    return () => { alive = false; };
  }, [wanted, ready]);
  return ready;
}

// Once the scene has settled, fetch the station UI when the main thread is idle (no deadline, so it never interrupts a
// busy frame), so the first station opens without an empty dock.
window.addEventListener('load', () => setTimeout(() => {
  const warm = () => void import('./stations/kernel-station').catch(() => {});
  if (typeof requestIdleCallback === 'function') requestIdleCallback(warm);
  else warm();
}, 2500), { once: true });

/** Legacy stations take `n` (sample size), `scale` and `dist` (0 normal, 1 uniform, 2 exponential) from the hash, clamped to their sliders. */
const distributions = Object.keys(sources) as Distribution[];
const clamp = (v: number, lo: number, hi: number, step: number) => Math.min(hi, Math.max(lo, lo + Math.round((v - lo) / step) * step));
export function legacySettings(base: RunSettings, seed: number | null, params: Record<string, number>): RunSettings {
  const out = { ...base };
  if (seed != null) out.seed = seed;
  if (Number.isFinite(params.n)) out.count = clamp(params.n, 64, 2048, 64);
  if (Number.isFinite(params.scale)) out.scale = Number(clamp(params.scale, 0.5, 2.5, 0.05).toFixed(2));
  if (Number.isInteger(params.dist) && distributions[params.dist]) out.distribution = distributions[params.dist];
  return out;
}
/** Lecture links written for the old Explorer still carry its knobs: `dist` (0 normal, 1 uniform, 2 exponential, the kernel's
 * own law numbering) and `scale` (the normal law's sigma, the uniform law's half-width, the exponential law's mean). The kernel
 * station reads them as its law and parameters, so `#station/distribution?dist=2&n=1024&scale=1` opens the same experiment. */
export function explorerParams(params: Record<string, number>): Record<string, number> {
  if (!('dist' in params) && !('scale' in params)) return params;
  const { dist, scale, ...out } = params;
  if (!('law' in out) && Number.isInteger(dist) && dist >= 0 && dist <= 2) out.law = dist;
  if (Number.isFinite(scale) && scale > 0) {
    const law = out.law ?? 0;
    if (law === 0 && !('sigma' in out)) out.sigma = scale;
    if (law === 1 && !('lo' in out) && !('hi' in out)) { out.lo = -scale; out.hi = scale; }
    if (law === 2 && !('lambda' in out)) out.lambda = 1 / scale;
  }
  return out;
}
const pinned = (route: Route) => route.seed != null || ['n', 'scale', 'dist'].some((k) => k in route.params);

const DEFAULT_SEED = 2048;
const orbitKey = 'statum-lab:orbit';
const readOrbit = (): OrbitId => {
  try {
    const v = localStorage.getItem(orbitKey);
    if (orbits.some((o) => o.id === v)) return v as OrbitId;
    const last = readLastVisited();
    return last ? orbitOfModule(last) : 'variables';
  } catch {
    return 'variables';
  }
};

/** The program: one scene. The URL hash decides which orbit is shown and what is open inside the scene. */
function StationApp() {
  const lang = useLang();
  const [carried, setCarried] = useState<Descriptor | null>(() => decodeDescriptor(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('carried') ?? ''));
  const carriedRef = useRef(carried);
  carriedRef.current = carried;
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const [orbit, setOrbit] = useState<OrbitId>(() => {
    const station = route.station ? findStation(route.station) : null;
    // A lecture opened directly shows the orbit that lists it (#390), not the stored or the default one.
    const lectureOrbit = route.lecture ? orbitOfLecture(route.lecture.n, readOrbit()) : null;
    return station?.orbit ?? route.orbit ?? lectureOrbit ?? readOrbit();
  });
  const [results, setResults] = useState(readLastResults);
  const [lastVisited, setLastVisited] = useState<string | undefined>(readLastVisited);
  const settings = results.distribution?.settings ?? initialSettings;
  const station = route.station ? findStation(route.station) ?? null : null;
  const lectureReady = useLectureData(Boolean(route.lecture));
  const lecture = route.lecture && lectureReady ? findLecture(route.lecture.n) : null;
  const back = route.back ? { ...route.back, present: route.present } : null;

  const complete = useCallback((id: ModuleId, result: LastResult) => {
    setResults(current => ({ ...current, [id]: result }));
    writeLastResult(id, result);
  }, []);

  /** The scene's shared sample (the observatory's own sample controls); the old Explorer workspace is a kernel station now (#91). */
  const completeDistribution = useCallback((resultSettings: RunSettings) => {
    complete('distribution', { settings: resultSettings, size: resultSettings.count });
  }, [complete]);
  useEffect(() => {
    const navigate = () => {
      const raw = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('carried');
      const nextCarried = raw ? decodeDescriptor(raw) : carriedRef.current;
      setCarried(nextCarried);
      if (nextCarried && !raw) { const hash = window.location.hash; window.history.replaceState(window.history.state, '', hash + (hash.includes('?') ? '&' : '?') + 'carried=' + encodeURIComponent(encodeDescriptor(nextCarried))); }
      const next = parseRoute(window.location.hash);
      setRoute(next);
      const s = next.station ? findStation(next.station) : null;
      if (s) setOrbit(s.orbit);
      else if (next.orbit) setOrbit(next.orbit);
      else if (next.lecture) {
        const n = next.lecture.n;
        setOrbit((current) => orbitOfLecture(n, current) ?? current);
      }
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  useEffect(() => {
    try { localStorage.setItem(orbitKey, orbit); } catch { /* private mode: the URL still carries the orbit */ }
  }, [orbit]);
  useEffect(() => {
    if (!station) return;
    setLastVisited(station.id);
    if (station.kind === 'legacy') writeLastVisited(station.module);
  }, [station]);
  useEffect(() => {
    function synchronize(event: StorageEvent) {
      if (event.key === null || event.key.startsWith(historyPrefix)) {
        setResults(readLastResults());
        setLastVisited(readLastVisited());
      }
    }
    window.addEventListener('storage', synchronize);
    return () => window.removeEventListener('storage', synchronize);
  }, []);
  useEffect(() => {
    const title = station?.name ?? (lecture ? t(`Lecture ${lecture.lecture}`, `Лекция ${lecture.lecture}`) : route.drawer === 'notes' ? t('About the lab', 'О лаборатории') : route.drawer === 'record' ? t('Sample record', 'Журнал выборки') : route.drawer === 'lectures' ? t('Lectures', 'Лекции') : orbits.find(o => o.id === orbit)!.name);
    document.title = title + ' · STATUM LAB';
  }, [station, lecture, route.drawer, orbit, lang]);

  useEffect(() => {
    const hash = window.location.hash; const [path, query = ''] = hash.split('?'); const q = new URLSearchParams(query);
    if (carried) q.set('carried', encodeDescriptor(carried)); else q.delete('carried');
    const next = path + (q.toString() ? '?' + q.toString() : '');
    if (hash !== next) window.history.replaceState(window.history.state, '', next);
  }, [carried]);

  const backHash = back ? lectureHash(back) : null;
  const close = useCallback(() => {
    // A station opened from a lecture step closes back to that step. Read the live address, not the
    // rendered route: an Escape pressed in the same instant as a link click must follow the new hash.
    const live = parseRoute(window.location.hash);
    window.location.hash = live.back ? lectureHash({ ...live.back, present: live.present }) : orbitHash(orbit);
  }, [orbit]);

  const chip = carried && <div className="carried-chip" data-testid="carried-chip"><span>{t('Carried sample', 'Перенесённая выборка')} · n = {carried.n} · {['N(1, 1)', 'U(1−√3, 1+√3)', 'Exp(1)', t('typed law', 'свой закон')][carried.law]} · {t('seed', 'зерно')} {carried.seed}</span> <button onClick={() => setCarried(null)} aria-label={t('Dismiss carried sample', 'Убрать перенесённую выборку')}>×</button></div>;

  let overlay = null;
  if (station) {
    const legacy = route.seed == null && !pinned(route) ? settings : legacySettings(settings, route.seed, route.params);
    const lead = <><MathText text={station.summary} /> <span className="dock-lecture">{t(`Lecture ${station.lectures}`, station.lectures)}</span>
      {backHash && <a className="dock-back" href={backHash}>{t(`← Back to lecture ${back!.n}, step ${back!.step}`, `← Назад к лекции ${back!.n}, шаг ${back!.step}`)}</a>}</>;
    overlay = (
      <SceneDock key={station.id} title={station.name} eyebrow={<><i /> {t('STATION · ORBIT', 'СТАНЦИЯ · ОРБИТА')} {orbits.find(o => o.id === station.orbit)!.numeral}</>} lead={lead} onClose={close} testId="station-dock">
        {chip}
        <Suspense fallback={null}>{station.kind === 'kernel' ? (
          <KernelStation station={station} carried={carried} onCarry={setCarried} seed={route.seed ?? DEFAULT_SEED} params={station.id === 'distribution' ? explorerParams(route.params) : route.params} texts={route.texts} snaps={route.snaps} scenario={route.scenario} prediction={route.prediction}
            onState={(seed, params, texts, snaps, preset) => {
              // Replace, not push: autoplay draws must not flood the back button, and no hashchange re-mounts the station.
              // A result that lands after the address has moved on (the way back to the lecture was followed while the
              // lazily loaded station was still running) must not pull the address back to the station.
              if (!isStationOpen(window.location.hash, station.id)) return;
              const baseHash = stationHash(station.id, seed, params, back, texts, snaps, preset);
              const hash = carriedRef.current ? baseHash + (baseHash.includes('?') ? '&' : '?') + 'carried=' + encodeURIComponent(encodeDescriptor(carriedRef.current)) : baseHash;
              if (window.location.hash !== hash) window.history.replaceState(window.history.state, '', hash);
            }} />
        ) : station.kind === 'lab' ? (
          <ConvergenceLab seed={route.seed} params={route.params} scenario={route.scenario}
            onState={(seed, params, scenario) => {
              // As for kernel stations: replace, not push, and never pull the address back once it has moved on.
              if (!isStationOpen(window.location.hash, station.id)) return;
              const baseHash = stationHash(station.id, seed, params, back, {}, [], { scenario });
              const hash = carriedRef.current ? baseHash + (baseHash.includes('?') ? '&' : '?') + 'carried=' + encodeURIComponent(encodeDescriptor(carriedRef.current)) : baseHash;
              if (window.location.hash !== hash) window.history.replaceState(window.history.state, '', hash);
            }} />
        ) : (
          <MethodPreview id={station.module} activeSettings={legacy}
            lastResult={pinned(route) ? undefined : results[station.module]}
            onComplete={result => complete(station.module, result)} />
        )}</Suspense>
      </SceneDock>
    );
  } else if (lecture && route.lecture) {
    overlay = (
      <SceneDock key="lecture" className={`scene-dock--lecture${lecture.story ? ' scene-dock--story' : ''}`} title={lectureText(lecture.lecture, lecture.title)} testId="lecture-dock"
        eyebrow={<><i /> {t('LECTURE', 'ЛЕКЦИЯ')} {lecture.lecture}{lecture.status !== 'ready' ? t(' · DRAFT', ' · ЧЕРНОВИК') : ''}</>}
        lead={lecture.status !== 'ready' ? t('Draft: this lecture is being revised, so its text may change.', 'Черновик: лекция дорабатывается, текст может измениться.') : undefined} onClose={close}>
        <Suspense fallback={null}><LecturePlayer lecture={lecture} step={route.lecture.step} present={route.present} /></Suspense>
      </SceneDock>
    );
  } else if (route.drawer === 'lectures') {
    overlay = (
      <SceneDock key="lectures" side="end" title={t('Lectures', 'Лекции')} lead={t('Walk through a lecture step by step and open its experiments.', 'Пройдите лекцию шаг за шагом и откройте её эксперименты.')} onClose={close} testId="drawer-lectures">
        <Suspense fallback={null}><LectureList /></Suspense>
      </SceneDock>
    );
  } else if (route.drawer) {
    overlay = (
      <SceneDock key={route.drawer} side="end" title={route.drawer === 'notes' ? t('About the lab', 'О лаборатории') : t('Sample record', 'Журнал выборки')} onClose={close} testId={`drawer-${route.drawer}`}>
        {route.drawer === 'notes' ? <LabNotesContent /> : <SampleRecord settings={settings} />}
      </SceneDock>
    );
  }
  return <><Observatory settings={settings} orbit={orbit} openStation={station?.id ?? null} openKey={station?.id ?? route.drawer} results={results}
    lastVisited={lastVisited} onSample={completeDistribution} overlay={overlay} ownSample={Boolean(station)} />{!station && chip}
    {desktopApp && <Suspense fallback={null}><DesktopUpdate /></Suspense>}</>;
}

/** Mounts the whole lab (scene, stations, lectures) into `root`; web/src/main.tsx only calls this. */
export function mountApp(root: HTMLElement) {
  // #197: pick the device quality level (and set data-quality on <html>) before the first frame is drawn.
  pageQuality();
  createRoot(root).render(
    <StrictMode><MotionConfig reducedMotion="user"><StationApp /></MotionConfig></StrictMode>,
  );
}
