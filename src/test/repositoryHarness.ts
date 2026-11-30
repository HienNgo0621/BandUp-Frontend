import { createHash } from 'node:crypto';
import { createSnapshotPersistence, SNAPSHOT_KEYS } from '../services/storage/snapshotPersistence';
import { createRepositoryFixture } from '../services/repositories/mockFixtures';
import { createMockRepositoryAccess, type RepositoryAccessFactory } from '../services/repositories/revisionAccess';
import type { DomainSnapshot } from '../services/domain/schema';

export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
export function repositoryHarness(fixture = createRepositoryFixture()) {
  const values = new Map<string, string>([[SNAPSHOT_KEYS.canonical, JSON.stringify(fixture)]]);
  let changed: ((key: string | null) => void) | undefined;
  const memory = { writes: 0, failWrite: false,
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, raw: string) { if (memory.failWrite) throw new Error('Synthetic storage failure'); memory.writes++; values.set(key, raw); },
    removeItem(key: string) { values.delete(key); },
  };
  const storage = createSnapshotPersistence({ storage: () => memory,
    digest: async (raw) => createHash('sha256').update(raw).digest('hex'),
    listen: (notify) => { changed = notify; return () => { changed = undefined; }; },
  });
  const createAccess: RepositoryAccessFactory = (resolvePrincipal) => createMockRepositoryAccess({ storage, resolvePrincipal, enableMutationWorkflows: true });
  return { fixture, memory, storage, createAccess,
    persisted: (): DomainSnapshot => JSON.parse(values.get(SNAPSHOT_KEYS.canonical)!),
    external: (next: DomainSnapshot) => { values.set(SNAPSHOT_KEYS.canonical, JSON.stringify(next)); changed?.(SNAPSHOT_KEYS.canonical); },
  };
}
