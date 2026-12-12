import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, BookOpen, Ellipsis, GraduationCap } from 'lucide-react';
import { Tex } from './math';
import { orbits, type OrbitId } from './stations/catalog';
import { orbitHash } from './stations/route';
import { setLang, t, useLang } from './i18n';
import { DownloadApp } from './download-app';

export function LabMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      className="lab-mark"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse key={i} cx="20" cy="20" rx="6" ry="16.5" transform={`rotate(${i * 22.5} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="2.2" fill="currentColor" />
    </svg>
  );
}
export function LabNotesContent() {
  return (
    <div className="lab-notes-body">
      <h3>{t('Geometric studies', 'Геометрические этюды')}</h3>
        <p>
          {t(
            'The trefoil study is a knot drawn on a torus. On the Knot tab of the sample record, a value of your sample sits on the trefoil and the share of its length marked by the yellow band is ',
            'Этюд «Трилистник» — узел, нарисованный на торе. На вкладке «Узел» журнала выборки значение x вашей выборки стоит на трилистнике, а доля его длины, отмеченная жёлтой полосой, равна ',
          )}
          <Tex tex="F(x)" />
          {t(
            '. Step through the values to see F(x) spread evenly from 0 to 1. Drag a figure horizontally or use the left and right arrow keys to turn it. The Earth study projects Natural Earth land data onto a rotating sphere.',
            '. Переходите от значения к значению: значения F(x) равномерно распределены от 0 до 1. Поворачивайте фигуру перетаскиванием по горизонтали или стрелками влево и вправо. Этюд «Земля» проецирует данные о суше Natural Earth на вращающуюся сферу.',
          )}
        </p>
        <h3>{t('Reading the sample', 'Как читать выборку')}</h3>
        <p>
          {t(
            'Each experiment uses a seeded sequence, so the same seed gives the same draws. The trace shows the first 48 draws in order. The ASCII histogram counts observations in 34 equal-width bins. F(x) is the distribution function: the probability that a draw is at most x. Sample variance divides by ',
            'Каждый эксперимент использует последовательность с заданным зерном, поэтому одно и то же зерно даёт те же значения. Трасса показывает первые 48 значений по порядку. ASCII-гистограмма считает наблюдения в 34 интервалах равной ширины. F(x) — функция распределения: вероятность того, что значение не больше x. Выборочная дисперсия делится на ',
          )}
          <Tex tex="n - 1" />
          {t(', the number of observations minus one.', ', то есть на число наблюдений без единицы.')}
        </p>
        <h3>{t('Moving around', 'Навигация')}</h3>
      <p>
        {t(
          'Choose a lecture orbit in the top bar, then open a station from its card. A station opens inside the scene and Escape closes it. The address bar keeps the station, its parameters and its seed, so a copied link reopens the same run.',
          'Выберите орбиту лекций на верхней панели и откройте станцию с её карточки. Станция открывается прямо на сцене, Esc закрывает её. Адресная строка хранит станцию, её параметры и зерно, поэтому скопированная ссылка воспроизводит тот же прогон.',
        )}
      </p>
        <a
          href="https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/"
          target="_blank"
          rel="noreferrer"
        >
          {t('Earth geometry source', 'Источник геометрии Земли')} <ArrowUpRight size={14} aria-hidden="true" />
        </a>
    </div>
  );
}
export function LabHeader({ orbit, action }: { orbit?: OrbitId | null; action?: ReactNode }) {
  const lang = useLang();
  // #336: on narrow screens the secondary items sit in a labelled overflow menu; on wide ones the same links are inline.
  const [menu, setMenu] = useState(false);
  const session = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); // the open panel (if any) must stay open: Escape only closes the menu
      setMenu(false);
      session.current?.querySelector<HTMLElement>('.lab-more')?.focus();
    };
    const onDown = (e: PointerEvent) => { if (!session.current?.contains(e.target as Node)) close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('hashchange', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('hashchange', close);
    };
  }, [menu]);
  return (
    <header className="lab-bar">
      <div className="lab-brand">
        <a href={orbit ? orbitHash(orbit) : '#'} aria-label={t('STATUMLAB, back to the scene', 'STATUMLAB, назад к сцене')}>
          <LabMark />
          <strong translate="no">
            STATUM<span>LAB</span>
          </strong>
        </a>
      </div>
      <nav aria-label={t('Lecture orbits', 'Орбиты лекций')} className="orbit-switch">
        {orbits.map((o) => (
          <a key={o.id} href={orbitHash(o.id)} aria-label={`${o.numeral} ${o.name}`} aria-current={orbit === o.id ? 'true' : undefined} title={`${o.name} · ${o.lectures}`}>
            <b>{o.numeral}</b> <span className="orbit-full">{o.name}</span><span className="orbit-short" aria-hidden="true" data-short={o.short} />
          </a>
        ))}
      </nav>
      <div className="lab-session" ref={session} data-open={menu || undefined}>
        {action}
        <button type="button" className="lab-tool lab-more" aria-expanded={menu} aria-controls="lab-menu" aria-label={t('More: lectures, sample record, about, language', 'Ещё: лекции, журнал выборки, о лаборатории, язык')} onClick={() => setMenu((v) => !v)}>
          <Ellipsis size={16} aria-hidden="true" />
        </button>
        <div id="lab-menu" className="lab-menu">
          <a href="#lectures" className="lab-tool"><GraduationCap size={14} aria-hidden="true" /> {t('Lectures', 'Лекции')}</a>
          <a href="#record" className="lab-tool">{t('Sample record', 'Журнал выборки')}</a>
          <a href="#notes" className="lab-tool"><BookOpen size={14} aria-hidden="true" /> {t('About the lab', 'О лаборатории')}</a>
          <DownloadApp />
          <button
            type="button"
            className="lab-tool lab-lang"
            lang={lang === 'en' ? 'ru' : 'en'}
            aria-label={lang === 'en' ? 'RU — Переключить на русский' : 'EN — Switch to English'}
            title={lang === 'en' ? 'Русский' : 'English'}
            onClick={() => setLang(lang === 'en' ? 'ru' : 'en')}
          >
            {lang === 'en' ? 'RU' : 'EN'}
          </button>
        </div>
      </div>
    </header>
  );
}
export function FigureCaption({ number, children }: { number: string; children: ReactNode }) {
  return (
    <span className="fig-caption">
      <span className="fig-cross" aria-hidden="true" />
      <span className="fig-id">{t('FIG.', 'РИС.')} {number}</span>
      <i />
      {children}
    </span>
  );
}
export function LabFooter() {
  return (
    <footer className="lab-footer">
      <span>STATUM LAB</span>
      <span>{t('Monte Carlo laboratory', 'Лаборатория Монте-Карло')}</span>
    </footer>
  );
}
