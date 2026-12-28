import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { expandAtImports, loadClaudeRulesForWorkspaces, saveTopicMemory } from '../src/core/index.js';
import {
  DSH_HOST_PROFILE,
  formatDshMemoryWarning,
  resolveDshDataDir,
} from '../src/host/constants.js';
import { resolveParentExecutionToken } from '../src/host/context.js';

function mkTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('DSH host-core adapter bindings', () => {
  it('resolves $DSH_HOME data dir with explicit & env precedence', () => {
    const root = mkTempDir('um-dsh-host-dir-');
    try {
      const fakeDshHome = path.join(root, 'dsh-home');
      const customDataDir = path.join(root, 'custom-data');
      const explicitDir = path.join(root, 'explicit-data');

      const fromDshHome = resolveDshDataDir({ DSH_HOME: fakeDshHome });
      assert.equal(fromDshHome, path.join(fakeDshHome, 'storages', 'unified-memory'));
      assert.ok(fs.existsSync(fromDshHome));

      const fromOverride = resolveDshDataDir({
        DSH_HOME: fakeDshHome,
        UNIFIED_MEMORY_DATA_DIR: customDataDir,
      });
      assert.equal(fromOverride, customDataDir);

      const fromExplicit = resolveDshDataDir(
        { DSH_HOME: fakeDshHome, UNIFIED_MEMORY_DATA_DIR: customDataDir },
        explicitDir,
      );
      assert.equal(fromExplicit, explicitDir);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('dedupes DSH native AGENTS.md & AGENTS.local.md with DeepSeek Harness label', () => {
    const root = mkTempDir('um-dsh-host-rules-');
    try {
      const fakeClaude = path.join(root, '.claude');
      const ws = path.join(root, 'repo');
      fs.mkdirSync(fakeClaude, { recursive: true });
      fs.mkdirSync(ws, { recursive: true });
      fs.writeFileSync(path.join(ws, 'AGENTS.md'), 'NATIVE_AGENTS\n');
      fs.writeFileSync(path.join(ws, 'AGENTS.local.md'), 'NATIVE_AGENTS_LOCAL\n');
      fs.writeFileSync(path.join(ws, 'CLAUDE.md'), '@AGENTS.md\n@AGENTS.local.md\nPROJ_BODY\n');

      const loaded = loadClaudeRulesForWorkspaces([ws], {
        claudeConfigDir: fakeClaude,
        deduplicateNativeAgentsMd: true,
        ...DSH_HOST_PROFILE,
      });
      const body = loaded.workspaces[0].alwaysOn.map((r) => r.content).join('\n');
      assert.ok(body.includes('PROJ_BODY'));
      assert.ok(!body.includes('NATIVE_AGENTS'));
      assert.ok(!body.includes('NATIVE_AGENTS_LOCAL'));

      const exp = expandAtImports('@AGENTS.local.md\nBODY\n', path.join(ws, 'CLAUDE.md'), {
        workspaceRoots: [ws],
        ...DSH_HOST_PROFILE,
      });
      assert.ok(exp.content.includes('already natively loaded by DeepSeek Harness'));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('formats bilingual zh/en MEMORY.md budget warnings via formatDshMemoryWarning', () => {
    const root = mkTempDir('um-dsh-host-warn-');
    try {
      const memDir = path.join(root, 'memory');
      fs.mkdirSync(memDir, { recursive: true });
      const lines250 = Array.from({ length: 250 }, (_, i) => `- item ${i + 1}`).join('\n');
      fs.writeFileSync(path.join(memDir, 'MEMORY.md'), lines250 + '\n');

      const zhRes = saveTopicMemory(memDir, {
        name: 'budget-check',
        description: 'Check Chinese warning',
        type: 'project',
        body: 'Note',
        formatWarning: (w) => formatDshMemoryWarning(w, 'zh'),
      });
      assert.equal(zhRes.warnings.length, 1);
      assert.ok(zhRes.warnings[0].includes('已超出'));

      const enRes = saveTopicMemory(memDir, {
        filename: 'budget-check.md',
        name: 'budget-check',
        description: 'Check English warning',
        type: 'project',
        body: 'Note',
        formatWarning: (w) => formatDshMemoryWarning(w, 'en'),
      });
      assert.equal(enRes.warnings.length, 1);
      assert.ok(enRes.warnings[0].includes('exceeds'));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('resolves ToolExecution.parent across DSH 0.2.x symbol and 0.3.x/0.4.x ToolCallParent object shapes', () => {
    const token = Symbol('parent-exec-token');
    assert.equal(resolveParentExecutionToken(undefined), undefined);
    assert.equal(resolveParentExecutionToken(null), undefined);
    assert.equal(resolveParentExecutionToken('not-a-token'), undefined);
    assert.equal(resolveParentExecutionToken({ token: 'not-a-symbol' }), undefined);

    // DSH 0.2.0..0.2.2: raw ToolExecutionToken symbol
    assert.equal(resolveParentExecutionToken(token), token);

    // DSH 0.2.3-alpha.3+ / 0.3.x / 0.4.x: ToolCallParent { token, host }
    assert.equal(resolveParentExecutionToken({ token, host: undefined }), token);
    assert.equal(
      resolveParentExecutionToken({ token, host: { id: 'ssh-dev', cwd: '/srv/app' } }),
      token,
    );
  });
});
