/* Explicit lifecycle contract for background engines/workers (hardening 0043).
 *
 * Every long-lived engine (audio synth, WASM loader, IndexedDB worker, export
 * job, ...) exposes the same four hooks: mount, suspend, resume, dispose. The
 * controller serializes transitions so overlapping calls cannot interleave,
 * makes them idempotent, and the registry disposes in reverse registration
 * order while isolating failures from one engine.
 */
import { reportCaughtError } from './error-reporting.ts';
import { toStructuredError, type StructuredError } from './errors.ts';

export type LifecycleState = 'created' | 'mounted' | 'suspended' | 'resumed' | 'disposed';

export interface LifecycleHooks {
  mount?: () => void | Promise<void>;
  suspend?: () => void | Promise<void>;
  resume?: () => void | Promise<void>;
  dispose?: () => void | Promise<void>;
}

export interface LifecycleTransition {
  id: string;
  from: LifecycleState;
  to: LifecycleState;
}

export type LifecycleListener = (transition: LifecycleTransition) => void;

/** Serialized, idempotent state machine around one engine's hooks. */
export class LifecycleController {
  readonly id: string;
  private current: LifecycleState = 'created';
  private readonly hooks: LifecycleHooks;
  private readonly listeners = new Set<LifecycleListener>();
  private queue: Promise<void> = Promise.resolve();

  constructor(id: string, hooks: LifecycleHooks = {}) {
    if (!id) throw new Error('LifecycleController requires a non-empty id');
    this.id = id;
    this.hooks = hooks;
  }

  get state(): LifecycleState {
    return this.current;
  }

  get disposed(): boolean {
    return this.current === 'disposed';
  }

  subscribe(listener: LifecycleListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  mount(): Promise<void> {
    return this.enqueue(async () => {
      if (this.current === 'mounted' || this.current === 'resumed' || this.current === 'disposed') return;
      await this.transition('mounted', this.hooks.mount);
    });
  }

  suspend(): Promise<void> {
    return this.enqueue(async () => {
      if (this.current !== 'mounted' && this.current !== 'resumed') return;
      await this.transition('suspended', this.hooks.suspend);
    });
  }

  resume(): Promise<void> {
    return this.enqueue(async () => {
      if (this.current !== 'suspended') return;
      await this.transition('resumed', this.hooks.resume);
    });
  }

  dispose(): Promise<void> {
    return this.enqueue(async () => {
      if (this.current === 'disposed') return;
      await this.transition('disposed', this.hooks.dispose);
    });
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.queue.then(operation);
    // Keep the queue alive after a rejected hook so later transitions still run.
    this.queue = next.catch(() => {
      /* observed by the caller of the returned promise */
    });
    return next;
  }

  private async transition(to: LifecycleState, hook?: () => void | Promise<void>): Promise<void> {
    const from = this.current;
    this.current = to;
    this.emit({ id: this.id, from, to });
    if (hook) await hook();
  }

  private emit(transition: LifecycleTransition): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(transition);
      } catch (caught) { reportCaughtError('studio-lifecycle', caught); /* listeners must not break lifecycle transitions */ }
    }
  }
}

export interface LifecycleDisposeReport {
  disposed: string[];
  errors: StructuredError[];
}

/** Owns every background engine of the Studio and tears them down deterministically. */
export class LifecycleRegistry {
  private readonly controllers = new Map<string, LifecycleController>();
  private readonly order: string[] = [];

  register(controller: LifecycleController): LifecycleController {
    if (this.controllers.has(controller.id)) throw new Error(`Duplicate lifecycle id: ${controller.id}`);
    this.controllers.set(controller.id, controller);
    this.order.push(controller.id);
    return controller;
  }

  get(id: string): LifecycleController | undefined {
    return this.controllers.get(id);
  }

  ids(): string[] {
    return [...this.order];
  }

  states(): Record<string, LifecycleState> {
    const out: Record<string, LifecycleState> = {};
    for (const id of this.order) {
      const controller = this.controllers.get(id);
      if (controller) out[id] = controller.state;
    }
    return out;
  }

  async mountAll(): Promise<void> {
    for (const id of this.order) await this.controllers.get(id)?.mount();
  }

  async suspendAll(): Promise<void> {
    for (const id of this.order) await this.controllers.get(id)?.suspend();
  }

  async resumeAll(): Promise<void> {
    for (const id of this.order) await this.controllers.get(id)?.resume();
  }

  /** Dispose in reverse registration order; a failing engine never blocks the rest. */
  async disposeAll(): Promise<LifecycleDisposeReport> {
    const disposed: string[] = [];
    const errors: StructuredError[] = [];
    for (const id of [...this.order].reverse()) {
      const controller = this.controllers.get(id);
      if (!controller) continue;
      try {
        await controller.dispose();
        disposed.push(id);
      } catch (error) {
        errors.push(toStructuredError(error, { context: { lifecycleId: id } }));
      }
    }
    return { disposed, errors };
  }
}
