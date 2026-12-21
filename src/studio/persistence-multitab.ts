import { reportCaughtError } from './error-reporting.ts';
/* Multi-tab project editing coordination (0510/0511).
 *
 * Web Locks is the primary mechanism when available: a tab acquires an
 * exclusive, if-available lock for a project and any other tab is told to go
 * read-only (or merge) instead of silently overwriting. Without Web Locks a
 * BroadcastChannel claim protocol with deterministic tie-breaking and stale
 * claim expiry provides the same guarantee. Everything is injectable so the
 * protocol is testable in Node without a browser.
 */

export type TabEditMode = 'editing' | 'read-only' | 'merge';

export interface BroadcastChannelLike {
  postMessage(message: unknown): void;
  close(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
}

export interface WebLocksLike {
  request(name: string, options: { ifAvailable: boolean }, callback: (lock: unknown) => Promise<unknown>): Promise<unknown>;
}

const CLAIM = 'schemarick:project-claim';
const RELEASE = 'schemarick:project-release';
const HELLO = 'schemarick:project-hello';

interface ClaimMessage {
  type: typeof CLAIM | typeof RELEASE | typeof HELLO;
  projectId: string;
  tabId: string;
  claimedAt: number;
}

export interface MultiTabCoordinatorOptions {
  projectId: string;
  tabId: string;
  channelFactory?: (name: string) => BroadcastChannelLike | null;
  locks?: WebLocksLike | null;
  onModeChange?: (mode: TabEditMode, reason: string) => void;
  now?: () => number;
  /** Claims older than this are considered dead tabs. */
  staleAfterMs?: number;
}

export interface MultiTabCoordinator {
  getMode(): TabEditMode;
  getReason(): string;
  isPrimary(): boolean;
  start(): Promise<TabEditMode>;
  tryAcquire(): Promise<TabEditMode>;
  release(): Promise<void>;
  requestMergeMode(): TabEditMode;
  receive(message: unknown): void;
  activePeers(): string[];
}

export const MULTITAB_CHANNEL_PREFIX = 'schemarick:project:';

export function createMultiTabCoordinator(options: MultiTabCoordinatorOptions): MultiTabCoordinator {
  const projectId = String(options.projectId || 'default');
  const tabId = String(options.tabId || 'tab');
  const now = options.now ?? Date.now;
  const staleAfterMs = Math.max(1000, options.staleAfterMs ?? 15000);
  const channelName = MULTITAB_CHANNEL_PREFIX + projectId;
  const lockName = 'schemarick:project-lock:' + projectId;

  let mode: TabEditMode = 'read-only';
  let reason = 'Not yet coordinated.';
  let claimedAt = 0;
  let mergeRequested = false;
  let channel: BroadcastChannelLike | null = null;
  let releaseLock: (() => void) | null = null;
  let started = false;
  const peers = new Map<string, number>();

  const notify = (): void => {
    try { options.onModeChange?.(mode, reason); } catch (caught) { reportCaughtError('studio-persistence-multitab', caught); /* listener errors never break coordination */ }
  };

  const setMode = (next: TabEditMode, why: string): TabEditMode => {
    const changed = next !== mode || why !== reason;
    mode = next;
    reason = why;
    if (changed) notify();
    return mode;
  };

  const blockedMode = (why: string): TabEditMode => setMode(mergeRequested ? 'merge' : 'read-only', why);

  const post = (type: ClaimMessage['type']): void => {
    try { channel?.postMessage({ type, projectId, tabId, claimedAt: type === RELEASE ? 0 : claimedAt } satisfies ClaimMessage); } catch (caught) { reportCaughtError('studio-persistence-multitab', caught); /* channel closed */ }
  };

  const prunePeers = (): void => {
    const cutoff = now() - staleAfterMs;
    for (const [id, at] of peers) if (at < cutoff) peers.delete(id);
  };

  const evaluateContention = (): void => {
    prunePeers();
    if (mode !== 'editing') return;
    for (const [id, at] of peers) {
      if (id === tabId) continue;
      const incomingWins = at < claimedAt || (at === claimedAt && id < tabId);
      if (incomingWins) {
        blockedMode(`Another tab (${id}) is already editing this project.`);
        return;
      }
    }
  };

  const receive = (message: unknown): void => {
    if (!message || typeof message !== 'object') return;
    const msg = message as Partial<ClaimMessage>;
    if (msg.projectId !== projectId || typeof msg.tabId !== 'string' || msg.tabId === tabId) return;
    if (msg.type === RELEASE) {
      peers.delete(msg.tabId);
      return;
    }
    if (msg.type === HELLO) {
      if (mode === 'editing') post(CLAIM);
      return;
    }
    if (msg.type === CLAIM && typeof msg.claimedAt === 'number') {
      peers.set(msg.tabId, msg.claimedAt);
      evaluateContention();
    }
  };

  const openChannel = (): void => {
    if (channel || !options.channelFactory) return;
    try {
      channel = options.channelFactory(channelName);
      if (channel) channel.onmessage = (event) => receive(event.data);
    } catch {
      channel = null;
    }
  };

  const acquireViaChannel = (): TabEditMode => {
    openChannel();
    prunePeers();
    if (peers.size > 0) return blockedMode(`Another tab (${[...peers.keys()][0]}) is already editing this project.`);
    claimedAt = now();
    post(CLAIM);
    return setMode('editing', 'This tab is the only editor of this project.');
  };

  const tryAcquire = async (): Promise<TabEditMode> => {
    if (mode === 'editing') return mode;
    const locks = options.locks;
    if (!locks) return acquireViaChannel();
    return new Promise<TabEditMode>((resolve) => {
      let settled = false;
      const settle = (value: TabEditMode): void => {
        if (!settled) { settled = true; resolve(value); }
      };
      try {
        void locks
          .request(lockName, { ifAvailable: true }, async (lock) => {
            if (!lock) {
              settle(blockedMode('Another tab holds the project lock.'));
              return;
            }
            claimedAt = now();
            post(CLAIM);
            settle(setMode('editing', 'This tab holds the project edit lock.'));
            await new Promise<void>((release) => { releaseLock = release; });
            releaseLock = null;
            post(RELEASE);
          })
          .catch(() => settle(blockedMode('Project lock request failed.')));
      } catch {
        settle(blockedMode('Project lock request failed.'));
      }
    });
  };

  const start = async (): Promise<TabEditMode> => {
    if (!started) {
      started = true;
      openChannel();
      post(HELLO);
    }
    return mode === 'editing' ? mode : tryAcquire();
  };

  return {
    getMode: () => mode,
    getReason: () => reason,
    isPrimary: () => mode === 'editing',
    start,
    tryAcquire,
    async release(): Promise<void> {
      post(RELEASE);
      try { channel?.close(); } catch (caught) { reportCaughtError('studio-persistence-multitab', caught); /* already closed */ }
      channel = null;
      releaseLock?.();
      releaseLock = null;
      peers.clear();
      setMode('read-only', 'Released the project edit lock.');
    },
    requestMergeMode(): TabEditMode {
      mergeRequested = true;
      if (mode === 'editing') return mode;
      return setMode('merge', 'Local changes will be merged into the primary tab copy instead of overwriting it.');
    },
    receive,
    activePeers(): string[] {
      prunePeers();
      return [...peers.keys()].sort();
    }
  };
}
