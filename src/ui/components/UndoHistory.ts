export interface UndoState<T> {
  past: T[];
  future: T[];
  pendingBaseline: T | null;
}

export class UndoHistoryManager<T> {
  private past: T[] = [];
  private future: T[] = [];
  private pendingBaseline: T | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly maxDepth: number;
  private readonly debounceMs: number;
  private readonly clone: (val: T) => T;
  private readonly equals: (a: T, b: T) => boolean;

  constructor(options: {
    maxDepth?: number;
    debounceMs?: number;
    clone?: (val: T) => T;
    equals?: (a: T, b: T) => boolean;
  } = {}) {
    this.maxDepth = options.maxDepth ?? 60;
    this.debounceMs = options.debounceMs ?? 600;
    this.clone = options.clone ?? ((v) => structuredClone(v));
    this.equals = options.equals ?? ((a, b) => JSON.stringify(a) === JSON.stringify(b));
  }

  get canUndo(): boolean {
    return this.past.length > 0 || this.pendingBaseline !== null;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get hasPendingEdit(): boolean {
    return this.pendingBaseline !== null;
  }

  get depth(): number {
    return this.past.length + (this.pendingBaseline !== null ? 1 : 0);
  }

  /** Capture a pre-drag snapshot on pointerdown / focus without pushing yet. */
  beginBatch(current: T): void {
    this.clearTimer();
    if (this.pendingBaseline === null) {
      this.pendingBaseline = this.clone(current);
    }
  }

  /** Commit a drag/batch on pointerup if the state actually changed. */
  commitBatch(current: T): void {
    this.clearTimer();
    if (this.pendingBaseline === null) return;
    const base = this.pendingBaseline;
    this.pendingBaseline = null;
    if (!this.equals(base, current)) {
      this.pushPast(base);
      this.future = [];
    }
  }

  /** Record a discrete instant change (add/delete bucket, switch preset, etc.). */
  recordDiscrete(before: T, after: T): void {
    this.flushPending(before);
    if (this.equals(before, after)) return;
    this.pushPast(this.clone(before));
    this.future = [];
  }

  /**
   * Record a rapid typing/slider edit with 600ms debounce.
   * Immediately sets pendingBaseline so Undo activates during the debounce window!
   */
  recordDebounced(before: T, onFlush?: () => void): void {
    if (this.pendingBaseline === null) {
      this.pendingBaseline = this.clone(before);
      this.future = [];
    }
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.pendingBaseline !== null) {
        this.pushPast(this.pendingBaseline);
        this.pendingBaseline = null;
        this.future = [];
        onFlush?.();
      }
    }, this.debounceMs);
  }

  undo(current: T): T | null {
    this.clearTimer();
    if (this.pendingBaseline !== null) {
      const target = this.pendingBaseline;
      this.pendingBaseline = null;
      this.future.push(this.clone(current));
      return this.clone(target);
    }
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(this.clone(current));
    return this.clone(prev);
  }

  redo(current: T): T | null {
    this.clearTimer();
    if (this.pendingBaseline !== null) {
      this.pushPast(this.pendingBaseline);
      this.pendingBaseline = null;
    }
    const next = this.future.pop();
    if (next === undefined) return null;
    this.pushPast(this.clone(current));
    return this.clone(next);
  }

  reset(): void {
    this.clearTimer();
    this.past = [];
    this.future = [];
    this.pendingBaseline = null;
  }

  private flushPending(current: T): void {
    this.clearTimer();
    if (this.pendingBaseline !== null) {
      const base = this.pendingBaseline;
      this.pendingBaseline = null;
      if (!this.equals(base, current)) {
        this.pushPast(base);
        this.future = [];
      }
    }
  }

  private pushPast(item: T): void {
    this.past.push(item);
    if (this.past.length > this.maxDepth) {
      this.past.shift();
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
