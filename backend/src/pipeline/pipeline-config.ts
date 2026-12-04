import { STAGES } from '../seed-data/pipeline';

/**
 * Dec 4 sync (Edward): "I1 and I2" -- admin and principal -- change the CRM
 * stages themselves: each bucket's name (e.g. "Contact attempted" → "First
 * contact"), who is responsible (PC or PM), its response-time target, and the
 * default agenda for a first meeting. Stages keep their keys, so leads, tasks
 * and files filed under a stage stay where they are when it is renamed.
 */
export interface PipelineConfig {
  slaDays: Record<string, number>;
  stageNames: Record<string, string>;
  stageOwners: Record<string, 'PC' | 'PM'>;
  defaultAgenda: string;
}

export const DEFAULT_AGENDA = '5-minute introductions, then a walkthrough of the project and next steps.';
export const CONFIG_KEYS = { slaDays: 'pipeline.slaDays', stageNames: 'pipeline.stageNames', stageOwners: 'pipeline.stageOwners', defaultAgenda: 'pipeline.defaultAgenda' } as const;
const KEYS = new Set(STAGES.map((s) => s.key));
const parse = (v: string | null | undefined) => { try { const o = JSON.parse(v || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };

/** Only known stages; names trimmed to 40 characters; owners PC or PM; days 0–90 in half days. */
export function cleanConfig(input: Partial<Record<keyof PipelineConfig, unknown>>): Partial<PipelineConfig> {
  const out: Partial<PipelineConfig> = {};
  if (input.stageNames !== undefined) {
    const o: Record<string, string> = {};
    for (const [k, v] of Object.entries((input.stageNames as Record<string, unknown>) || {})) {
      const name = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      const base = STAGES.find((s) => s.key === k);
      if (KEYS.has(k) && name && name !== base?.name) o[k] = name;
    }
    const names = new Set<string>();
    for (const s of STAGES) {
      const n = (o[s.key] || s.name).toLowerCase();
      if (names.has(n)) throw new Error(`Two stages can’t both be called “${o[s.key] || s.name}”.`);
      names.add(n);
    }
    out.stageNames = o;
  }
  if (input.stageOwners !== undefined) {
    const o: Record<string, 'PC' | 'PM'> = {};
    for (const [k, v] of Object.entries((input.stageOwners as Record<string, unknown>) || {})) {
      const base = STAGES.find((s) => s.key === k);
      if (base && (v === 'PC' || v === 'PM') && v !== base.owner) o[k] = v;
    }
    out.stageOwners = o;
  }
  if (input.slaDays !== undefined) {
    const o: Record<string, number> = {};
    for (const [k, v] of Object.entries((input.slaDays as Record<string, unknown>) || {})) {
      const n = Math.round(Number(v) * 2) / 2;
      if (KEYS.has(k) && Number.isFinite(n) && n >= 0 && n <= 90) o[k] = n;
    }
    out.slaDays = o;
  }
  if (input.defaultAgenda !== undefined) out.defaultAgenda = String(input.defaultAgenda ?? '').trim().slice(0, 1000);
  return out;
}

export function readConfig(get: Record<string, string | null | undefined>): PipelineConfig {
  return {
    slaDays: parse(get[CONFIG_KEYS.slaDays]),
    stageNames: parse(get[CONFIG_KEYS.stageNames]),
    stageOwners: parse(get[CONFIG_KEYS.stageOwners]),
    defaultAgenda: (get[CONFIG_KEYS.defaultAgenda] || '').trim() || DEFAULT_AGENDA,
  };
}

/** The stage a task's "section:<name>" label points at -- by key, today's name, or the original name. */
export function stageOfSection(name: string, cfg?: Pick<PipelineConfig, 'stageNames'> | null) {
  const n = name.trim().toLowerCase();
  return STAGES.find((s) => s.key === n || s.name.toLowerCase() === n || (cfg?.stageNames?.[s.key] || '').toLowerCase() === n) || null;
}
