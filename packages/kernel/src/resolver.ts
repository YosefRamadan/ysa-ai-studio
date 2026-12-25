import { CircularDependencyError, DuplicateEngineError, MissingDependencyError } from './errors';
import type { EngineManifest } from './types';

/**
 * Resolves a deterministic boot order from explicit engine dependencies.
 *
 * Guarantees:
 *  - every required dependency appears before its dependant
 *  - present optional dependencies are ordered before their dependant
 *  - missing required dependencies, duplicate ids and cycles fail fast
 *  - the result is independent of registration order (roots are visited by sorted id)
 */
export function resolveEngineOrder(manifests: readonly EngineManifest[]): string[] {
  const byId = new Map<string, EngineManifest>();
  for (const manifest of manifests) {
    if (byId.has(manifest.id)) throw new DuplicateEngineError(manifest.id);
    byId.set(manifest.id, manifest);
  }

  const edges = new Map<string, string[]>();
  for (const manifest of manifests) {
    const required = manifest.dependencies ?? [];
    for (const dependency of required) {
      if (!byId.has(dependency)) throw new MissingDependencyError(manifest.id, dependency);
    }
    const optional = (manifest.optionalDependencies ?? []).filter((id) => byId.has(id));
    edges.set(manifest.id, [...required, ...optional]);
  }

  const order: string[] = [];
  const state = new Map<string, 'visiting' | 'visited'>();

  const visit = (id: string, path: string[]): void => {
    const current = state.get(id);
    if (current === 'visited') return;
    if (current === 'visiting') {
      const start = path.indexOf(id);
      throw new CircularDependencyError([...path.slice(start), id]);
    }
    state.set(id, 'visiting');
    path.push(id);
    for (const dependency of edges.get(id) ?? []) visit(dependency, path);
    path.pop();
    state.set(id, 'visited');
    order.push(id);
  };

  for (const id of [...byId.keys()].sort((a, b) => a.localeCompare(b))) visit(id, []);

  return order;
}
