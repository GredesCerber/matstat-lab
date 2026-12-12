import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, Download } from 'lucide-react';
import { isDesktopApp } from './desktop-update.ts';
import { t, useLang } from './i18n';

// #535: "Download the app" in the lab menu. The links are the permanent `releases/latest/download/<name>` URLs from
// docs/release.md: every release uses the same asset names, so they always serve the newest release.

export type DesktopOs = 'windows' | 'macos' | 'linux';

const releases = 'https://github.com/GredesCerber/matstat-lab/releases';
export const latestRelease = `${releases}/latest`;
const asset = (name: string) => `${releases}/latest/download/${name}`;

export const downloads: readonly { os: DesktopOs; name: string; href: string; extra?: { label: string; href: string } }[] = [
  { os: 'windows', name: 'Windows', href: asset('StatumLab-windows-x64-setup.exe') },
  { os: 'macos', name: 'macOS', href: asset('StatumLab-macos-universal.dmg') },
  { os: 'linux', name: 'Linux', href: asset('StatumLab-linux-x86_64.AppImage'), extra: { label: '.deb', href: asset('StatumLab-linux-amd64.deb') } },
];

/** The visitor's desktop OS from the user agent; null for phones, tablets and anything else we do not build for. */
export function visitorOs(nav: { userAgent?: string } | undefined = typeof navigator === 'undefined' ? undefined : navigator): DesktopOs | null {
  const ua = nav?.userAgent ?? '';
  if (/Android|iPhone|iPad|iPod|CrOS/i.test(ua)) return null;
  if (/Windows|Win64/i.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macos';
  if (/Linux|X11/i.test(ua)) return 'linux';
  return null;
}

/** The downloads with the visitor's OS first; the others keep their order. */
export function orderedDownloads(os: DesktopOs | null) {
  if (!os) return [...downloads];
  return [...downloads.filter((d) => d.os === os), ...downloads.filter((d) => d.os !== os)];
}

const OS_LABEL: Record<DesktopOs, [string, string]> = {
  windows: ['Windows 10/11, x64 installer', 'Windows 10/11, установщик x64'],
  macos: ['macOS, Apple Silicon and Intel', 'macOS, Apple Silicon и Intel'],
  linux: ['Linux x86_64, AppImage', 'Linux x86_64, AppImage'],
};

/** The menu entry. Renders nothing inside the desktop app: it is the app already. */
export function DownloadApp() {
  useLang();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // Escape closes only this panel, not the menu around it
      setOpen(false);
      root.current?.querySelector<HTMLElement>('.lab-download-toggle')?.focus();
    };
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);
  if (isDesktopApp()) return null;
  const os = visitorOs();
  const entry = t('Download the app', 'Скачать приложение');
  return (
    <div className="lab-download" ref={root} data-open={open || undefined}>
      <button type="button" className="lab-tool lab-download-toggle" aria-expanded={open} aria-controls={panelId} aria-label={entry} title={entry} onClick={() => setOpen((v) => !v)}>
        <Download size={14} aria-hidden="true" /> <span className="lab-download-label">{entry}</span>
      </button>
      {open && (
        <div id={panelId} className="lab-download-panel" role="group" aria-label={entry}>
          <p>{t('Statum Lab for your computer, free, works offline.', 'Statum Lab на ваш компьютер: бесплатно, работает без интернета.')}</p>
          <ul>
            {orderedDownloads(os).map((d) => (
              <li key={d.os}>
                <a href={d.href} data-os={d.os} aria-current={d.os === os ? 'true' : undefined} title={t(...OS_LABEL[d.os])}>
                  <Download size={14} aria-hidden="true" /> {d.name}
                  {d.os === os && <small>{t('your system', 'ваша система')}</small>}
                </a>
                {d.extra && <a className="lab-download-extra" href={d.extra.href} aria-label={t('Linux, Debian/Ubuntu package (.deb)', 'Linux, пакет Debian/Ubuntu (.deb)')}>{d.extra.label}</a>}
              </li>
            ))}
          </ul>
          <a className="lab-download-all" href={latestRelease} target="_blank" rel="noreferrer">
            {t('All downloads and release notes', 'Все файлы и описание выпуска')} <ArrowUpRight size={12} aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
}
