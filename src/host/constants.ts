import os from 'node:os';
import path from 'node:path';
import {
  expandHome,
  resolvePluginDataDir,
  type HostRuleProfile,
  type MemoryIndexWarning,
  type ResolvedLocale,
} from '../core/index.js';
import { getMessages } from './i18n/index.js';

export const DSH_HOST_NAME = 'DeepSeek Harness';

export const DSH_NATIVE_RULE_FILENAMES: readonly string[] = [
  'AGENTS.md',
  'AGENTS.local.md',
] as const;

export const DSH_HOST_PROFILE: HostRuleProfile = Object.freeze({
  hostName: DSH_HOST_NAME,
  nativeRuleFilenames: DSH_NATIVE_RULE_FILENAMES,
});

/**
 * Resolves the persistent DSH plugin data directory for `config.json`, `sessions/`,
 * and `diagnostics.jsonl`.
 * Precedence:
 * 1. Explicit `explicitDataDir` argument (e.g. `dshHomePath('storages', 'unified-memory')`)
 * 2. `UNIFIED_MEMORY_DATA_DIR` env override
 * 3. `PLUGIN_DATA` env override (test compatibility)
 * 4. `$DSH_HOME/storages/unified-memory` (default `~/.dsh/storages/unified-memory`)
 * 5. Fallback `os.tmpdir()/unified-memory-dsh` if home dir is unwritable
 */
export function resolveDshDataDir(
  env: NodeJS.ProcessEnv = process.env,
  explicitDataDir?: string,
): string {
  const dshHome = env.DSH_HOME?.trim()
    ? expandHome(env.DSH_HOME.trim())
    : path.join(os.homedir(), '.dsh');

  return resolvePluginDataDir(env, {
    explicitDataDir,
    envVars: ['UNIFIED_MEMORY_DATA_DIR', 'PLUGIN_DATA'],
    defaultDir: path.join(dshHome, 'storages', 'unified-memory'),
    fallbackDirName: 'unified-memory-dsh',
  });
}

export function formatDshMemoryWarning(
  warning: MemoryIndexWarning,
  locale: ResolvedLocale,
): string {
  const msg = getMessages(locale);
  if (warning.code === 'index_exceeded') {
    return msg.memoryIndexExceededWarning(warning.totalLines, warning.totalKb);
  }
  return msg.memoryIndexApproachingWarning(warning.totalLines, warning.totalKb);
}
