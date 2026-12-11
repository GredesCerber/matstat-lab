// KaTeX and its stylesheet live in this lazy chunk (math.tsx imports it dynamically), so they stay out of the entry.
import katex from 'katex';
import 'katex/dist/katex.min.css';

/** KaTeX HTML (with MathML for screen readers). Bad input renders as red source instead of throwing. */
export function renderTex(tex: string, display: boolean) {
  return katex.renderToString(tex, { displayMode: display, throwOnError: false, output: 'htmlAndMathml', strict: 'ignore', trust: false });
}
