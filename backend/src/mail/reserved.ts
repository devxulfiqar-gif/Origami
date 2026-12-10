/**
 * Dec 10: addresses on domains reserved for examples and tests (RFC 2606/6761)
 * can never receive mail. Sending to them only brings "Address not found"
 * bounces back into the inbox (e.g. the seeded demo-client@origami.example).
 */
const RESERVED = /(^|\.)(example|test|invalid|localhost)$|^example\.(com|org|net)$/i;

export function isUndeliverable(address: string): boolean {
  const m = /@([^\s>@]+)>?\s*$/.exec(String(address || '').trim());
  if (!m) return false;
  return RESERVED.test(m[1].replace(/\.$/, ''));
}

/** Drops undeliverable addresses from a comma-separated list; '' when none are left. */
export function deliverableOnly(list: string | undefined): string {
  return String(list || '').split(',').map((a) => a.trim()).filter((a) => a && !isUndeliverable(a)).join(', ');
}
