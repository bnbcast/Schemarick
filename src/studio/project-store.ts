/* Minimal project-document store: one source of truth for the views (hardening 0002).
 *
 * The legacy Studio engine keeps a mutable `S.current` object for simulation and
 * interaction state. Views must never write the project document; they render
 * what the store holds and report user intent through callbacks. `S.current`
 * stays as a compatibility layer: Studio commits its document fields into this
 * store, and the store hands views read-only snapshots and selectors.
 */
import { reportCaughtError } from './error-reporting.ts';
import type { PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import type { CircuitInstance, CircuitWire, Netlist } from '../types/schemarick.d.ts';

export interface ProjectPoint {
  x: number;
  y: number;
  rot?: number;
  flip?: boolean;
  layer?: 'TopLayer' | 'BottomLayer';
  locked?: boolean;
  prefixVisible?: boolean;
  nameVisible?: boolean;
}

export interface ProjectViewLayout {
  schPos: Record<string, ProjectPoint>;
  pcbPos: Record<string, ProjectPoint>;
}

interface PcbTrackEndpointRef {
  readonly k: string;
  readonly pin: string;
}

export interface PcbTrackRecord {
  readonly id: string;
  readonly layer: 'TopLayer' | 'BottomLayer';
  readonly net: string;
  readonly widthMm: number;
  readonly points: ReadonlyArray<readonly [number, number]>;
  readonly from?: PcbTrackEndpointRef;
  readonly to?: PcbTrackEndpointRef;
}

export interface PcbViaRecord {
  readonly id: string;
  readonly xMm: number;
  readonly yMm: number;
  readonly outerMm: number;
  readonly drillMm: number;
  readonly net: string;
}

export interface PcbDocumentState {
  readonly outlinePreset: PcbOutlinePresetId;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly tracks: readonly PcbTrackRecord[];
  readonly vias: readonly PcbViaRecord[];
}

/** Document fields shared by the Breadboard, Schematic, PCB and 3D views. */
export interface ProjectDocument {
  readonly instances: readonly CircuitInstance[];
  readonly wires: readonly CircuitWire[];
  readonly nets: Netlist | null | undefined;
  readonly files: Readonly<Record<string, string>>;
  readonly mainFile: string;
  readonly viewLayout: ProjectViewLayout;
  readonly pcb: PcbDocumentState;
}

export interface ProjectStoreChange<T> {
  document: T;
  revision: number;
  cause: string;
}

export type ProjectStoreListener<T> = (change: ProjectStoreChange<T>) => void;

export interface ProjectStoreOptions<T> {
  /** Structural equality used to suppress no-op notifications (defaults to Object.is). */
  equals?: (a: T, b: T) => boolean;
}

const EMPTY_FILES: Readonly<Record<string, string>> = Object.freeze({});
const EMPTY_LAYOUT: ProjectViewLayout = Object.freeze({ schPos: Object.freeze({}), pcbPos: Object.freeze({}) });
export const EMPTY_PCB_STATE: PcbDocumentState = Object.freeze({
  outlinePreset: 'rect',
  widthMm: 100,
  heightMm: 65,
  tracks: Object.freeze([]),
  vias: Object.freeze([])
});

/** Shallow document equality: views re-render only when a document field changes. */
export function projectDocumentsEqual(a: ProjectDocument, b: ProjectDocument): boolean {
  if (a === b) return true;
  return a.instances === b.instances
    && a.wires === b.wires
    && a.nets === b.nets
    && a.files === b.files
    && a.mainFile === b.mainFile
    && a.viewLayout.schPos === b.viewLayout.schPos
    && a.viewLayout.pcbPos === b.viewLayout.pcbPos
    && a.pcb.outlinePreset === b.pcb.outlinePreset
    && a.pcb.widthMm === b.pcb.widthMm
    && a.pcb.heightMm === b.pcb.heightMm
    && a.pcb.tracks === b.pcb.tracks
    && a.pcb.vias === b.pcb.vias;
}

export class ProjectStore<T> {
  private document: T;
  private revision = 0;
  private readonly listeners = new Set<ProjectStoreListener<T>>();
  private readonly equals: (a: T, b: T) => boolean;

  constructor(initial: T, options: ProjectStoreOptions<T> = {}) {
    this.document = initial;
    this.equals = options.equals ?? Object.is;
  }

  get current(): T { return this.document; }
  get currentRevision(): number { return this.revision; }
  get subscriberCount(): number { return this.listeners.size; }

  snapshot(): ProjectStoreChange<T> {
    return { document: this.document, revision: this.revision, cause: 'snapshot' };
  }

  select<R>(selector: (document: T) => R): R {
    return selector(this.document);
  }

  subscribe(listener: ProjectStoreListener<T>): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /**
   * Publish a new document. Returns false (and notifies nobody) when the
   * document is structurally unchanged. Views only ever read what this stores.
   */
  commit(next: T, cause = 'commit'): boolean {
    if (this.equals(this.document, next)) {
      this.document = next; // keep the freshest equal references without a notification
      return false;
    }
    this.document = next;
    this.revision += 1;
    const change: ProjectStoreChange<T> = { document: next, revision: this.revision, cause };
    for (const listener of [...this.listeners]) {
      try { listener(change); } catch (caught) { reportCaughtError('studio-project-store', caught); }
    }
    return true;
  }
}

export interface LegacyProjectState {
  instances: CircuitInstance[];
  wires: CircuitWire[];
  nets?: Netlist | null;
  files?: Record<string, string>;
  mainFile?: string;
}

/** Compatibility adapter: read the document fields out of mutable legacy state. */
export function readLegacyProjectDocument(
  state: LegacyProjectState,
  viewLayout: ProjectViewLayout,
  pcb: PcbDocumentState = EMPTY_PCB_STATE
): ProjectDocument {
  return {
    instances: state.instances,
    wires: state.wires,
    nets: state.nets ?? null,
    files: state.files || EMPTY_FILES,
    mainFile: state.mainFile || 'main.ino',
    viewLayout: viewLayout || EMPTY_LAYOUT,
    pcb: pcb || EMPTY_PCB_STATE
  };
}

const DOCUMENT_FIELDS = ['instances', 'wires', 'nets', 'files', 'mainFile', 'viewLayout', 'pcb'] as const;

/**
 * Read-only facade over legacy state whose document fields come from the store.
 * UI/engine fields (camera, selection, pending wire…) still fall through to the
 * legacy object; assigning a document field throws instead of forking state.
 */
export function projectDocumentFacade<Legacy extends object>(legacy: Legacy, store: ProjectStore<ProjectDocument>): Legacy & ProjectDocument {
  const facade: object = Object.create(legacy);
  for (const field of DOCUMENT_FIELDS) {
    Object.defineProperty(facade, field, {
      enumerable: true,
      configurable: false,
      get: () => (store.current as unknown as Record<string, unknown>)[field]
    });
  }
  return facade as Legacy & ProjectDocument;
}

/**
 * Snapshot handed to views: containers are frozen so a view cannot push/splice
 * or replace document collections. Element objects stay shared with the
 * engine (they carry live simulation state); views are audited to read only.
 */
export function freezeViewDocument(document: ProjectDocument): ProjectDocument {
  return Object.freeze({
    instances: Object.freeze(document.instances.slice()) as readonly CircuitInstance[],
    wires: Object.freeze(document.wires.slice()) as readonly CircuitWire[],
    nets: document.nets,
    files: Object.freeze({ ...document.files }),
    mainFile: document.mainFile,
    viewLayout: Object.freeze({
      schPos: Object.freeze({ ...document.viewLayout.schPos }),
      pcbPos: Object.freeze({ ...document.viewLayout.pcbPos })
    }),
    pcb: Object.freeze({
      outlinePreset: document.pcb.outlinePreset,
      widthMm: document.pcb.widthMm,
      heightMm: document.pcb.heightMm,
      tracks: Object.freeze(document.pcb.tracks.slice()),
      vias: Object.freeze(document.pcb.vias.slice())
    })
  });
}

/** Selectors are the only document reads views need. */
export const projectSelectors = {
  instances: (document: ProjectDocument) => document.instances,
  wires: (document: ProjectDocument) => document.wires,
  nets: (document: ProjectDocument) => document.nets,
  files: (document: ProjectDocument) => document.files,
  mainFile: (document: ProjectDocument) => document.mainFile,
  code: (document: ProjectDocument) => document.files[document.mainFile] ?? '',
  viewLayout: (document: ProjectDocument) => document.viewLayout,
  schematicLayout: (document: ProjectDocument) => document.viewLayout.schPos,
  pcbLayout: (document: ProjectDocument) => document.viewLayout.pcbPos,
  pcb: (document: ProjectDocument) => document.pcb
} as const;

export type ProjectSelectorId = keyof typeof projectSelectors;

export function selectProject<R>(store: ProjectStore<ProjectDocument>, selector: (document: ProjectDocument) => R): R {
  return store.select(selector);
}
