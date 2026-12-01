import { PlatformRegistry } from '../core/registry';
import { SteamPlatformAdapter } from './platforms/steam';
import { VkPlatformAdapter } from './platforms/vk';

let initialized = false;

/**
 * Registers all built-in target platform adapters.
 * Add new platforms here to make them available across parser, queue, and UI.
 */
export function registerBuiltInPlatforms(): void {
  if (initialized) return;
  PlatformRegistry.register(SteamPlatformAdapter);
  PlatformRegistry.register(VkPlatformAdapter);
  initialized = true;
}
