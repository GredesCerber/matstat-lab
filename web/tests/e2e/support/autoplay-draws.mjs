import { GROWTH } from '../../../src/app/stations/autoplay-math.mjs';

/**
 * How far autoplay has got, in ticks: a fresh experiment first grows (one tick per growth step, "Sample size n 90 of 500"),
 * then draws (one tick per draw, "Live · draw 3"). Autoplay may slow down on a slow device (#579), never stop, and a
 * frame budget must not be met by not drawing, so the budget specs assert a minimum of ticks in the sample.
 */
export const autoplayTicks = (page) => page.evaluate((growth) => {
  const text = document.querySelector('[data-testid="station-dock"] .autoplay-status')?.textContent ?? '';
  const grow = text.match(/n\s+(\d+)\s+(?:of|из)\s+(\d+)/);
  if (grow) {
    const share = Number(grow[1]) / Number(grow[2]);
    const at = growth.findIndex((g) => Math.abs(g - share) < 0.011);
    return at >= 0 ? at : 0;
  }
  const draw = text.match(/(?:draw|прогон)\s+(\d+)/i);
  return draw ? growth.length + Number(draw[1]) - 1 : 0;
}, GROWTH);
