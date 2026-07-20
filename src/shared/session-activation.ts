/**
 * Per-session opt-in activation for claude-mem.
 *
 * Default mode is "opt-in": a fresh Claude Code / Codex session starts DORMANT.
 * While dormant, every hook event no-ops — no context injection, no per-tool
 * observation, no end-of-session summarize — so a session that is isolated or
 * throwaway costs (almost) nothing. The user turns capture on for a session
 * with `/mem-on` (which calls `worker-service activation on`).
 *
 * Mode "always" restores the classic always-on behavior (auto-capture every
 * session). Selectable per-machine via CLAUDE_MEM_SESSION_ACTIVATION in
 * ~/.claude-mem/settings.json, or per-session via the env var of the same name.
 *
 * State lives under <DATA_DIR>/activation/:
 *   active/<sessionId>   -> presence = this session is activated
 *   cwd/<sha1(cwd)>      -> { sessionId, cwd, ts } pointer so `/mem-on` can
 *                            resolve "the session that just started in this cwd"
 *                            without the model needing to know its session id.
 *
 * All writes are best-effort: activation must never throw on the hook hot path.
 */

import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  readdirSync,
  statSync,
} from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';
import { DATA_DIR } from './paths.js';
import { loadFromFileOnce } from './hook-settings.js';

export type ActivationMode = 'opt-in' | 'always';

const ACTIVATION_DIR = join(DATA_DIR, 'activation');
const ACTIVE_DIR = join(ACTIVATION_DIR, 'active');
const CWD_DIR = join(ACTIVATION_DIR, 'cwd');

/** One line injected at SessionStart when a session is dormant (opt-in mode). */
export const DORMANT_HINT =
  '🧠 claude-mem is dormant this session (opt-in mode) — no capture or recall is running. ' +
  'Run `/mem-on` to activate memory for this session, or set ' +
  'CLAUDE_MEM_SESSION_ACTIVATION=always to restore automatic capture.';

/**
 * Resolve the activation mode. Env var wins (per-session escape hatch), then
 * the persisted setting, then the fork default of "opt-in".
 */
export function getActivationMode(): ActivationMode {
  let raw: string | undefined = process.env.CLAUDE_MEM_SESSION_ACTIVATION;
  if (!raw) {
    try {
      raw = loadFromFileOnce().CLAUDE_MEM_SESSION_ACTIVATION;
    } catch {
      raw = undefined;
    }
  }
  return (raw || 'opt-in').toLowerCase() === 'always' ? 'always' : 'opt-in';
}

function sanitize(id: string): string {
  return id.replace(/[^A-Za-z0-9_.-]/g, '_');
}

function cwdKey(cwd: string): string {
  return createHash('sha1').update(cwd || '').digest('hex').slice(0, 16);
}

function ensure(dir: string): void {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

/**
 * True when the hook machinery should run for this session:
 *   - always mode  -> always true
 *   - opt-in mode  -> only if this session has been activated
 */
export function isSessionActive(sessionId: string | undefined): boolean {
  if (getActivationMode() === 'always') return true;
  if (!sessionId) return false;
  try {
    return existsSync(join(ACTIVE_DIR, sanitize(sessionId)));
  } catch {
    return false;
  }
}

/**
 * Record which session most recently started in `cwd`, so a later `/mem-on`
 * run from the same directory can resolve the session id. Best-effort.
 */
export function recordPendingSession(sessionId: string | undefined, cwd: string): void {
  if (!sessionId) return;
  try {
    ensure(CWD_DIR);
    writeFileSync(
      join(CWD_DIR, cwdKey(cwd)),
      JSON.stringify({ sessionId, cwd, ts: Date.now() }),
    );
  } catch {
    /* best-effort */
  }
}

function resolveSessionId(cwd: string, explicit?: string): string | null {
  if (explicit) return explicit;
  try {
    const raw = readFileSync(join(CWD_DIR, cwdKey(cwd)), 'utf-8');
    const parsed = JSON.parse(raw) as { sessionId?: string };
    return parsed.sessionId || null;
  } catch {
    return null;
  }
}

/** Activate memory for the current session (resolved by cwd pointer). */
export function activateSession(cwd: string, explicit?: string): { sessionId: string | null } {
  const sessionId = resolveSessionId(cwd, explicit);
  if (!sessionId) return { sessionId: null };
  try {
    ensure(ACTIVE_DIR);
    writeFileSync(join(ACTIVE_DIR, sanitize(sessionId)), String(Date.now()));
  } catch {
    return { sessionId: null };
  }
  return { sessionId };
}

/** Deactivate memory for the current session. */
export function deactivateSession(cwd: string, explicit?: string): { sessionId: string | null } {
  const sessionId = resolveSessionId(cwd, explicit);
  if (!sessionId) return { sessionId: null };
  try {
    rmSync(join(ACTIVE_DIR, sanitize(sessionId)), { force: true });
  } catch {
    /* already gone */
  }
  return { sessionId };
}

/** Best-effort GC of activation markers older than maxAgeMs (default 7 days). */
export function gcActivation(maxAgeMs: number = 7 * 24 * 60 * 60 * 1000): void {
  const now = Date.now();
  for (const dir of [ACTIVE_DIR, CWD_DIR]) {
    try {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        try {
          if (now - statSync(p).mtimeMs > maxAgeMs) rmSync(p, { force: true });
        } catch {
          /* ignore per-file */
        }
      }
    } catch {
      /* dir may not exist yet */
    }
  }
}
