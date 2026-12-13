// #293: number formatters are built once and reused. `Number#toLocaleString(locale, options)` builds a new
// Intl.NumberFormat on every call, and the charts, the 3D surface and the readouts format numbers on every glide step
// and every draw; a cached formatter gives the same text for a fraction of the cost.

/** The most formatters kept; the app uses a few dozen (two languages × a handful of precisions). */
export const MAX_FORMATTERS = 64;
const formatters = new Map();

/** The Intl.NumberFormat for `locale` and `options`, built on first use and reused afterwards. */
export function numberFormat(locale, options) {
  const key = options ? `${locale}|${JSON.stringify(options)}` : locale;
  let format = formatters.get(key);
  if (!format) {
    if (formatters.size >= MAX_FORMATTERS) formatters.clear();
    format = new Intl.NumberFormat(locale, options);
    formatters.set(key, format);
  }
  return format;
}

/** `value.toLocaleString(locale, options)`, with a reused formatter. */
export const formatNumber = (value, locale, options) => numberFormat(locale, options).format(value);

/** How many formatters are cached now (for the tests). */
export const cachedFormatters = () => formatters.size;
