/**
 * Dec 4 sync (Edward: "we had 10 windows, three sliding doors, one door — it
 * should be windows, quantity 10, good, a note and a photo, then add another
 * item"): a delivery now holds its items as lines. A delivery saved before
 * keeps its single items / quantity / condition as one line.
 */
export interface DeliveryLine { id?: string; item?: string; qty?: number | ''; condition?: string; notes?: string; photo?: { name?: string } | null }

export function deliveryLines(r: any): DeliveryLine[] {
  const lines: DeliveryLine[] = Array.isArray(r?.lines) ? r.lines.filter((l: any) => l && (String(l.item || '').trim() || (l.qty !== '' && l.qty != null) || l.condition || String(l.notes || '').trim() || l.photo)) : [];
  if (lines.length) return lines;
  if (String(r?.items || '').trim() || (r?.qty !== '' && r?.qty != null) || r?.condition) return [{ item: r.items || '', qty: r.qty ?? '', condition: r.condition || '', notes: '', photo: null }];
  return [];
}

/** One row per item line, with the delivery's supplier, ticket and receiver on each. */
export function deliveryRows(r: any) {
  const head = { supplier: r?.supplier || '', poRef: r?.poRef || '', receivedBy: r?.receivedBy || '', notes: r?.notes || '' };
  const lines = deliveryLines(r);
  if (!lines.length) return [{ ...head, items: '', qty: '' as number | '', condition: '', lineNotes: '', photo: r?.photo?.name || '' }];
  return lines.map((l, i) => ({ ...head, notes: i === 0 ? head.notes : '', items: l.item || '', qty: (l.qty ?? '') as number | '', condition: l.condition || '', lineNotes: l.notes || '', photo: l.photo?.name || (i === 0 ? r?.photo?.name || '' : '') }));
}
