import { useLayoutEffect, useRef } from 'react';
import { t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import type { KernelResult } from './kernel-contract';

type Result = NonNullable<KernelResult['tetrahedron']>;
const faces = ['A', 'B', 'C', 'ABC'] as const;

/** The last trial is selected by the kernel, from the very batch counted in its readouts. */
export function Tetrahedron({ result, drawKey, playing }: { result: Result; drawKey: number; playing: boolean }) {
  useLang();
  const reduced = useStationReducedMotion();
  const identity = `${drawKey}-${result.trial}-${result.face}`;
  const stopped = useRef<string | null>(null);
  useLayoutEffect(() => { if (!playing || reduced) stopped.current = identity; }, [identity, playing, reduced]);
  return (
    <section className="tetra" data-testid="bernstein-tetrahedron" data-result={result.face} data-trial={result.trial}
      data-reduced={String(reduced)} aria-label={t('Bernstein tetrahedron', 'Тетраэдр Бернштейна')}>
      <div className="tetra-head"><b>{t('Bernstein tetrahedron', 'Тетраэдр Бернштейна')}</b> · {t('four equally likely faces', 'четыре равновероятные грани')}</div>
      <div className="tetra-body">
        <div className="tetra-object" data-playing={String(playing && !reduced && stopped.current !== identity)}>
          <svg key={identity} viewBox="0 0 150 120" role="img" aria-label={t(`Landed face ${result.face}`, `Выпала грань ${result.face}`)}>
            <g className="tetra-roll">
              <polygon points="75,7 12,104 28,95" fill="#48554e" />
              <polygon points="75,7 138,104 122,95" fill="#353e54" />
              {result.face === 'ABC' ? <>
                <polygon points="75,7 28,95 75,70" fill="#e37c77" />
                <polygon points="75,7 122,95 75,70" fill="#83b99a" />
                <polygon points="28,95 122,95 75,70" fill="#8ea7e0" />
              </> : <polygon points="75,7 28,95 122,95" fill={{ A: '#e37c77', B: '#83b99a', C: '#8ea7e0' }[result.face]} />}
              <path d="M75 7 12 104 28 95 122 95 138 104Z M75 7 28 95 M75 7 122 95 M12 104 138 104" fill="none" stroke="#f4f4ea" strokeWidth="2" />
              <text x="75" y="76" textAnchor="middle" className="tetra-result">{result.face}</text>
            </g>
          </svg>
        </div>
        <div className="tetra-details">
          <p className="tetra-outcome">{t(`Trial ${result.trial} of ${result.total}: face ${result.face}`, `Опыт ${result.trial} из ${result.total}: грань ${result.face}`)}</p>
          <div className="tetra-faces" role="group" aria-label={t('Four possible faces', 'Четыре возможные грани')}>
            {faces.map((face) => <span key={face} data-face={face} data-active={String(face === result.face)} className={`tetra-face tetra-face--${face.toLowerCase()}`}>{face}</span>)}
          </div>
          <p><span className="sr-only">{t(`Events that occurred: ${[...result.face].join(', ')}`, `Произошли события: ${[...result.face].join(', ')}`)}</span><span aria-hidden="true">{t('Events in this trial:', 'События в этом опыте:')} {['A', 'B', 'C'].map((e) => <span key={e} className="tetra-event" data-on={String(result.face.includes(e))}>{e}</span>)}</span></p>
          <p>{t('Only ABC has any pair: each pair has exact probability 1/4. All three occur with probability 1/4, while P(A)P(B)P(C) = 1/8. Frequencies below are observed.', 'Любая пара есть только на грани ABC: точная вероятность каждой пары — 1/4. Все три события происходят с вероятностью 1/4, а P(A)P(B)P(C) = 1/8. Ниже показаны опытные частоты.')}</p>
        </div>
      </div>
    </section>
  );
}
