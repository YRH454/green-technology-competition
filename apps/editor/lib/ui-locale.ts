export const AEDIFEX_LOCALE_HEADER = 'x-aedifex-locale'

export function resolveUiLocale(value: string | null | undefined): string {
  const requested = value?.trim()
  if (!requested) return 'zh-CN'
  try {
    return Intl.getCanonicalLocales(requested)[0] ?? 'zh-CN'
  } catch {
    return 'zh-CN'
  }
}
