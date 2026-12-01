import type { PlatformId, TargetPlatformAdapter } from './types';

/**
 * Central registry for target platforms (Steam, VK, and any future platforms).
 * Allows parser, queue, and workers to operate agnostically without hardcoded switches.
 */
class PlatformRegistryImpl {
  private readonly adapters = new Map<PlatformId, TargetPlatformAdapter>();

  register(adapter: TargetPlatformAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  get(id: PlatformId): TargetPlatformAdapter | undefined {
    return this.adapters.get(id);
  }

  getAll(): TargetPlatformAdapter[] {
    return Array.from(this.adapters.values());
  }

  ids(): PlatformId[] {
    return Array.from(this.adapters.keys());
  }
}

export const PlatformRegistry = new PlatformRegistryImpl();
