import { LabDialog } from './lab-dialog';
import { t } from '../i18n';
import './journal.css';

export type KeyRow = { keys: string[]; what: string };

/** The keys every lab answers to, in the reader's language; a lab passes only the ones it has (#271). */
export const labKeys = {
  space: (): KeyRow => ({ keys: [t('Space', 'Пробел')], what: t('Start or pause the experiment', 'Запустить или остановить эксперимент') }),
  step: (): KeyRow => ({ keys: ['N'], what: t('One more draw', 'Ещё один прогон') }),
  arrows: (): KeyRow => ({ keys: ['←', '→'], what: t('One draw back or forward, while stopped', 'На прогон назад или вперёд, когда эксперимент остановлен') }),
  size: (name: string): KeyRow => ({ keys: ['↑', '↓'], what: t(`${name} one step up or down its scale: 10, 20, 50, 100, …`, `${name}: на шаг вверх или вниз по шкале 10, 20, 50, 100, …`) }),
  reset: (): KeyRow => ({ keys: ['R'], what: t('Start over with a new seed', 'Начать заново с новым зерном') }),
  snap: (): KeyRow => ({ keys: ['S'], what: t('Take a snapshot of this draw', 'Сделать снимок этого прогона') }),
  compare: (): KeyRow => ({ keys: ['B'], what: t('Compare this run with the last saved run', 'Сравнить этот прогон с последним сохранённым') }),
  help: (): KeyRow => ({ keys: ['?'], what: t('This list of keys', 'Этот список клавиш') }),
  escape: (): KeyRow => ({ keys: ['Esc'], what: t('Close this list, then the station', 'Закрыть этот список, затем станцию') }),
};

/** The dialog that lists a lab's keys; Escape closes it and focus goes back to where it was. */
export function KeysHelp({ rows, onClose }: { rows: KeyRow[]; onClose: () => void }) {
  return (
    <LabDialog title={t('Keyboard keys', 'Клавиши')} onClose={onClose} testId="lab-keys">
      <p>{t('The keys work anywhere in the lab except while you type in a field.', 'Клавиши работают в любом месте лаборатории, кроме полей ввода.')}</p>
      <dl className="keys-list">
        {rows.map((r) => (
          <div key={r.keys.join()} style={{ display: 'contents' }}>
            <dt>{r.keys.map((k, i) => <span key={k}>{i > 0 && ' '}<kbd>{k}</kbd></span>)}</dt>
            <dd>{r.what}</dd>
          </div>
        ))}
      </dl>
    </LabDialog>
  );
}
