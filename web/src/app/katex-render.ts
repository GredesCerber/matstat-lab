// KaTeX and its stylesheet live in this lazy chunk (math.tsx imports it dynamically), so they stay out of the entry.
import katex from 'katex';
import 'katex/dist/katex.min.css';

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&#39;': "'" };

/**
 * #580: recent Chromium leaves the text of a `<math>` element out of the accessible name of the link or button around
 * it (the formula is its own node, not name-from-content), so a card's name lost every formula of its summary. An
 * aria-label on the element, the MathML token text without the TeX annotation, puts them back.
 */
function labelMath(html: string): string {
  return html.replace(/<math\b([^>]*)>([\s\S]*?)<\/math>/, (whole, attrs: string, body: string) => {
    const label = body
      .replace(/<annotation[\s\S]*?<\/annotation>/g, '')
      .replace(/<[^>]*>/g, '')
      .replace(/&(?:lt|gt|amp|quot|#x27|#39);/g, (e) => ENTITIES[e])
      .trim();
    if (!label) return whole;
    const escaped = label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return `<math${attrs} aria-label="${escaped}">${body}</math>`;
  });
}

/** KaTeX HTML (with MathML for screen readers). Bad input renders as red source instead of throwing. */
export function renderTex(tex: string, display: boolean) {
  return labelMath(katex.renderToString(tex, { displayMode: display, throwOnError: false, output: 'htmlAndMathml', strict: 'ignore', trust: false }));
}
