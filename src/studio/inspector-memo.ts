/* 0735: structural comparator for the PCB property inspector.
 * The inspector sits next to the canvas and re-renders on every pointer move,
 * so memoizing it only helps when new-but-equal value objects (grid, layers,
 * board stats, cursor) do not force a full row diff. Callback props are still
 * compared by identity: callers must keep them stable with useCallback.
 *
 * The comparator is generic over the props object instead of importing the
 * .tsx props type so the domain layer never depends on UI modules (0047/0001). */

/** Props that must be referentially equal for the panel to skip a render. */
const IDENTITY_PROPS: ReadonlyArray<string> = Object.freeze([
  'components',
  'selectedId',
  'selectedCount',
  'onSelectComponent',
  'onUpdateComponent',
  'onResetComponent',
  'activeNetName',
  'onSelectNet',
  'setGrid',
  'snapSize',
  'onChangeSnapSize',
  'setLayers',
  'onCopyText',
  'defaultCollapsed',
  'lightMode',
  'width'
]);

function shallowEqualRecord(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): boolean {
  if (a === b) return true;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (!Object.is(a[key], b[key])) return false;
  }
  return true;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function asCursor(value: unknown): { x: number; y: number } | null | undefined {
  return value == null ? (value as null | undefined) : (value as { x: number; y: number });
}

/** True when the inspector would render exactly the same output for `next`. */
export function arePcbInspectorPropsEqual<T extends object>(prev: T, next: T): boolean {
  if (prev === next) return true;
  const a = prev as Record<string, unknown>;
  const b = next as Record<string, unknown>;
  for (const key of IDENTITY_PROPS) {
    if (!Object.is(a[key], b[key])) return false;
  }
  if (!shallowEqualRecord(asRecord(a.grid), asRecord(b.grid))) return false;
  if (!shallowEqualRecord(asRecord(a.layers), asRecord(b.layers))) return false;
  if (!shallowEqualRecord(asRecord(a.boardStats), asRecord(b.boardStats))) return false;
  const prevCursor = asCursor(a.cursorMm);
  const nextCursor = asCursor(b.cursorMm);
  if (prevCursor !== nextCursor) {
    if (!prevCursor || !nextCursor || prevCursor.x !== nextCursor.x || prevCursor.y !== nextCursor.y) return false;
  }
  return true;
}
