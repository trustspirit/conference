import type { i18n as I18n, TFunction } from 'i18next'
import ko from '../locales/ko.json'
import en from '../locales/en.json'
import type { ProjectRole, SystemRole } from '../types'

export type RoleKey = ProjectRole | Extract<SystemRole, 'super_admin'>

export const ROLE_KEYS: readonly RoleKey[] = [
  'user',
  'finance_ops',
  'finance_prep',
  'approver_ops',
  'approver_prep',
  'session_director',
  'logistic_admin',
  'executive',
  'admin',
  'super_admin'
]

export type RoleLabelMap = Partial<Record<RoleKey, string>>
export type RoleLabels = { ko?: RoleLabelMap; en?: RoleLabelMap }

/**
 * Current display name of every role, for copy that mentions roles. Role names
 * can be renamed, so locale strings interpolate `{{executive}}` etc. instead of
 * spelling a name out.
 */
export function roleNameValues(t: TFunction): Record<RoleKey, string> {
  return Object.fromEntries(ROLE_KEYS.map((key) => [key, t(`role.${key}`)])) as Record<
    RoleKey,
    string
  >
}

// Copied: i18next holds the imported JSON by reference and addResourceBundle
// merges into it, so the originals would pick up custom names.
const BUNDLED = { ko: { ...ko.role }, en: { ...en.role } } as const

/** The bundled (never renamed) name of a role, e.g. to show beside a custom name. */
export function defaultRoleName(lang: 'ko' | 'en', key: RoleKey): string {
  return BUNDLED[lang][key]
}

/**
 * Point i18next's role.* names at the bundled defaults overlaid with any
 * non-blank custom names. Always starts from the defaults, so a name that was
 * cleared reverts. Emits the store's 'added' event, which re-renders consumers.
 */
export function applyRoleLabels(i18n: I18n, labels: RoleLabels = {}) {
  for (const lang of ['ko', 'en'] as const) {
    const names: Record<string, string> = { ...BUNDLED[lang] }
    for (const key of ROLE_KEYS) {
      const custom = labels[lang]?.[key]
      if (typeof custom === 'string' && custom.trim()) names[key] = custom.trim()
    }
    i18n.addResourceBundle(lang, 'translation', { role: names }, true, true)
  }
}
