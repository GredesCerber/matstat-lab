import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Tex } from './math';
import { ChevronDown, RotateCw } from 'lucide-react';
import { FigureCaption, LabHeader } from './lab-shell';
import { orbits, stations, stationsOf, type OrbitId } from './stations/catalog';
import { StationCard } from './stations/station-card';
import { pauseDemos } from './stations/preview-demo';
import { FirstVisitStrip, useFirstVisit } from './first-visit';
import { SpecimenView } from './specimen-view';
import { Matrix, Trace } from './sample-readouts';
import { useStationReducedMotion } from './motion-preference';
import { collect, sources, type RunSettings, type Distribution } from './statistics';
import { modules } from './modules';
import { resultFor, type LastResults } from './last-results';
import { PlateCanvas } from './plate-canvas';
import { earthPlate } from './globe';
import { OrbitLinks } from './orbit-links';
import { OrbitPreview } from './orbit-preview';
import { int, t } from './i18n';
import './observatory.css';
import './orbital.css';
import './stations/scene.css';
import './stage.css';

function useVisibleField(field: React.RefObject<HTMLDivElement | null>) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (!field.current) return;
    let inView = true;
    function measure() {
      setVisible(inView && !document.hidden);
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      measure();
    });
    observer.observe(field.current);
    document.addEventListener('visibilitychange', measure);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', measure);
    };
  }, [field]);
  return visible;
}

