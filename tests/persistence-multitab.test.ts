import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMultiTabCoordinator,
  type BroadcastChannelLike,
  type TabEditMode,
  type WebLocksLike
} from '../src/studio/persistence-multitab.ts';

class FakeBus {
  private channels = new Map<string, Set<FakeChannel>>();

  factory = (name: string): BroadcastChannelLike => new FakeChannel(this, name);

  join(name: string, channel: FakeChannel): void {
    const set = this.channels.get(name) ?? new Set<FakeChannel>();
    set.add(channel);
    this.channels.set(name, set);
  }

  leave(name: string, channel: FakeChannel): void {
    this.channels.get(name)?.delete(channel);
  }

  deliver(name: string, sender: FakeChannel, message: unknown): void {
    for (const channel of [...(this.channels.get(name) ?? [])]) {
      if (channel === sender) continue;
      channel.onmessage?.({ data: structuredClone(message) });
    }
  }
}

class FakeChannel implements BroadcastChannelLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  private bus: FakeBus;
  private name: string;
  constructor(bus: FakeBus, name: string) {
    this.bus = bus;
    this.name = name;
    bus.join(name, this);
  }
  postMessage(message: unknown): void {
    this.bus.deliver(this.name, this, message);
  }
  close(): void {
    this.bus.leave(this.name, this);
  }
}

function createFakeLocks(): WebLocksLike & { held: Map<string, symbol> } {
  const held = new Map<string, symbol>();
  return {
    held,
    request(name, options, callback) {
      const current = held.get(name);
      if (current) return Promise.resolve(callback(null));
      const token = Symbol(name);
      held.set(name, token);
      return Promise.resolve(callback(token)).finally(() => {
        if (held.get(name) === token) held.delete(name);
      });
    }
  } as WebLocksLike & { held: Map<string, symbol> };
}

test('Web Locks: the second tab goes read-only (or merge), then takes over after release', async () => {
  const locks = createFakeLocks();
  const eventsA: TabEditMode[] = [];
  const eventsB: Array<{ mode: TabEditMode; reason: string }> = [];
  const a = createMultiTabCoordinator({ projectId: 'board-1', tabId: 'tab-a', locks, onModeChange: (m) => eventsA.push(m) });
  const b = createMultiTabCoordinator({
    projectId: 'board-1',
    tabId: 'tab-b',
    locks,
    onModeChange: (mode, reason) => eventsB.push({ mode, reason })
  });

  assert.equal(await a.start(), 'editing');
  assert.equal(a.isPrimary(), true);
  assert.equal(await b.start(), 'read-only');
  assert.match(b.getReason(), /lock/i);
  assert.equal(b.isPrimary(), false);
  assert.equal(eventsB.at(-1)?.mode, 'read-only');

  assert.equal(b.requestMergeMode(), 'merge');
  assert.match(b.getReason(), /merge/i);

  await a.release();
  await new Promise((resolve) => setImmediate(resolve)); // let the lock release settle without a wall-clock sleep
  assert.equal(await b.tryAcquire(), 'editing');
  assert.equal(b.isPrimary(), true);
  assert.deepEqual(eventsA, ['editing', 'read-only']);
  await b.release();
});

test('BroadcastChannel fallback: a live claim blocks the second tab and releases cleanly', async () => {
  const bus = new FakeBus();
  const a = createMultiTabCoordinator({ projectId: 'board-2', tabId: 'tab-a', channelFactory: bus.factory });
  const b = createMultiTabCoordinator({ projectId: 'board-2', tabId: 'tab-b', channelFactory: bus.factory });

  assert.equal(await a.start(), 'editing');
  assert.equal(await b.start(), 'read-only');
  assert.deepEqual(b.activePeers(), ['tab-a']);
  assert.match(b.getReason(), /tab-a/);

  await a.release();
  assert.deepEqual(b.activePeers(), []);
  assert.equal(await b.start(), 'editing');
  await b.release();
});

test('simultaneous claims break ties deterministically by claimedAt then tab id', () => {
  const received: Array<{ mode: TabEditMode; reason: string }> = [];
  const tabA = createMultiTabCoordinator({ projectId: 'board-3', tabId: 'tab-a', now: () => 1000, onModeChange: (mode, reason) => received.push({ mode, reason }) });
  const tabB = createMultiTabCoordinator({ projectId: 'board-3', tabId: 'tab-b', now: () => 1000 });

  // Both believe they are editing (race before messages crossed).
  return Promise.all([tabA.tryAcquire(), tabB.tryAcquire()]).then(() => {
    // Same timestamp: the lexicographically smaller tab id wins.
    tabA.receive({ type: 'schemarick:project-claim', projectId: 'board-3', tabId: 'tab-b', claimedAt: 1000 });
    tabB.receive({ type: 'schemarick:project-claim', projectId: 'board-3', tabId: 'tab-a', claimedAt: 1000 });
    assert.equal(tabA.getMode(), 'editing');
    assert.equal(tabB.getMode(), 'read-only');
    // A newer claim always wins over an older one.
    tabA.receive({ type: 'schemarick:project-claim', projectId: 'board-3', tabId: 'tab-c', claimedAt: 500 });
    assert.equal(tabA.getMode(), 'read-only');
    assert.ok(received.length > 0);
  });
});

test('stale claims from a crashed tab expire instead of locking the project forever', async () => {
  const bus = new FakeBus();
  let clock = 10_000;
  const now = () => clock;
  const a = createMultiTabCoordinator({ projectId: 'board-4', tabId: 'tab-a', channelFactory: bus.factory, now, staleAfterMs: 1000 });
  assert.equal(await a.start(), 'editing');
  clock += 5000; // tab A "crashed" without releasing
  const b = createMultiTabCoordinator({ projectId: 'board-4', tabId: 'tab-b', channelFactory: bus.factory, now, staleAfterMs: 1000 });
  assert.equal(await b.start(), 'editing');
  assert.deepEqual(b.activePeers(), []);
  await a.release();
  await b.release();
});

test('a release message lets the waiting tab acquire without reloading', async () => {
  const bus = new FakeBus();
  const a = createMultiTabCoordinator({ projectId: 'board-5', tabId: 'tab-a', channelFactory: bus.factory });
  const b = createMultiTabCoordinator({ projectId: 'board-5', tabId: 'tab-b', channelFactory: bus.factory });
  assert.equal(await a.start(), 'editing');
  assert.equal(await b.start(), 'read-only');
  await a.release();
  assert.equal(await b.tryAcquire(), 'editing');
  await b.release();
});
