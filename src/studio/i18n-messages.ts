/* Typed i18n message catalog for Studio (0774).
 *
 * Keys are typed from the English catalog, so a typo in `t('...')` fails typecheck.
 * Missing translations fall back to English and are reported through `onMissing`
 * instead of rendering a raw key or "undefined". */

export type MessageVars = Record<string, string | number>;
export type MessageCatalog = Record<string, string>;

/** Identity helper that keeps literal key types. */
export function defineMessages<const C extends MessageCatalog>(catalog: C): C {
  return catalog;
}

/** Replace {name} placeholders. Unknown placeholders are left intact, not blanked. */
export function interpolateMessage(template: string, vars?: MessageVars): string {
  if (!vars) return template;
  return String(template).replace(/\{(\w+)\}/g, (match, name: string) => (
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  ));
}

export interface TranslatorOptions {
  locale?: string;
  fallback?: MessageCatalog;
  onMissing?: (key: string, locale: string) => void;
}

export interface Translator<C extends MessageCatalog> {
  readonly locale: string;
  readonly messages: C;
  t(key: keyof C & string, vars?: MessageVars): string;
  /** Plural-aware lookup: tries `${key}.${category}` then `${key}_${category}`, then the base key. */
  tn(key: string, count: number, vars?: MessageVars): string;
  has(key: string): boolean;
}

export function createTranslator<const C extends MessageCatalog>(catalog: C, options: TranslatorOptions = {}): Translator<C> {
  const locale = options.locale || 'en';
  const fallback = options.fallback || {};
  const onMissing = options.onMissing;
  const plural = (() => {
    try {
      return new Intl.PluralRules(locale);
    } catch {
      return new Intl.PluralRules('en');
    }
  })();

  const lookup = (key: string): string | undefined => {
    if (Object.prototype.hasOwnProperty.call(catalog, key)) return catalog[key];
    if (Object.prototype.hasOwnProperty.call(fallback, key)) return fallback[key];
    return undefined;
  };

  const translate = (key: string, vars?: MessageVars): string => {
    const template = lookup(key);
    if (template == null) {
      if (onMissing) onMissing(key, locale);
      return key;
    }
    return interpolateMessage(template, vars);
  };

  return {
    locale,
    messages: catalog,
    t: (key, vars) => translate(key, vars),
    tn: (key, count, vars) => {
      const category = plural.select(count);
      const candidates = [`${key}.${category}`, `${key}_${category}`, key];
      for (const candidate of candidates) {
        const template = lookup(candidate);
        if (template != null) return interpolateMessage(template, { ...vars, count });
      }
      if (onMissing) onMissing(key, locale);
      return key;
    },
    has: (key) => lookup(key) != null
  };
}

/** English source catalog. Every UI string can live here; keys are the API. */
export const STUDIO_MESSAGES = defineMessages({
  'common.close': 'Close',
  'common.cancel': 'Cancel',
  'common.retry': 'Retry',
  'common.copy': 'Copy',
  'common.copied': 'Copied to clipboard',
  'common.copyFailed': 'Could not copy - select the text and press Ctrl+C',
  'actions.undo': 'Undo',
  'actions.redo': 'Redo',
  'actions.undoLastEdit': 'Undo last edit',
  'actions.redoLastEdit': 'Redo last edit',
  'inspector.noNets': 'No nets yet - connect components to create a net.',
  'inspector.noSymbols': 'No symbols on the sheet yet.',
  'inspector.ercClean': '0 ERC errors · All connected nets verified.',
  'inspector.ercIssues': '{count} ERC issue(s)',
  'inspector.explain': 'Explain',
  'shortcuts.title': 'Keyboard shortcuts',
  'shortcuts.search': 'Search shortcuts',
  'shortcuts.noResults': 'No shortcuts match "{query}".',
  'dialog.close': 'Close dialog',
  'toast.saveFailed': 'Save failed: {reason}. Your work is still in this tab - retry or export a backup.',
  'toast.simError': 'Simulation error: {reason}. Check the netlist and try again.',
  'toast.drcComplete': 'DRC complete: {errors} error(s), {warnings} warning(s).',
  'toast.toolSwitched': 'Tool: {tool}',
  'toast.dismiss': 'Dismiss notification',
  'confirm.defaultTitle': 'Confirm',
  'confirm.confirm': 'Confirm',
  'confirm.cancel': 'Cancel',
  'empty.projects.title': 'No saved projects yet',
  'empty.projects.hint': 'Save the current circuit or open one of the sample projects to get started.',
  'empty.projects.action': 'Open examples',
  'empty.search.title': 'No matches',
  'empty.search.hint': 'Try a part number, a pin name, or a value like 4k7.',
  'empty.drc.title': 'No design-rule errors',
  'empty.drc.hint': 'The board passes every enabled rule. Change rules or layers in the Design Manager.',
  'empty.drc.action': 'Open Design Manager',
  'empty.serial.title': 'No serial ports',
  'empty.serial.hint': 'Connect a board over USB and grant the port in your browser, then retry.',
  'empty.serial.action': 'Retry',
  'empty.parts.title': 'No parts match',
  'empty.parts.hint': 'Clear the filter or browse another category.',
  'empty.examples.title': 'No examples for this filter',
  'empty.examples.hint': 'Browse all examples or search the catalog.',
  'empty.bom.title': 'Bill of materials is empty',
  'empty.bom.hint': 'Place components on the board to populate the BOM.',
  'empty.bom.action': 'Place a part',
  'empty.layers.title': 'No layers selected',
  'empty.layers.hint': 'Enable at least one layer in the layer manager.',
  'empty.layers.action': 'Enable all',
  'empty.nets.title': 'No nets yet',
  'empty.nets.hint': 'Connect components to create a net.',
  'empty.nets.action': 'Wire a pin',
  'empty.findSimilar.title': 'No similar objects',
  'empty.findSimilar.hint': 'Select an object first, then relax the match criteria.'
});

export type StudioMessageKey = keyof typeof STUDIO_MESSAGES;