export function Observatory({
  settings,
  orbit,
  openStation,
  openKey = null,
  onSample,
  results,
  lastVisited,
  overlay,
  ownSample = false,
}: {
  settings: RunSettings;
  orbit: OrbitId;
  openStation: string | null;
  /** What is open in the scene (a station id, 'notes' or 'record'); focus returns to its opener on close. */
  openKey?: string | null;
  onSample: (s: RunSettings) => void;
  results: LastResults;
  lastVisited?: string;
  overlay?: ReactNode;
  /** An open station states its own sample (#289, #334): the scene's active-sample bar would name another run. */
  ownSample?: boolean;
}) {
  const reduced = useStationReducedMotion();
  const [firstVisit, finishFirstVisit] = useFirstVisit();
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const field = useRef<HTMLDivElement>(null);
  const visible = useVisibleField(field);
  // The Earth always turns. Only the system reduced-motion preference holds the scene still.
  const animating = !reduced && visible;
  // The first-light intro plays once per visit, not on every orbit switch.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(false), 1600);
    return () => clearTimeout(timer);
  }, []);
  const opened = useRef<string | null>(null);
  useEffect(() => {
    const previous = opened.current;
    opened.current = openKey;
    if (!previous || openKey) return;
    const target =
      previous === 'notes' || previous === 'record'
        ? document.querySelector<HTMLElement>(`.lab-session a[href="#${previous}"]`)
        : document.querySelector<HTMLElement>(`.orbit-node[data-orbit-id="${previous}"] a`);
    // #336: on a narrow screen the tool links sit in a closed overflow menu; focus goes to its button then.
    const visible = target && target.getClientRects().length > 0;
    (visible ? target : document.querySelector<HTMLElement>('.lab-session .lab-more') ?? target)?.focus({ preventScroll: true });
  }, [openKey]);
  // #290: home-card demos wait while a station or a drawer is open, so they never compete with the open station's kernel.
  const docked = Boolean(overlay);
  useEffect(() => pauseDemos(docked), [docked]);
  const orbitStations = stationsOf(orbit);
  const current = orbits.find((o) => o.id === orbit)!;
  const active = openStation ?? focus ?? hover ?? (orbitStations.some((s) => s.id === lastVisited) ? lastVisited! : orbitStations[0].id);
  return (
    <div className="atlas orbital-lab" data-dock={overlay ? 'open' : 'closed'} data-own-sample={ownSample || undefined} data-intro={intro}>
      <a className="skip" href="#stations" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('.orbital-nodes a')?.focus(); }}>
        {t('Skip to stations', 'К станциям')}
      </a>
      <LabHeader orbit={orbit} />
      <main className="lab-spread">
        <header className="orbit-heading" inert={overlay ? true : undefined}>
          <div>
            <div className="edition">
              <i /> {t('ORBIT', 'ОРБИТА')} {current.numeral} · {current.lectures.toUpperCase()}
            </div>
            <h1>
              {t('Orbital', 'Орбитальная')} <em>{t('laboratory', 'лаборатория')}</em>
              <span aria-hidden="true">.</span>
            </h1>
          </div>
          {firstVisit ? <FirstVisitStrip onDone={finishFirstVisit} /> : <p>
            {current.name}. {t('Open a station: its experiment starts by itself.', 'Откройте станцию — опыт в ней запустится сам.')}
          </p>}
        </header>
        <section id="stations" aria-labelledby="index-title" className="orbital-instruments">
          <h2 id="index-title" tabIndex={-1} className="orbit-sr">
            {t(`${current.name} stations`, `Станции орбиты «${current.name}»`)}
          </h2>
          <div ref={field} className="orbital-field" data-playing={animating}>
            <div className="orbital-engine">
              <div className="orbital-beacons" aria-hidden="true">
                <i>+</i>
                <i>*</i>
                <i>+</i>
                <i>*</i>
                <i>+</i>
                <i>*</i>
                <i>+</i>
                <i>*</i>
              </div>
              <div className="orbital-reticle" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </div>
              <div className="orbital-disc">
                <PlateCanvas
                  create={earthPlate}
                  label={t('Earth point cloud with simulated orbital links and ASCII satellites', 'Облако точек Земли со смоделированными орбитальными связями и ASCII-спутниками')}
                  playing={animating}
                  maxFps={overlay ? 10 : undefined}
                  mesh={false}
                  cue={0}
                />
              </div>
              <div className="orbital-legend">
                <i /> {t('EARTH', 'ЗЕМЛЯ')} <span>·</span> {t('EXPERIMENTS IN ORBIT', 'ВОКРУГ — СТАНЦИИ-ОПЫТЫ')}
              </div>
            </div>
            <OrbitLinks key={orbit} field={field} active={active} playing={animating && !overlay} />
            <nav className="orbital-nodes" aria-label={t(`${current.name} stations`, `Станции орбиты «${current.name}»`)} inert={overlay ? true : undefined}>
              {orbitStations.map((station, index) => {
                const legacy = station.kind === 'legacy' ? modules.find((m) => m.id === station.module)! : null;
                return (
                  <div
                    key={station.id}
                    className="orbit-node"
                    data-orbit-id={station.id}
                    data-row={Math.floor(index / 2)}
                    data-side={index % 2 ? 'right' : 'left'}
                    data-active={active === station.id}
                    onPointerEnter={() => setHover(station.id)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setFocus(station.id)}
                    onBlur={() => setFocus(null)}
                  >
                    {legacy ? (
                      <OrbitPreview
                        module={legacy}
                        snapshot={resultFor(results, legacy.id, settings)}
                        active={active === station.id}
                        animate={animating && !overlay}
                        visited={lastVisited === station.id}
                      />
                    ) : (
                      station.kind !== 'legacy' && <StationCard station={station} active={active === station.id} />
                    )}
                  </div>
                );
              })}
            </nav>
          </div>
          <div className="orbit-console">
            <div className="orbit-source">
              <i aria-hidden="true" />
              <span>{t('ACTIVE SAMPLE', 'АКТИВНАЯ ВЫБОРКА')}</span>
              <strong>n = {int(settings.count)}</strong>
            </div>
            <div className="orbit-model">
              <label htmlFor="atlas-model">{t('Model', 'Модель')}</label>
              <span>
                <select
                  id="atlas-model"
                  name="atlas-model"
                  value={settings.distribution}
                  onChange={(e) =>
                    onSample({ ...settings, distribution: e.currentTarget.value as Distribution })
                  }
                >
                  {Object.entries(sources).map(([key, model]) => (
                    <option key={key} value={key}>
                      {model.label.split(' (')[0]}
                    </option>
                  ))}
                </select>
                <ChevronDown size={12} aria-hidden="true" />
              </span>
            </div>
            <div className="session-source" role="note" tabIndex={0} title={seedHelp()} aria-describedby="atlas-seed-help">
              {t('SEED', 'ЗЕРНО')} <b>{settings.seed}</b>
            </div>
            <span id="atlas-seed-help" hidden>{seedHelp()}</span>
            <button
              className="resample"
              onClick={() => onSample({ ...settings, seed: (settings.seed + 1) >>> 0 })}
            >
              <RotateCw size={13} aria-hidden="true" /> {t('Resample', 'Новая выборка')}
            </button>
            <p className="orbit-console-note" tabIndex={0} title={sharedSampleDetail()} aria-describedby="atlas-sample-detail">
              {sharedSampleNote()}
            </p>
            <span id="atlas-sample-detail" hidden>
              {sharedSampleDetail()}
            </span>
            <div className="orbit-formula" aria-hidden="true">
              <Tex tex={String.raw`\bar{x}_n = \frac{1}{n}\sum_{i=1}^{n} x_i`} />
            </div>
          </div>
        </section>
        
      </main>
      {overlay}
    </div>
  );
}

