type ResolvedCacheEntry<T> = {
  value: T;
  expiresAt: number;
};

type PendingCacheEntry<T> = {
  promise: Promise<T>;
};

export class TtlCache<T> {
  private readonly entries = new Map<string, ResolvedCacheEntry<T> | PendingCacheEntry<T>>();

  constructor(private readonly maxEntries = 100) {}

  getOrSet(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const existing = this.entries.get(key);
    if (existing && 'promise' in existing) {
      return existing.promise;
    }

    if (existing && 'expiresAt' in existing && existing.expiresAt > Date.now()) {
      return Promise.resolve(existing.value);
    }

    if (existing) {
      this.entries.delete(key);
    }

    const promise = loader()
      .then((value) => {
        const current = this.entries.get(key);
        if (!current || !('promise' in current) || current.promise !== promise) {
          return value;
        }

        this.entries.delete(key);
        this.evictExpiredOrOldest();
        this.entries.set(key, { value, expiresAt: Date.now() + ttlMs });
        return value;
      })
      .catch((error) => {
        const current = this.entries.get(key);
        if (current && 'promise' in current && current.promise === promise) {
          this.entries.delete(key);
        }
        throw error;
      });

    this.entries.set(key, { promise });
    return promise;
  }

  delete(key: string): boolean {
    return this.entries.delete(key);
  }

  deleteWhere(predicate: (key: string) => boolean): number {
    let removed = 0;
    for (const key of this.entries.keys()) {
      if (predicate(key)) {
        this.entries.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  has(key: string): boolean {
    const existing = this.entries.get(key);
    if (!existing) return false;
    if ('expiresAt' in existing) {
      return existing.expiresAt > Date.now();
    }
    return true;
  }

  size(): number {
    return this.entries.size;
  }

  clear() {
    this.entries.clear();
  }

  private evictExpiredOrOldest() {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if ('expiresAt' in entry && entry.expiresAt <= now) {
        this.entries.delete(key);
      }
    }

    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value as string | undefined;
      if (!oldestKey) {
        break;
      }
      this.entries.delete(oldestKey);
    }
  }
}
