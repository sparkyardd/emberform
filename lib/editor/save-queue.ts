export type SaveOutcome<T> =
  | { status: "skipped"; version: number }
  | { status: "saved" | "superseded"; version: number; value: T };

/** Serializes writes and skips queued snapshots superseded before they start. */
export class LatestSaveQueue {
  private tail: Promise<void> = Promise.resolve();
  private version = 0;
  private pending = 0;

  get isBusy(): boolean {
    return this.pending > 0;
  }

  enqueue<T>(write: () => Promise<T>): {
    version: number;
    promise: Promise<SaveOutcome<T>>;
  } {
    const version = ++this.version;
    this.pending += 1;
    const promise = this.tail.then(async (): Promise<SaveOutcome<T>> => {
      if (version !== this.version) return { status: "skipped", version };
      const value = await write();
      return {
        status: version === this.version ? "saved" : "superseded",
        version,
        value,
      };
    }).finally(() => {
      this.pending -= 1;
    });

    this.tail = promise.then(() => undefined, () => undefined);
    return { version, promise };
  }

  invalidate(): void {
    this.version += 1;
  }

  isCurrent(version: number): boolean {
    return version === this.version;
  }
}