/** The prototype's sample record and trefoil study, now a scene drawer instead of page sections below the fold. */
export function SampleRecord({ settings }: { settings: RunSettings }) {
  const reduced = useStationReducedMotion();
  const [paused, setPaused] = useState(false);
  const sample = useMemo(() => collect(settings), [settings]);
  const playing = !paused && !reduced;
  return (
    <div className="record orbital-record">
      <p className="session-source" title={seedHelp()}>
        {sources[settings.distribution].label} · {t('seed', 'зерно')} {settings.seed}
      </p>
      <p className="record-intro">
        <span className="record-purpose">{t(
          'This panel shows the current sample and saves nothing; press “Resample” on the scene to get another sample.',
          'Здесь показана текущая выборка, и ничего не сохраняется; нажмите «Новая выборка» на сцене, чтобы получить другую выборку.',
        )}</span>{' '}
        <span className="record-seed">{seedHelp()}</span>{' '}
        {t(
          `The scene's shared sample: ${int(settings.count)} values, model “${sources[settings.distribution].label.split(' (')[0]}”, seed ${settings.seed}. All three figures use it.`,
          `Общая выборка сцены: ${int(settings.count)} значений, модель «${sources[settings.distribution].label.split(' (')[0]}», зерно ${settings.seed}. Она используется на всех трёх рисунках.`,
        )}
      </p>
      <div className="record-figure">
        <FigureCaption number="A">{t('Draw sequence', 'Последовательность значений')}</FigureCaption>
        <p className="record-caption">{t('The first 48 values of your sample in the order they were drawn: each value is a random point, with no pattern from one to the next.', 'Первые 48 значений вашей выборки в том порядке, в каком они выпали: каждое — случайная точка, без закономерности от одного к другому.')}</p>
        <Trace sample={sample.slice(0, 48)} animate={playing} />
      </div>
      <div className="record-figure">
        <FigureCaption number="B">{t('Frequency / ASCII', 'Частоты / ASCII')}</FigureCaption>
        <p className="record-caption">{t('How many values of your sample fell into each of 34 intervals: a histogram drawn in text, whose shape follows the density of the law.', 'Сколько значений вашей выборки попало в каждый из 34 интервалов: гистограмма, нарисованная символами; её форма повторяет плотность закона.')}</p>
        <Matrix sample={sample} settings={settings} />
      </div>
      <div className="record-figure">
        <FigureCaption number="C">{t('Geometric study · Trefoil', 'Геометрический этюд · трилистник')}</FigureCaption>
        <p className="record-caption">{t('With “Knot” chosen, a value x of your sample sits on the trefoil: the yellow band marks the share F(x) of the knot\'s length. Step through the values: the values of F(x) spread evenly from 0 to 1.', 'На вкладке «Узел» значение x вашей выборки стоит на трилистнике: жёлтая полоса отмечает долю F(x) длины узла. Переходите от значения к значению: значения F(x) равномерно распределены от 0 до 1.')}</p>
        <SpecimenView settings={settings} sample={sample} playing={playing} reduced={reduced} toggle={() => setPaused((v) => !v)} />
      </div>
    </div>
  );
}

/** #348: the seed in plain words, for the bar's tooltip and its accessible description. */
const seedHelp = () =>
  t(
    'The seed is the number that fixes which random values are drawn: the same seed gives the same sample.',
    'Зерно — число, от которого зависят случайные значения: то же зерно даёт ту же выборку.',
  );

/** #348: what the scene's active sample is and who reads it; station names come from the catalog, in the current language. */
function sharedSampleNote() {
  const names = legacyNames();
  // "the Sample record, “A” and “B”": commas between names, one "and" before the last
  const list = (first: string, rest: string[], and: string) => {
    const all = [first, ...rest];
    return all.length < 2 ? first : `${all.slice(0, -1).join(', ')} ${and} ${all[all.length - 1]}`;
  };
  const en = list('the Sample record', names.map((n) => `“${n}”`), 'and');
  const ru = list('«Журнал выборки»', names.map((n) => `«${n}»`), 'и');
  return t(`Shared by ${en}; other stations draw their own.`, `Её используют ${ru}; остальные станции строят свою.`);
}

/** The longer story behind the note, for its tooltip: a legacy station keeps its own run once it has one. */
function sharedSampleDetail() {
  const names = legacyNames();
  if (!names.length) return t('Stations draw their own samples.', 'Станции строят собственные выборки.');
  const many = names.length > 1;
  const en = names.map((n) => `“${n}”`).join(', '), ru = names.map((n) => `«${n}»`).join(', ');
  return t(
    `${en} ${many ? 'start' : 'starts'} from this sample until ${many ? 'they have runs of their' : 'it has a run of its'} own; “Use Active Sample” there takes it again.`,
    `${ru} ${many ? 'начинают' : 'начинает'} с этой выборки, пока нет своего прогона; кнопка «Взять активную выборку» там снова берёт её.`,
  );
}

/** Visible stations that read the scene's active sample (the prototype instruments), in the current language. */
const legacyNames = () => stations.filter((s) => s.kind === 'legacy' && !s.hidden).map((s) => s.name);
