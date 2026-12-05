import { locale } from '../i18n-core';

/**
 * #293: one Intl.NumberFormat per locale and option set, reused by every frame. Building a formatter per tick
 * (`toLocaleString` with options) is the costly part of painting an axis; the formatter itself is cheap to reuse.
 */
const formatters = new Map<string, Intl.NumberFormat>();

export function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale()}|${JSON.stringify(options)}`;
  let f = formatters.get(key);
  if (!f) formatters.set(key, (f = new Intl.NumberFormat(locale(), options)));
  return f;
}
