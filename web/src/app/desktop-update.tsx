// #534: the desktop app's "update available" dialog. This module is a lazy chunk: app.tsx imports it only when
// isDesktopApp() is true, so the web build for Pages never loads the Tauri updater code.
// Any failure (no network, a failed check, a bad signature, a failed install) goes to the console only.
import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { createUpdateSession, downloadPercent, notesPreview } from './desktop-update.ts';
import { t, useLang } from './i18n';

/** "Later" lasts for this app session: the module lives as long as the window, a restart starts a fresh one. */
const session = createUpdateSession();
/** The check runs once per start, even when React mounts the component twice (StrictMode). */
let checking: Promise<Update | null> | null = null;

async function findUpdate(): Promise<Update | null> {
  // The Rust side says whether this install can update itself (an AppImage can, a .deb install or a dev build cannot).
  if (!(await invoke<boolean>('updater_supported'))) return null;
  const update = await check();
  if (!update) return null;
  if (session.decide(update.currentVersion, update.version) === 'offer') return update;
  await update.close().catch(() => {});
  return null;
}

type Phase = { kind: 'ask' } | { kind: 'downloading'; percent: number | null } | { kind: 'installing' };

export default function DesktopUpdate() {
  useLang();
  const [update, setUpdate] = useState<Update | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'ask' });
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let alive = true;
    checking ??= findUpdate().catch((error) => {
      console.error('[updater] update check failed:', error);
      return null;
    });
    checking.then((found) => { if (alive && found) setUpdate(found); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const node = dialog.current;
    if (update && node && !node.open) node.showModal();
  }, [update]);

  if (!update) return null;

  const dismiss = () => {
    dialog.current?.close();
    setUpdate(null);
  };
  const later = () => {
    session.postpone(update.version);
    update.close().catch(() => {});
    dismiss();
  };
  const install = async () => {
    setPhase({ kind: 'downloading', percent: null });
    let total: number | undefined;
    let received = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          total = event.data.contentLength;
          setPhase({ kind: 'downloading', percent: downloadPercent(0, total) });
        } else if (event.event === 'Progress') {
          received += event.data.chunkLength;
          setPhase({ kind: 'downloading', percent: downloadPercent(received, total) });
        } else {
          setPhase({ kind: 'installing' });
        }
      });
      // On Windows the installer closes the app itself; on macOS and Linux the new version starts here.
      await relaunch();
    } catch (error) {
      console.error('[updater] update failed:', error);
      session.postpone(update.version);
      dismiss();
    }
  };

  const busy = phase.kind !== 'ask';
  const lines = notesPreview(update.body);
  return (
    <dialog ref={dialog} className="desktop-update" data-testid="desktop-update" aria-labelledby="desktop-update-title"
      // Escape means Later while asking; once the download started it cannot be cancelled.
      onCancel={(event) => { event.preventDefault(); if (!busy) later(); }}
      style={{ maxWidth: 420, width: 'calc(100% - 32px)', padding: '20px 22px', border: '1px solid var(--rule, #444)', borderRadius: 12,
        background: '#101010', color: 'var(--ink, #f4f4f2)', font: '14px/1.45 var(--sans, sans-serif)' }}>
      <h2 id="desktop-update-title" style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 600 }}>
        {t(`Version ${update.version} is available`, `Доступна версия ${update.version}`)}
      </h2>
      <p style={{ margin: '0 0 10px' }}>
        {t(`You have version ${update.currentVersion}. Update now?`, `У вас версия ${update.currentVersion}. Обновить сейчас?`)}
      </p>
      {lines.length > 0 && (
        <ul data-testid="desktop-update-notes" style={{ margin: '0 0 14px', paddingLeft: 18, color: '#b3b3b3' }}>
          {lines.map((line, i) => <li key={i}>{line}</li>)}
        </ul>
      )}
      {busy ? (
        <div role="status" aria-live="polite">
          <progress value={phase.kind === 'downloading' ? phase.percent ?? undefined : undefined} max={100} style={{ width: '100%' }} />
          <p style={{ margin: '6px 0 0', color: '#b3b3b3' }}>
            {phase.kind === 'installing'
              ? t('Installing… the app will restart.', 'Установка… приложение перезапустится.')
              : phase.percent == null ? t('Downloading…', 'Загрузка…') : t(`Downloading… ${phase.percent}%`, `Загрузка… ${phase.percent}%`)}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="button" onClick={later}>{t('Later', 'Позже')}</button>
          <button type="button" className="button button--primary" onClick={() => void install()} autoFocus>{t('Update', 'Обновить')}</button>
        </div>
      )}
    </dialog>
  );
}
