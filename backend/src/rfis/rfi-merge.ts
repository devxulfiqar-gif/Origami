import type { RfiEntity } from '../database/entities';

type MergeRec = Pick<RfiEntity, 'number' | 'subject' | 'question' | 'suggestion' | 'attachments' | 'drawings' | 'cc' | 'notes'>;

/**
 * Nov 28 deck (slide 31): merge duplicate RFIs like tasks. The kept RFI takes the others'
 * questions (each under its number), suggestions, attachments, drawings, copies and notes,
 * without doubling anything up. The others are voided as "Merged into RFI-…" by the caller.
 */
export function mergeRfiInto<T extends MergeRec>(keep: T, others: MergeRec[]): T {
  const out = { ...keep };
  const block = (o: MergeRec, text?: string | null) => (text && text.trim() ? `— From ${o.number}${o.subject ? `: ${o.subject}` : ''}\n${text.trim()}` : '');
  const q = others.map((o) => block(o, o.question)).filter(Boolean);
  if (q.length) out.question = [keep.question?.trim(), ...q].filter(Boolean).join('\n\n');
  const s = others.map((o) => block(o, o.suggestion)).filter(Boolean);
  if (s.length) out.suggestion = [keep.suggestion?.trim(), ...s].filter(Boolean).join('\n\n');
  const atts = [...(keep.attachments || [])];
  for (const o of others) for (const a of o.attachments || []) if (!atts.some((x: any) => x.id === (a as any).id)) atts.push(a);
  out.attachments = atts.length ? atts : keep.attachments;
  const drw = [...(keep.drawings || [])];
  for (const o of others) for (const d of o.drawings || []) if (!drw.some((x) => x.fileId === d.fileId && (x.markupId || '') === (d.markupId || '') && (x.page || 0) === (d.page || 0))) drw.push(d);
  out.drawings = drw.length ? drw : keep.drawings;
  const cc = [...(keep.cc || [])];
  const key = (c: { name?: string; email?: string }) => (c.email || c.name || '').trim().toLowerCase();
  for (const o of others) for (const c of o.cc || []) if (key(c) && !cc.some((x) => key(x) === key(c))) cc.push(c);
  out.cc = cc.length ? cc : keep.cc;
  const notes = [...(keep.notes || [])];
  for (const o of others) for (const n of o.notes || []) if (!notes.some((x) => x.id === n.id)) notes.push(n);
  out.notes = notes.length ? notes.sort((a, b) => a.at.localeCompare(b.at)) : keep.notes;
  return out;
}
