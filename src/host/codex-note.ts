import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type CodexNoteTarget = 'off' | 'v1' | 'v2';

function requireDirectory(dir: string): void {
  // lstat rejects symlinks and junctions, including links back inside the store.
  if (!fs.lstatSync(dir).isDirectory()) {
    throw new Error(`Expected a real Codex directory, not a link or file: ${dir}`);
  }
}

/** Append a consolidation input only. Never create a missing generation or edit generated state. */
export function appendCodexNote(home: string, generation: 'v1' | 'v2', note: string) {
  if (generation !== 'v1' && generation !== 'v2') throw new Error('Invalid Codex note target');
  if (typeof note !== 'string' || !note.trim() || note.includes('\0')) {
    throw new Error('Expected a non-empty Codex note without NUL characters');
  }
  const body = note.trim() + '\n';
  if (Buffer.byteLength(body) > 8192) throw new Error('Codex note exceeds 8192 UTF-8 bytes');

  if (!path.isAbsolute(home)) throw new Error('CODEX_HOME must be absolute for note writes');
  requireDirectory(home);
  let dir = path.join(home, generation === 'v1' ? 'memories' : 'memories_v2');
  requireDirectory(dir);
  for (const part of ['extensions', 'ad_hoc', 'notes']) {
    dir = path.join(dir, part);
    try {
      fs.mkdirSync(dir, { mode: 0o700 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    requireDirectory(dir);
  }

  const timestamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
  const filename = `${timestamp}-dsh-${randomUUID()}.md`;
  fs.writeFileSync(path.join(dir, filename), body, { flag: 'wx', mode: 0o600 });
  return { generation, relativePath: `extensions/ad_hoc/notes/${filename}`, status: 'pending_consolidation' };
}
