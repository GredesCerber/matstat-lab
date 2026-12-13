export const MAX_FORMATTERS: number;
export function numberFormat(locale: string, options?: Intl.NumberFormatOptions): Intl.NumberFormat;
export function formatNumber(value: number, locale: string, options?: Intl.NumberFormatOptions): string;
export function cachedFormatters(): number;
