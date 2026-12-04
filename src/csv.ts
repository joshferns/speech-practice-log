import type { Session, Trial } from './types';

const COLUMNS = [
  'session_id', 'session_started', 'listener', 'tester', 'aids', 'ear', 'distance_m', 'room', 'noise_note',
  'voice', 'device_note', 'session_notes', 'order', 'word', 'target_sound', 'position', 'pair_word',
  'mark', 'heard_as', 'repeated', 'logged_at',
];

function cell(v: unknown): string {
  const s = v === undefined || v === null ? '' : String(v);
  // Quote when needed; prefix formula-like text so spreadsheets don't run it.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One row per logged word, with that session's conditions on every row. */
export function trialsCsv(sessions: Session[], trials: Trial[]): string {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const rows = trials
    .filter((t) => byId.has(t.sessionId))
    .sort((a, b) => byId.get(a.sessionId)!.startedAt.localeCompare(byId.get(b.sessionId)!.startedAt) || a.order - b.order)
    .map((t) => {
      const s = byId.get(t.sessionId)!;
      return [
        s.id, s.startedAt, s.listener, s.tester, s.aids, s.ear, s.distanceM, s.room, s.noiseNote,
        s.voice, s.deviceNote, s.notes, t.order + 1, t.wordSnapshot, t.targetSound, t.position, t.pairWord ?? '',
        t.result, t.heardAs, t.repeated ? 'yes' : 'no', t.at,
      ].map(cell).join(',');
    });
  return [COLUMNS.join(','), ...rows].join('\r\n') + '\r\n';
}
