import { tradeLabel } from '../data/tradeCsi';
import { ButtonBar } from '../components/ButtonBar';
import { ContactEmail } from '../components/ContactEmail';

/** Text, Email and Call in a person's panel: one look (Nov 22). */
const contactPill = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.14)', background: 'var(--surface)', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' } as const;
import { TextClient } from '../components/TextClient';
import { CloseButton } from '../components/CloseButton';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pager } from '../components/Pager';
import { PeopleImport } from '../components/PeopleImport';
import { PeopleTable } from '../components/PeopleTable';
import { SortHeader, useSort } from '../components/SortHeader';
import { getTheme, useTheme } from '../theme';
import { toCsv } from '../data/csv';
import { SubContractorSummary } from '../components/Contractors';
import { LoginCard } from '../components/StaffAccessCards';
import { EmailLink, PhoneLink, quoCallHref } from '../components/ContactLinks';
import { SaveBar, useAutosave } from '../autosave';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../AppContext';
import { DuplicateWarning, SameAsReference } from '../components/ContactDuplicates';
import { ContactConnections } from '../components/ContactConnections';
import { ContactActivity } from '../components/ContactActivity';
import { askReason } from '../components/CompletionNote';
import { api } from '../api';
import { PersonProfileEditor } from '../components/PersonProfileEditor';
import { normalizeProfile, personDisplayName, missingFields, type PersonProfile } from '../data/personProfile';
import { BusinessCardPhotos, BusinessCardScan } from '../components/BusinessCardScan';
import { fillFromCard } from '../data/businessCard';
import {
  KIND_STYLE, TIER_STYLE, KIND_C, COMPANY_META, INTERNAL_LEVELS, initials, internalLevelOf, levelFromRole, type Person, type Comply,
  CONTACT_STATUS_HINT, CONTACT_STATUS_LABEL, contactStatusOf, type ContactStatus, type DupMatch,
  tierLabel, groupOf, THIRD_PARTY_KINDS,
} from '../data/people';
import { Skeleton } from '../components/Skeleton';
import { ConsultantFix } from '../components/ConsultantFix';
import { PeopleProjectFix } from '../components/PeopleProjectFix';
import { todayISO } from '../data/localDate';
import { CONSULTANT_DISCIPLINES, INTERNAL_ROLES, canonicalRole } from '../data/disciplines';

const BG = 'var(--font-display)';
// Internal people are split by level (Executive … Labor); everyone else by kind.
// Dec 10 (client email): two levels -- Internal / Client / Third Party first, then the level or kind inside it.
const GROUPS = ['All', 'Internal', 'Client', 'Third Party'] as const;
const SUBS: Record<string, readonly string[]> = { Internal: INTERNAL_LEVELS, 'Third Party': THIRD_PARTY_KINDS };
/**
 * Entries that are a firm (the name is the company, the person is the primary contact).
 * Consultants are people (Nov 10: adding one saved the firm as their name): first and last
 * name, with the firm as their company.
 */
const COMPANY_KINDS = ['Sub', 'Authority', 'Vendor'];
const isLevel = (k: string) => (INTERNAL_LEVELS as readonly string[]).includes(k);
const matchKind = (p: Person, k: string) => k === 'All' || (isLevel(k) ? internalLevelOf(p) === k : p.kind === k);
const kindLabel = (k: string) => (k === 'Sub' ? 'Subs' : k === 'Consultant' ? 'Consultants' : k === 'Vendor' ? 'Vendors' : k === 'Authority' ? 'Authorities' : k);
/** What the type badge says: the level for internal people, the kind for everyone else. */
const typeOf = (p: Person) => internalLevelOf(p) || p.kind;

interface NewPerson {
  name: string; kind: Person['kind']; role: string; company: string; contact: string;
  phone: string; email: string; tier: Person['tier']; projects: string[]; complyDate: string; complyRef: string;
  /** Internal people: their level; '' = worked out from the role. */
  internalLevel: string;
  /** From reading a business card: saves its photos with the contact. */
  businessCardToken?: string;
  /** A company's primary contact, as first and last name (composed into `contact`). */
  contactFirst?: string;
  contactLast?: string;
}
const BLANK: NewPerson = { name: '', kind: 'Consultant', role: '', company: '', contact: '', phone: '', email: '', tier: 'Consultant', projects: [], complyDate: '', complyRef: '', internalLevel: '' };
/** "Dana Whitfield" -> ["Dana", "Whitfield"]; the last word is the last name. */
const splitName = (full: string): [string, string] => {
  const w = String(full || '').trim().split(/\s+/).filter(Boolean);
  return w.length < 2 ? [w[0] || '', ''] : [w.slice(0, -1).join(' '), w[w.length - 1]];
};
const DISCIPLINE_LIST = [...CONSULTANT_DISCIPLINES];
const INTERNAL_ROLE_LIST = [...INTERNAL_ROLES];

/** What the directory stores for a person, composed from the form and the profile editor. */
function personPayload(np: NewPerson, profile: PersonProfile): Record<string, any> {
  const needsComply = ['Consultant', 'Sub', 'Vendor'].includes(np.kind);
  const payload: Record<string, any> = {
    name: np.name.trim(),
    // Nov 19: one name per internal role ("PM" is saved as Project Manager).
    role: (np.kind === 'Staff' ? canonicalRole(np.role) : np.role.trim()) || np.kind,
    company: np.company.trim() || np.name.trim(),
    contact: (np.contactFirst !== undefined || np.contactLast !== undefined ? [np.contactFirst, np.contactLast].map((x) => (x || '').trim()).filter(Boolean).join(' ') : np.contact.trim()) || undefined,
    kind: np.kind,
    internalLevel: np.kind === 'Staff' ? np.internalLevel : '',
    tier: np.tier,
    phone: np.phone.trim() || '—',
    email: np.email.trim() || '—',
    projects: [...np.projects],
    comply: needsComply && np.complyDate.trim() ? { label: 'Insurance', date: np.complyDate.trim(), ok: true, extra: np.complyRef.trim() || 'No reference on file' } : null,
    ...profile,
  };
  if (np.businessCardToken) payload.businessCardToken = np.businessCardToken;
  // The directory shows one name, composed from the parts the profile holds.
  const composed = personDisplayName(profile);
  if (composed) payload.name = composed;
  return payload;
}
const BLANK_PAYLOAD = personPayload(BLANK, normalizeProfile({}));

/** Pick from a set list (trades, disciplines, companies) -- typing is the exception, behind "Other…". */
function PickOrType({ value, options, onChange, placeholder, newLabel = 'Other…', label = (o: string) => o }: { value: string; options: string[]; onChange: (v: string) => void; placeholder?: string; newLabel?: string; label?: (o: string) => string }) {
  const listed = options.includes(value);
  const [typing, setTyping] = useState(!!value && !listed);
  const box: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 9, border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--panel)', fontSize: 13, fontFamily: 'inherit', color: 'var(--ink)', outline: 'none' };
  if (typing) return (
    <div style={{ display: 'flex', gap: 6 }}>
      <input autoFocus={!value} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} style={box} />
      {options.length > 0 && <button type="button" onClick={() => { setTyping(false); if (!options.includes(value)) onChange(''); }} title="Choose from the list" style={{ border: 0, background: 'transparent', color: 'var(--forest)', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>List</button>}
    </div>
  );
  return (
    <select value={listed ? value : ''} onChange={(e) => { if (e.target.value === '__new') { setTyping(true); onChange(''); } else onChange(e.target.value); }} style={box}>
      <option value="">Choose…</option>
      {options.map((o) => <option key={o} value={o}>{label(o)}</option>)}
      <option value="__new">{newLabel}</option>
    </select>
  );
}

function ComplyBadge({ comply, small }: { comply: Comply | null; small?: boolean }) {
  if (!comply) return <span style={{ fontSize: small ? 9.5 : 10.5, color: 'var(--muted)' }}>n/a</span>;
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: small ? '2px 7px' : '4px 9px', borderRadius: 999, background: comply.ok ? 'var(--c-d2ead3)' : '#F2DFD4', color: comply.ok ? 'var(--success-deep)' : '#8E2E0A', fontSize: small ? 9.5 : 10.5, fontWeight: 700, whiteSpace: 'nowrap' }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: comply.ok ? 'var(--success)' : '#B8410F' }} />
      {comply.date}
    </div>
  );
}

function ProjChips({ p, max }: { p: Person; max: number }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {p.projects.slice(0, max).map((pr) => (
        <span key={pr} style={{ fontSize: 10, fontWeight: 600, color: 'var(--body)', background: 'var(--mist)', border: '1px solid rgba(var(--rgb-forest), 0.08)', padding: '2px 7px', borderRadius: 6, whiteSpace: 'nowrap' }}>{pr}</span>
      ))}
      {p.projects.length > max && <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>+{p.projects.length - max}</span>}
    </div>
  );
}

export function People() {
  const navigate = useNavigate();
  const { toast, can } = useApp();
  const canManage = can('people', 'manage');
  const [people, setPeople] = useState<Person[]>([]);
  // False until the directory arrives, so the list shows placeholders rather than "No one matches".
  const [loaded, setLoaded] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [gf, setGf] = useState<string>('All');
  const [kf, setKf] = useState('All');
  // Dec 10: trade / discipline (the role) and company, for finding the right sub or consultant.
  const [rf, setRf] = useState('');
  const [cf, setCf] = useState('');
  const pickGroup = (g: string) => { setGf(g); setKf('All'); setRf(''); };
  const [pf, setPf] = useState('All projects');
  const [theme] = useTheme();
  const isNew = theme === 'coterie';
  // The New look opens on the list; Classic keeps its cards.
  const [view, setView] = useState<'cards' | 'table' | 'company'>(() => (getTheme() === 'coterie' ? 'table' : 'cards'));
  const [q, setQ] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  // Contact status: Active / Review / Expired ('' = everyone).
  const [sf, setSf] = useState<'' | ContactStatus>('');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [contactGroup, setContactGroup] = useState<'company' | 'project'>('company');
  const [projOpen, setProjOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // /people?open=<personId> (global search) opens that record once it has loaded.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const id = Number(searchParams.get('open'));
    if (!id || !people.some((x) => x.id === id)) return;
    setSelectedId(id);
    setSearchParams((p) => { p.delete('open'); return p; }, { replace: true });
  }, [searchParams, people, setSearchParams]);
  const [showNew, setShowNew] = useState(false);
  const [importing, setImporting] = useState(false);
  const [np, setNp] = useState<NewPerson>(BLANK);
  const swallow = useRef(false);

  useEffect(() => {
    const onDoc = () => { if (swallow.current) { swallow.current = false; return; } setProjOpen(false); };
    document.addEventListener('click', onDoc);
    return () => document.removeEventListener('click', onDoc);
  }, []);

  const reload = () => { api.people.list().then((r) => { if (Array.isArray(r)) setPeople(r as Person[]); }).catch(() => { }).finally(() => setLoaded(true)); };
  useEffect(() => { reload(); }, []);

  const all: Person[] = people;
  // The real projects (Nov 13): a new project can be picked before anyone is on it, and old names don't linger.
  const [realProjects, setRealProjects] = useState<string[]>([]);
  useEffect(() => { (api.projects.list() as Promise<any>).then((l) => setRealProjects((Array.isArray(l) ? l : l?.rows || []).map((p: any) => String(p.name)).filter(Boolean).sort((a: string, b: string) => a.localeCompare(b)))).catch(() => undefined); }, []);
  const projectNames: string[] = [...realProjects];
  all.forEach((p) => p.projects.forEach((pr) => { if (!projectNames.includes(pr)) projectNames.push(pr); }));

  const inGroup = (p: Person, g: string) => g === 'All' || groupOf(p) === g;
  let shown = all.filter((p) => inGroup(p, gf) && matchKind(p, kf));
  // The trade / discipline and company choices come from who's in the chosen category.
  const roleChoices = [...new Set(shown.map((p) => canonicalRole(p.role || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (rf) shown = shown.filter((p) => canonicalRole(p.role || '').trim() === rf);
  const companyChoices = [...new Set(shown.map((p) => (p.company || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (cf) shown = shown.filter((p) => (p.company || '').trim() === cf);
  if (pf !== 'All projects') shown = shown.filter((p) => p.projects.includes(pf));
  if (onlyAlerts) shown = shown.filter((p) => p.comply && !p.comply.ok);
  if (sf) shown = shown.filter((p) => contactStatusOf(p) === sf);
  const statusCount = (st: ContactStatus) => all.filter((p) => contactStatusOf(p) === st).length;
  const qn = q.trim().toLowerCase();
  if (qn) shown = shown.filter((p) => [p.name, p.role, p.company, p.email, p.contact, ...p.projects].some((v) => (v || '').toLowerCase().includes(qn)));
  const alertCount = all.filter((p) => p.comply && !p.comply.ok).length;
  const kindCount = (k: string) => all.filter((p) => inGroup(p, gf) && matchKind(p, k)).length;
  const groupCount = (g: string) => all.filter((p) => inGroup(p, g)).length;
  const pickedShown = shown.filter((p) => picked.has(p.id));
  // Cards and the table show 50 at a time with page numbers (the address book groups everyone).
  const [pg, setPg] = useState(1);
  const [pgSize, setPgSize] = useState(50);
  const pageKey = [gf, kf, rf, cf, pf, onlyAlerts, sf, qn, view, pgSize].join('|');
  useEffect(() => { setPg(1); }, [pageKey]);
  const pages = Math.max(1, Math.ceil(shown.length / pgSize));
  const onPage = <T,>(list: T[]) => list.slice((Math.min(pg, pages) - 1) * pgSize, Math.min(pg, pages) * pgSize);
  const togglePick = (id: number) => setPicked((s0) => { const n = new Set(s0); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const exportPicked = () => {
    const rows = [['Name', 'Type', 'Role', 'Company', 'Phone', 'Email', 'Projects', 'Since'],
      ...pickedShown.map((p) => [p.name, p.kind, p.role, p.company, p.phone, p.email, p.projects.join('; '), p.since])];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `people-${todayISO()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const stats = [
    { label: 'People & Companies', value: String(all.length), sub: projectNames.length + ' projects covered', color: 'var(--forest)' },
    { label: 'Internal Staff', value: String(all.filter((p) => p.kind === 'Staff').length), sub: 'Full access tier', color: 'var(--success)' },
    { label: 'Third Party', value: String(all.filter((p) => groupOf(p) === 'Third Party').length), sub: 'Subs, consultants, vendors · scoped to their projects', color: '#6B2FA0' },
    { label: 'Compliance Alerts', value: String(all.filter((p) => p.comply && !p.comply.ok).length), sub: 'Insurance expiring soon', color: '#B8410F' },
    { label: 'Needs Review', value: String(all.filter((p) => contactStatusOf(p) === 'review').length), sub: 'No activity in 12 months, or flagged', color: '#93520F' },
  ];

  // The dashboard strip, on every layout (Oct 20): the compliance and review tiles filter the list.
  const statsStrip = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
      {stats.map((st) => {
        const act = st.label === 'Compliance Alerts' ? () => setOnlyAlerts((v) => !v) : st.label === 'Needs Review' ? () => setSf(sf === 'review' ? '' : 'review') : undefined;
        const on = (st.label === 'Compliance Alerts' && onlyAlerts) || (st.label === 'Needs Review' && sf === 'review');
        return (
          <div key={st.label} onClick={act} role={act ? 'button' : undefined} tabIndex={act ? 0 : undefined} onKeyDown={(e) => { if (act && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); act(); } }}
            style={{ background: 'var(--surface)', borderRadius: 'var(--r-14)', border: on ? '1.5px solid ' + st.color : '1px solid rgba(var(--rgb-shade), 0.06)', padding: '15px 16px', cursor: act ? 'pointer' : 'default' }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.09em' }}>{st.label}</div>
            <div style={{ fontFamily: BG, fontSize: 23, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 7 }}>{st.value}</div>
            <div style={{ fontSize: 10.5, color: st.color, fontWeight: 600, marginTop: 4 }}>{st.sub}</div>
          </div>
        );
      })}
    </div>
  );
  // Who is out of compliance, under the list, so nobody has to go looking.
  const outOfCompliance = all.filter((p) => p.comply && !p.comply.ok);
  const compliancePanel = outOfCompliance.length > 0 && !onlyAlerts ? (
    <div style={{ background: 'var(--surface)', borderRadius: 'var(--r-14)', border: '1px solid #F2DFD4', borderLeft: '4px solid #B8410F', padding: '14px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#8E2E0A' }}>Out of compliance · {outOfCompliance.length}</div>
        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Insurance or licences expired or expiring soon</span>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={() => setOnlyAlerts(true)} style={{ border: 0, background: 'transparent', padding: 0, fontFamily: 'inherit', fontSize: 12, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>Show only these</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 6 }}>
        {outOfCompliance.map((p) => (
          <div key={p.id} onClick={() => setSelectedId(p.id)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setSelectedId(p.id); }}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 9, background: 'var(--panel)', cursor: 'pointer', minWidth: 0 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)', overflowWrap: 'anywhere' }}>{p.name}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)', overflowWrap: 'anywhere' }}>{[p.company, typeOf(p)].filter(Boolean).join(' · ')}</div>
            </div>
            <ComplyBadge comply={p.comply} small />
          </div>
        ))}
      </div>
    </div>
  ) : null;

  const sel = all.find((p) => p.id === selectedId) || null;
  // Moving someone to Review or Expired asks why; back to Active needs no reason.
  const setContactStatus = async (p: Person, st: ContactStatus) => {
    if (st === contactStatusOf(p)) return;
    let reason = '';
    if (st === 'expired') {
      // Expired needs a reason (Oct 27 backlog).
      const r = await askReason({ label: 'Why is this contact expired', heading: `Why is ${p.name} expired?`, why: 'A reason is needed, so anyone who finds this contact later knows why it is no longer current.', placeholder: 'e.g. Left Lono Builders in 2025; now at Kestrel Electric', button: 'Mark expired' });
      if (!r) return;
      reason = r;
    } else if (st === 'review') {
      const r = window.prompt(`Why should ${p.name} be reviewed? (optional)`, '');
      if (r === null) return;
      reason = r.trim();
    }
    try {
      const saved = await api.people.update(p.id, { contactStatus: st, contactStatusReason: reason }) as Person;
      setPeople((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...saved } : x)));
      toast(`${p.name} is now ${CONTACT_STATUS_LABEL[st]}`);
    } catch (e) { toast('⚠ ' + ((e as Error).message || 'Not saved')); }
  };
  const [profile, setProfile] = useState<PersonProfile>(() => normalizeProfile({}));
  // Trades come from Settings -> Subcontractor trades; companies from everyone already here.
  const [tradeNames, setTradeNames] = useState<string[]>([]);
  useEffect(() => {
    api.subcontractorTrades.list().then((r: any) => setTradeNames((Array.isArray(r) ? r : []).filter((t: any) => t.active !== false).map((t: any) => String(t.name || '')).filter(Boolean))).catch(() => undefined);
  }, []);

  /** The second level (Dec 10): levels or kinds inside the category, then trade / discipline and company. */
  const subFilters = (look: 'pp' | 'classic') => {
    const subs = (SUBS[gf] || []).filter((k) => kindCount(k) > 0 || kf === k);
    if (!subs.length && !roleChoices.length && !companyChoices.length) return null;
    const sel = { padding: '6px 10px', borderRadius: 999, border: '1px solid var(--border, rgba(0,0,0,0.12))', background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', fontSize: 12, maxWidth: 220 } as const;
    return (
      <div className={look === 'pp' ? 'pp-filters' : undefined} style={look === 'classic' ? { display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', width: '100%' } : { flexWrap: 'wrap' }} aria-label="Narrow down">
        {subs.length > 0 && ['All', ...subs].map((k) => (look === 'pp'
          ? <button type="button" key={k} className={'pp-chip' + (kf === k ? ' is-on' : '')} aria-pressed={kf === k} onClick={() => { setKf(k); setRf(''); }}>{k === 'All' ? `All ${gf === 'Internal' ? 'levels' : 'kinds'}` : kindLabel(k)} <small>{kindCount(k)}</small></button>
          : <span key={k}>{chip(k === 'All' ? `All ${gf === 'Internal' ? 'levels' : 'kinds'}` : `${kindLabel(k)} (${kindCount(k)})`, kf === k, () => { setKf(k); setRf(''); })}</span>))}
        {roleChoices.length > 1 && (
          <select aria-label={gf === 'Internal' ? 'Role' : 'Trade or discipline'} value={rf} onChange={(e) => { setRf(e.target.value); setCf(''); }} style={sel}>
            <option value="">{gf === 'Internal' ? 'Any role' : 'Any trade / discipline'}</option>
            {roleChoices.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        )}
        {companyChoices.length > 1 && (
          <select aria-label="Company" value={cf} onChange={(e) => setCf(e.target.value)} style={sel}>
            <option value="">Any company</option>
            {companyChoices.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
      </div>
    );
  };
  const chip = (label: string, active: boolean, onClick: () => void) => (
    <div key={label} onClick={onClick} style={{ padding: '6px 13px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: active ? 'var(--forest)' : 'var(--surface)', color: active ? 'white' : 'var(--muted)', border: '1px solid ' + (active ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.1)') }}>{label}</div>
  );

  // The person form saves itself: added to the directory once it has a name,
  // then only the changed fields, 3 seconds after typing stops.
  const [personSession, setPersonSession] = useState(0);
  const [personSaved, setPersonSaved] = useState<Record<string, any> | null>(null);
  const personIdRef = useRef<number | null>(null);
  const personDraft = useMemo(() => personPayload(np, profile), [np, profile]);
  const personNameOk = String(personDraft.name || '').trim().length > 1;
  // A new contact is checked against everyone already here (same name, email or phone; Expired ones
  // first) before it's added. "Same person" links the two; "Not a duplicate" adds it as is.
  const [dup, setDup] = useState<{ matches: DupMatch[]; decision: 'same' | 'not' | null; sameAs: number | null }>({ matches: [], decision: null, sameAs: null });
  const dupPending = personIdRef.current == null && dup.matches.length > 0 && !dup.decision;
  const dupKey = [personDraft.name, profile.firstName, profile.lastName, np.email, np.phone].join('|');
  useEffect(() => {
    if (!showNew || personIdRef.current != null) return;
    const q: Record<string, string> = {};
    if (profile.firstName || profile.lastName) { q.firstName = profile.firstName || ''; q.lastName = profile.lastName || ''; } else if (np.name.trim()) q.name = np.name.trim();
    if (np.email.trim()) q.email = np.email.trim();
    if (np.phone.trim()) q.phone = np.phone.trim();
    if (!Object.values(q).some((v) => v.trim())) { setDup({ matches: [], decision: null, sameAs: null }); return; }
    const t = setTimeout(() => {
      api.people.duplicates(q).then((m) => setDup((cur) => {
        const list = Array.isArray(m) ? m : [];
        // A decision stands while the same records keep matching.
        const same = list.length === cur.matches.length && list.every((x, i) => x.id === cur.matches[i]?.id);
        return same ? { ...cur, matches: list } : { matches: list, decision: null, sameAs: null };
      })).catch(() => undefined);
    }, 450);
    return () => clearTimeout(t);
  }, [dupKey, showNew]); // eslint-disable-line react-hooks/exhaustive-deps
  const personAuto = useAutosave<Record<string, any>>({
    draft: personDraft, saved: personSaved ?? BLANK_PAYLOAD, resetKey: 'person-' + personSession,
    // New staff go through the employee form (one record), so this form doesn't create them.
    enabled: showNew && personNameOk && !(np.kind === 'Staff' && personIdRef.current == null) && !dupPending, label: 'person',
    save: async (changes, { draft }) => {
      if (personIdRef.current == null) {
        const created: any = await api.people.create(dup.decision === 'same' && dup.sameAs ? { ...draft, sameAsId: dup.sameAs } : draft);
        personIdRef.current = created?.id ?? null;
        setEditingId(created?.id ?? null);
        reload();
        toast(`${draft.name} added to the People directory`);
        return { ...draft };
      }
      const id = personIdRef.current;
      await api.people.update(id, changes);
      setPeople((prev) => prev.map((x) => (x.id === id ? { ...x, ...changes } as Person : x)));
      return { ...draft };
    },
  });
  const startPersonForm = (form: NewPerson, prof: PersonProfile, id: number | null) => {
    setNp(form);
    setProfile(prof);
    setEditingId(id);
    personIdRef.current = id;
    setPersonSaved(id != null ? personPayload(form, prof) : null);
    setPersonSession((n) => n + 1);
    setDup({ matches: [], decision: null, sameAs: null });
    setShowNew(true);
  };
  const openNew = () => startPersonForm(BLANK, normalizeProfile({}), null);
  const openEdit = (p: Person) => {
    setSelectedId(null);
    // The person's own profile, not whatever the form held last -- saving used to overwrite it.
    const [contactFirst, contactLast] = splitName(p.contact || '');
    const prof = normalizeProfile(p as any);
    // Older records hold one name: split it so first and last can be edited.
    if (!COMPANY_KINDS.includes(p.kind) && !prof.firstName && !prof.lastName) [prof.firstName, prof.lastName] = splitName(p.name);
    startPersonForm({
      name: p.name, kind: p.kind, role: p.role, company: p.company, contact: p.contact || '', contactFirst, contactLast,
      phone: p.phone === '—' ? '' : p.phone, email: p.email === '—' ? '' : p.email, tier: p.tier,
      projects: [...p.projects], complyDate: p.comply?.date || '', complyRef: p.comply?.extra || '', internalLevel: p.internalLevel || '',
    }, prof, p.id);
  };
  const closePersonForm = () => {
    if (personNameOk && personAuto.dirty && !(np.kind === 'Staff' && personIdRef.current == null)) void personAuto.saveNow();
    setShowNew(false);
    setEditingId(null);
  };
  const del = (p: Person) => {
    if (!confirm(`Remove ${p.name} from People?`)) return;
    setPeople((prev) => prev.filter((x) => x.id !== p.id));
    setSelectedId(null);
    api.people.remove(p.id).then(() => reload()).catch(() => toast('⚠ Failed to delete'));
    toast(`${p.name} removed`);
  };

  const cardsView = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 10 }}>
      {onPage(shown).map((p) => {
        const ks = KIND_STYLE[p.kind];
        return (
          <div key={p.id} onClick={() => setSelectedId(p.id)} style={{ background: 'var(--surface)', borderRadius: 'var(--r-14)', border: '1px solid rgba(var(--rgb-shade), 0.06)', padding: 16, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 11 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11 }}>
              <div style={{ width: 38, height: 38, borderRadius: 999, background: ks.c, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700, color: 'white', flexShrink: 0 }}>{initials(p.name)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.3 }}>{p.name}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{p.role}</div>
                <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{p.company}</div>
              </div>
              <span style={{ fontSize: 9.5, fontWeight: 700, background: ks.bg, color: ks.c, padding: '3px 8px', borderRadius: 999, flexShrink: 0 }}>{typeOf(p)}</span>
            </div>
            <ProjChips p={p} max={3} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 10, borderTop: '1px solid rgba(var(--rgb-shade), 0.05)' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--body)' }}>{p.openTasks} open tasks</span>
              <ComplyBadge comply={p.comply} small />
            </div>
          </div>
        );
      })}
    </div>
  );

  // Name, role, company, type, contact, compliance and tier (Oct 20): projects are a filter, not a column.
  const cols = '1.4fr 1fr 1.1fr 92px 1.3fr 132px 84px';
  const { sorted: tableSorted, sort: tableSort, toggle: toggleTableSort } = useSort(shown, {
    name: (p) => p.name, role: (p) => p.role, company: (p) => p.company, kind: (p) => p.kind, contact: (p) => p.email || p.phone,
    comply: (p) => (p.comply ? (p.comply.ok ? 1 : 0) : null), tier: (p) => p.tier,
  }, null);
  const tableView = (
    <div style={{ background: 'var(--surface)', borderRadius: 'var(--r-14)', border: '1px solid rgba(var(--rgb-shade), 0.06)', overflowX: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 10, padding: '12px 18px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', minWidth: 860 }}>
        <SortHeader k="name" sort={tableSort} onSort={toggleTableSort}>Name</SortHeader><SortHeader k="role" sort={tableSort} onSort={toggleTableSort}>Role</SortHeader>
        <SortHeader k="company" sort={tableSort} onSort={toggleTableSort}>Company</SortHeader><SortHeader k="kind" sort={tableSort} onSort={toggleTableSort}>Type</SortHeader>
        <SortHeader k="contact" sort={tableSort} onSort={toggleTableSort}>Contact</SortHeader>
        <SortHeader k="comply" sort={tableSort} onSort={toggleTableSort}>Compliance</SortHeader><SortHeader k="tier" sort={tableSort} onSort={toggleTableSort}>Tier</SortHeader>
      </div>
      {onPage(tableSorted).map((p) => {
        const ks = KIND_STYLE[p.kind];
        const ts = TIER_STYLE[p.tier];
        return (
          <div key={p.id} onClick={() => setSelectedId(p.id)} style={{ display: 'grid', gridTemplateColumns: cols, gap: 10, alignItems: 'center', padding: '11px 18px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.04)', cursor: 'pointer', minWidth: 860 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div style={{ width: 30, height: 30, borderRadius: 999, background: ks.c, display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700, color: 'white', flexShrink: 0 }}>{initials(p.name)}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}{contactStatusOf(p) !== 'active' && <span title={p.contactStatusReason || CONTACT_STATUS_HINT[contactStatusOf(p)]} style={{ marginLeft: 6, fontSize: 9.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: contactStatusOf(p) === 'review' ? '#FBEFC9' : '#E6E3DE', color: contactStatusOf(p) === 'review' ? '#7A5A0B' : '#6B6660' }}>{CONTACT_STATUS_LABEL[contactStatusOf(p)]}</span>}</div>
              </div>
            </div>
            <span style={{ fontSize: 12, color: 'var(--body)', overflowWrap: 'anywhere' }}>{p.role || '—'}</span>
            <span style={{ fontSize: 12, color: 'var(--body)', overflowWrap: 'anywhere' }}>{p.company || '—'}</span>
            <span style={{ fontSize: 9.5, fontWeight: 700, background: ks.bg, color: ks.c, padding: '3px 8px', borderRadius: 999, textAlign: 'center' }}>{typeOf(p)}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink)' }}><PhoneLink phone={p.phone} /></div>
              <div style={{ fontSize: 10.5, color: 'var(--forest)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><EmailLink email={p.email} /></div>
            </div>
            <ComplyBadge comply={p.comply} small />
            <span style={{ fontSize: 9.5, fontWeight: 700, background: ts.bg, color: ts.c, padding: '3px 8px', borderRadius: 999, textAlign: 'center' }}>{tierLabel(p.tier)}</span>
          </div>
        );
      })}
    </div>
  );

  // Address book
  const groups: { key: string; sub: string; members: Person[] }[] = [];
  if (contactGroup === 'company') {
    const seen: Record<string, { key: string; sub: string; members: Person[] }> = {};
    shown.forEach((p) => {
      if (!seen[p.company]) { seen[p.company] = { key: p.company, sub: (COMPANY_META[p.company] || {}).trade || '', members: [] }; groups.push(seen[p.company]); }
      seen[p.company].members.push(p);
    });
  } else {
    const pn: string[] = [];
    shown.forEach((p) => p.projects.forEach((pr) => { if (!pn.includes(pr)) pn.push(pr); }));
    pn.forEach((pr) => groups.push({ key: pr, sub: 'Everyone with access to this project', members: shown.filter((p) => p.projects.includes(pr)) }));
  }
  const iconBtn = (title: string, path: string) => (
    <div key={title} title={title} style={{ width: 26, height: 26, borderRadius: 7, background: 'var(--mist)', display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0 }}>
      <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#173326" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
    </div>
  );
  const PH = 'M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z';
  const EM = 'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z M22 6l-10 7L2 6';
  const CP = 'M9 9h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1';

  const addressBook = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))', gap: 10, alignItems: 'start' }}>
        {groups.map((g) => {
          const cm = COMPANY_META[g.key] || null;
          return (
            <div key={g.key} style={{ background: 'var(--surface)', borderRadius: 'var(--r-14)', border: '1px solid rgba(var(--rgb-shade), 0.06)', overflow: 'hidden' }}>
              <div style={{ padding: '15px 18px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.05)', background: 'var(--panel)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: BG, fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em' }}>{g.key}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{g.sub}</div>
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', background: 'var(--sand)', padding: '3px 9px', borderRadius: 999, flexShrink: 0 }}>{g.members.length}{g.members.length === 1 ? ' contact' : ' contacts'}</span>
                </div>
                {contactGroup === 'company' && cm && cm.line && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 11 }}>
                    {([['Main line', cm.line], ['Billing', cm.billing], ['Address', cm.address]] as [string, string][]).map((r) => (
                      <div key={r[0]} style={{ gridColumn: r[0] === 'Address' ? '1 / -1' : 'auto' }}>
                        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{r[0]}</div>
                        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink)', marginTop: 1 }}>{r[1]}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ padding: '8px 10px' }}>
                {g.members.map((p) => (
                  <div key={p.id} onClick={() => setSelectedId(p.id)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 8px', borderRadius: 9, cursor: 'pointer' }}>
                    <div style={{ width: 30, height: 30, borderRadius: 999, background: KIND_C[p.kind], display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700, color: 'white', flexShrink: 0 }}>{initials(p.contact || p.name)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.contact || p.name}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.role}{contactGroup === 'project' ? ' · ' + p.company : ''}</div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink)' }}><PhoneLink phone={p.phone} /></div>
                      <div style={{ fontSize: 10, color: 'var(--muted)' }}><EmailLink email={p.email} /></div>
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>{iconBtn('Call', PH)}{iconBtn('Email', EM)}{iconBtn('Copy details', CP)}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ padding: '13px 16px', background: 'var(--mist)', border: '1px dashed rgba(var(--rgb-forest), 0.2)', borderRadius: 'var(--r-12)', fontSize: 12, color: 'var(--forest)', lineHeight: 1.55 }}>One address book, two ways to read it: by company for procurement and accounts, by project for day-to-day coordination. Every contact here is the same record as the People directory — edit it once.</div>
    </div>
  );

  const tierFor: Record<string, Person['tier']> = { Staff: 'Internal', Client: 'Client', Consultant: 'Consultant', Sub: 'Consultant', Authority: 'Consultant', Vendor: 'Consultant' };
  const isCompany = COMPANY_KINDS.includes(np.kind);
  const companyNames = [...new Set(all.map((p) => p.company).filter((c) => c && c !== '—'))].sort((a, b) => a.localeCompare(b));
  const needsComply = ['Consultant', 'Sub', 'Vendor'].includes(np.kind);
  const valid = np.name.trim().length > 1;
  const lbl = (t: string, hint?: string): ReactNode => (
    <div style={{ marginBottom: 5 }}>
      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{t}</span>
      {hint && <span style={{ fontSize: 10, color: '#A8B5AF', marginLeft: 6 }}>{hint}</span>}
    </div>
  );
  const textBox: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 9, border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--panel)', fontSize: 13, fontFamily: 'inherit', color: 'var(--ink)', outline: 'none' };
  const setPersonName = (patch: Partial<PersonProfile>) => {
    const next = { ...profile, ...patch };
    setProfile(next);
    setNp({ ...np, name: personDisplayName(next) });
  };
  const field = (label: string, key: keyof NewPerson, placeholder: string, hint?: string, span?: string) => (
    <div key={key} style={{ gridColumn: span || 'auto' }}>
      {lbl(label, hint)}
      <input value={np[key] as string} placeholder={placeholder} onChange={(e) => setNp({ ...np, [key]: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 9, border: '1px solid rgba(var(--rgb-shade), 0.12)', background: 'var(--panel)', fontSize: 13, fontFamily: 'inherit', color: 'var(--ink)', outline: 'none' }} />
    </div>
  );

  const newTop = (
    <>
      <div className="pp-head">
        <h2 className="pp-title">People</h2>
        <label className="pp-search">
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" strokeWidth={2} strokeLinecap="round" style={{ stroke: 'var(--muted)', flexShrink: 0 }}><circle cx={11} cy={11} r={7} /><path d="m20 20-3.5-3.5" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or role" aria-label="Search people" />
        </label>
        <div className="pp-views" style={{ display: 'flex', gap: 3, background: 'var(--surface)', border: '1px solid var(--border)', padding: 3, borderRadius: 999 }}>
          {([['table', 'List'], ['cards', 'Cards'], ['company', 'Address book']] as [typeof view, string][]).map((v) => (
            <div key={v[0]} onClick={() => setView(v[0])} style={{ padding: '7px 14px', borderRadius: 999, fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', background: view === v[0] ? 'var(--seg-on)' : 'transparent', color: view === v[0] ? 'var(--ink)' : 'var(--body)' }}>{v[1]}</div>
          ))}
        </div>
        {canManage && (
          <ButtonBar
            items={[
              { label: 'Mass text', onClick: () => navigate('/mass-texts') },
              { label: 'Import contacts', onClick: () => setImporting(true) },
            ]}
            primary={(
          <button type="button" className="pp-btn is-dark" onClick={openNew}>
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" strokeWidth={2.2} strokeLinecap="round" style={{ stroke: 'currentColor' }}><path d="M12 5v14M5 12h14" /></svg>
                Add member
              </button>
                )} />
        )}
      </div>
      {statsStrip}
      <div className="pp-filters">
        {GROUPS.map((g) => (
          <button type="button" key={g} className={'pp-chip' + (gf === g ? ' is-on' : '')} aria-pressed={gf === g} onClick={() => pickGroup(g)}>{g} <small>{groupCount(g)}</small></button>
        ))}
        {alertCount > 0 && (
          <button type="button" className={'pp-chip is-alert' + (onlyAlerts ? ' is-on' : '')} onClick={() => setOnlyAlerts((v) => !v)}>Compliance <small>{alertCount}</small></button>
        )}
        {(['review', 'expired'] as ContactStatus[]).filter((st) => statusCount(st) > 0 || sf === st).map((st) => (
          <button type="button" key={st} title={CONTACT_STATUS_HINT[st]} className={'pp-chip' + (sf === st ? ' is-on' : '')} onClick={() => setSf(sf === st ? '' : st)}>{CONTACT_STATUS_LABEL[st]} <small>{statusCount(st)}</small></button>
        ))}
        {sf === '' && statusCount('review') + statusCount('expired') > 0 && (
          <button type="button" className="pp-chip" title={CONTACT_STATUS_HINT.active} onClick={() => setSf('active')}>Active only <small>{statusCount('active')}</small></button>
        )}
        {sf === 'active' && <button type="button" className="pp-chip is-on" onClick={() => setSf('')}>Active only <small>{statusCount('active')}</small></button>}
        <span className="pp-spacer" />
        <div style={{ position: 'relative' }}>
          <button type="button" className={'pp-chip' + (pf !== 'All projects' ? ' is-on' : '')} onClick={(e) => { e.stopPropagation(); swallow.current = true; setProjOpen((o) => !o); }}>
            {pf}
            <svg width={10} height={6} viewBox="0 0 10 6" fill="none" style={{ stroke: 'currentColor', transform: projOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}><path d="M1 1l4 4 4-4" strokeWidth={1.6} strokeLinecap="round" /></svg>
          </button>
          {projOpen && (
            <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 60, minWidth: 200, background: 'var(--surface)', borderRadius: 18, border: '1px solid var(--border)', boxShadow: 'var(--shadow-pop)', padding: 6, maxHeight: 280, overflowY: 'auto' }}>
              {['All projects', ...projectNames].map((pr) => (
                <div key={pr} onClick={() => { setPf(pr); setProjOpen(false); }} style={{ padding: '9px 12px', borderRadius: 'var(--r-12)', fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: pf === pr ? 600 : 400, color: 'var(--ink)', background: pf === pr ? 'var(--yellow-soft)' : 'transparent' }}>{pr}</div>
              ))}
            </div>
          )}
        </div>
      </div>
      {subFilters('pp')}
      {view === 'company' && (
        <div style={{ display: 'flex', gap: 3, alignSelf: 'flex-start', background: 'var(--surface)', border: '1px solid var(--border)', padding: 3, borderRadius: 999 }}>
          {([['company', 'Group by company'], ['project', 'Group by project']] as [typeof contactGroup, string][]).map((m) => (
            <div key={m[0]} onClick={() => setContactGroup(m[0])} style={{ padding: '7px 14px', borderRadius: 999, fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', background: contactGroup === m[0] ? 'var(--seg-on)' : 'transparent', color: contactGroup === m[0] ? 'var(--ink)' : 'var(--body)' }}>{m[1]}</div>
          ))}
        </div>
      )}
      {(pickedShown.length > 0 || qn || onlyAlerts || sf || pf !== 'All projects') && (
        <div className="pp-select-bar">
          {pickedShown.length > 0
            ? <><span>{pickedShown.length} selected</span><span className="pp-link" onClick={exportPicked}>Export to spreadsheet</span><span className="pp-link" onClick={() => setPicked(new Set())}>Clear</span></>
            : <span>Showing {shown.length} of {all.length}</span>}
        </div>
      )}
      {importing && <PeopleImport onClose={() => setImporting(false)} onDone={() => reload()} />}
    </>
  );

  return (
    <div style={{ animation: 'fadeIn 0.3s ease', display: 'flex', flexDirection: 'column', gap: isNew ? 16 : 12 }}>
      {canManage && <ConsultantFix onDone={reload} />}
      {canManage && <PeopleProjectFix onDone={reload} />}
      {isNew ? newTop : <>
      {/* Stats */}
      {statsStrip}

      {/* View toggle + kind filter + project popover */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 3, background: 'var(--c-efede8)', padding: 3, borderRadius: 999 }}>
          {([['cards', 'Cards'], ['table', 'Table'], ['company', 'Address book']] as [typeof view, string][]).map((v) => (
            <div key={v[0]} onClick={() => setView(v[0])} style={{ padding: '6px 15px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: view === v[0] ? 'var(--seg-on)' : 'transparent', color: view === v[0] ? 'var(--ink)' : 'var(--muted)', boxShadow: view === v[0] ? '0 1px 3px rgba(0,0,0,0.08)' : 'none' }}>{v[1]}</div>
          ))}
        </div>
        {view === 'company' && (
          <div style={{ display: 'flex', gap: 3, background: 'var(--c-efede8)', padding: 3, borderRadius: 999 }}>
            {([['company', 'Group by company'], ['project', 'Group by project']] as [typeof contactGroup, string][]).map((m) => (
              <div key={m[0]} onClick={() => setContactGroup(m[0])} style={{ padding: '6px 13px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: contactGroup === m[0] ? 'var(--seg-on)' : 'transparent', color: contactGroup === m[0] ? 'var(--ink)' : 'var(--muted)', boxShadow: contactGroup === m[0] ? '0 1px 3px rgba(0,0,0,0.08)' : 'none' }}>{m[1]}</div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', width: '100%' }}>
          {GROUPS.map((g) => chip(`${g} (${groupCount(g)})`, gf === g, () => pickGroup(g)))}
          {(['active', 'review', 'expired'] as ContactStatus[]).filter((st) => st === 'active' || statusCount(st) > 0).map((st) => chip(`${CONTACT_STATUS_LABEL[st]} (${statusCount(st)})`, sf === st, () => setSf(sf === st ? '' : st)))}
          <div style={{ marginLeft: 'auto', position: 'relative' }}>
            <div onClick={(e) => { e.stopPropagation(); swallow.current = true; setProjOpen((o) => !o); }} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 13px', borderRadius: 999, cursor: 'pointer', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', color: pf === 'All projects' ? 'var(--muted)' : 'white', background: pf === 'All projects' ? 'var(--surface)' : 'var(--forest)', border: '1px solid rgba(var(--rgb-shade), 0.12)' }}>
              <span>{pf}</span>
              <svg width={10} height={6} viewBox="0 0 10 6" fill="none" style={{ transform: projOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}><path d="M1 1l4 4 4-4" stroke={pf === 'All projects' ? '#7E9B93' : 'white'} strokeWidth={1.6} strokeLinecap="round" /></svg>
            </div>
            {projOpen && (
              <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 60, minWidth: 190, background: 'var(--surface)', borderRadius: 'var(--r-12)', border: '1px solid rgba(var(--rgb-shade), 0.08)', boxShadow: '0 12px 30px rgba(var(--rgb-ink), 0.16)', padding: 5, maxHeight: 260, overflowY: 'auto' }}>
                {['All projects', ...projectNames].map((pr) => (
                  <div key={pr} onClick={() => { setPf(pr); setProjOpen(false); }} style={{ padding: '8px 11px', borderRadius: 8, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: pf === pr ? 700 : 500, color: pf === pr ? 'var(--forest)' : 'var(--body)', background: pf === pr ? 'var(--mint)' : 'transparent' }}>{pr}</div>
                ))}
              </div>
            )}
          </div>
        </div>
        {subFilters('classic')}
      </div>

      {/* Count + New */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Showing {shown.length} of {all.length} records{pf === 'All projects' ? '' : ' on ' + pf}</div>
        <span style={{ marginLeft: 'auto' }} />
        {importing && <PeopleImport onClose={() => setImporting(false)} onDone={() => reload()} />}
        {canManage && (
          <ButtonBar
            items={[
              { label: 'Mass text', onClick: () => navigate('/mass-texts') },
              { label: 'Import contacts', onClick: () => setImporting(true) },
            ]}
            primary={(
          <div onClick={openNew} style={{ marginLeft: canManage ? 0 : 'auto', display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 999, background: 'var(--forest)', color: 'white', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(var(--rgb-forest), 0.22)' }}>
                <span style={{ fontSize: 14, lineHeight: 1 }}>+</span> New person or company
              </div>
                )} />
        )}
      </div>

      </>}

      {!loaded ? <div className="sk-card"><Skeleton rows={8} label="Loading people…" /></div>
        : view === 'company' ? addressBook
        : view === 'table' ? (isNew
          ? <PeopleTable people={shown} picked={picked} onPick={togglePick} onOpen={(id) => setSelectedId(id)} page={Math.min(pg, pages)} size={pgSize}
              onPickAll={(on) => setPicked(on ? new Set(shown.map((p) => p.id)) : new Set())} />
          : tableView)
        : cardsView}
      {loaded && view !== 'company' && <Pager page={Math.min(pg, pages)} pages={pages} total={shown.length} size={pgSize} onPage={setPg} onSize={setPgSize} />}
      {compliancePanel}

      {/* Person drawer */}
      {sel && (
        <div className="side-overlay" onClick={() => setSelectedId(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.45)', zIndex: 90, display: 'flex', justifyContent: 'flex-end', animation: 'fadeIn 0.18s ease' }}>
          <div className="side-panel" onClick={(e) => e.stopPropagation()} style={{ width: 430, maxWidth: '92vw', height: '100%', background: 'var(--surface)', overflowY: 'auto', boxShadow: '-14px 0 46px rgba(var(--rgb-ink), 0.22)' }}>
            <div style={{ padding: '22px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', display: 'flex', alignItems: 'flex-start', gap: 13 }}>
              <div style={{ width: 48, height: 48, borderRadius: 999, background: KIND_STYLE[sel.kind].c, display: 'grid', placeItems: 'center', fontSize: 15, fontWeight: 700, color: 'white', flexShrink: 0 }}>{initials(sel.name)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: BG, fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em' }}>{sel.name}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{sel.role}</div>
                <div style={{ fontSize: 12, color: 'var(--body)', fontWeight: 600, marginTop: 1 }}>{sel.company}</div>
                {sel.contact && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Primary contact: {sel.contact}</div>}
              </div>
              <CloseButton onClick={() => setSelectedId(null)} />
            </div>
            <div style={{ padding: '14px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Status</span>
                <select value={contactStatusOf(sel)} disabled={!canManage} title={CONTACT_STATUS_HINT[contactStatusOf(sel)]} aria-label="Contact status"
                  onChange={(e) => setContactStatus(sel, e.target.value as ContactStatus)}
                  style={{ padding: '6px 10px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.14)', fontSize: 12.5, fontWeight: 700, fontFamily: 'inherit', background: contactStatusOf(sel) === 'review' ? '#FBEFC9' : contactStatusOf(sel) === 'expired' ? '#E6E3DE' : 'var(--mist)', color: 'var(--ink)' }}>
                  {(['active', 'review', 'expired'] as ContactStatus[]).map((st) => <option key={st} value={st}>{CONTACT_STATUS_LABEL[st]}</option>)}
                </select>
                {sel.lastActivityAt && <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Last activity {new Date(sel.lastActivityAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>}
              </div>
              {contactStatusOf(sel) !== 'active' && <div style={{ fontSize: 12, color: 'var(--body)' }}>{sel.contactStatusReason || CONTACT_STATUS_HINT[contactStatusOf(sel)]}{sel.contactStatusAt ? ` · since ${new Date(sel.contactStatusAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}</div>}
            </div>
            {/* Nov 22: Text, Email and Call together in one row, the same style; recent emails below. */}
            {((sel.phone && sel.phone !== '—') || (sel.email && sel.email !== '—')) && (
              <div style={{ padding: '12px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', display: 'grid', gap: 10 }}>
                <div role="group" aria-label="Contact" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {sel.phone && sel.phone !== '—' && <TextClient entityType="person" entityId={String(sel.id)} phone={sel.phone} clientName={sel.contact || sel.name} label="Text" />}
                  {sel.email && sel.email !== '—' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sel.email.trim()) && (
                    <button type="button" onClick={() => { const n = sel.contact || sel.name; navigate(`/mail?to=${encodeURIComponent(n ? `${n} <${sel.email.trim()}>` : sel.email.trim())}`); }} style={contactPill}>
                      <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>Email
                    </button>
                  )}
                  {sel.phone && sel.phone !== '—' && (
                    <a href={quoCallHref(sel.phone)} title="Call through Quo" style={{ ...contactPill, textDecoration: 'none' }}>
                      <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></svg>Call
                    </a>
                  )}
                </div>
                {sel.email && sel.email !== '—' && <ContactEmail email={sel.email} name={sel.contact || sel.name} hideButton />}
              </div>
            )}
            {!!(sel.businessCards?.front || sel.businessCards?.back) && (
              <div style={{ padding: '14px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: 8 }}>Business card</div>
                <BusinessCardPhotos personId={sel.id} cards={sel.businessCards} canManage={canManage}
                  onChanged={(p) => setPeople((prev) => prev.map((x) => (x.id === sel.id ? { ...x, businessCards: p?.businessCards } : x)))} />
              </div>
            )}
            <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              {([['Kind', sel.kind], ['Access tier', tierLabel(sel.tier)], ['Phone', sel.phone], ['Email', sel.email], ['Open tasks', String(sel.openTasks)], ['With us since', sel.since]] as [string, string][]).map((r) => (
                <div key={r[0]} style={{ padding: '11px 13px', background: 'var(--panel)', borderRadius: 10 }}>
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 3 }}>{r[0]}</div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)', wordBreak: 'break-word' }}>{r[0] === 'Phone' ? <PhoneLink phone={r[1]} /> : r[0] === 'Email' ? <EmailLink email={r[1]} /> : r[1]}</div>
                </div>
              ))}
            </div>
            <ContactActivity person={sel} canManage={canManage} onChanged={reload} />
            <ContactConnections person={sel} people={all} canManage={canManage && !sel.employeeId} onOpen={(id) => setSelectedId(id)}
              onSave={async (formerCompanies) => {
                try { const saved = await api.people.update(sel.id, { formerCompanies }) as Person; setPeople((prev) => prev.map((x) => (x.id === sel.id ? { ...x, ...saved } : x))); }
                catch (e) { toast('⚠ ' + ((e as Error).message || 'Not saved')); }
              }} />
            {!!sel.sameAsIds?.length && (
              <SameAsReference ids={sel.sameAsIds} people={all} canManage={canManage}
                onOpen={(id) => setSelectedId(id)}
                onUnlink={(id) => api.people.unlink(sel.id, id).then(() => { reload(); toast('Unlinked'); }).catch((e: Error) => toast('⚠ ' + (e.message || 'Not saved')))} />
            )}
            <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Projects ({sel.projects.length})</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {sel.projects.map((pr) => (
                  <div key={pr} onClick={() => { setSelectedId(null); navigate('/projects'); }} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 12px', background: 'var(--panel)', borderRadius: 9, cursor: 'pointer' }}>
                    <div style={{ width: 7, height: 7, borderRadius: 999, background: 'var(--forest)' }} />
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>{pr}</span>
                    <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 700, color: 'var(--forest)' }}>Open →</span>
                  </div>
                ))}
              </div>
            </div>
            {sel.comply && (
              <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Compliance</div>
                <div style={{ padding: '13px 15px', borderRadius: 11, background: sel.comply.ok ? 'var(--mist)' : '#F2DFD4' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: sel.comply.ok ? 'var(--success-deep)' : '#8E2E0A' }}>{sel.comply.label} · {sel.comply.date}</div>
                  <div style={{ fontSize: 11.5, color: sel.comply.ok ? 'var(--body)' : '#8E2E0A', marginTop: 4 }}>{sel.comply.extra}</div>
                </div>
              </div>
            )}
            {sel.contractorId && !sel.employeeId && (
              <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
                <SubContractorSummary contractorId={sel.contractorId} onOpen={() => { setSelectedId(null); navigate(`/manpower_con?contractor=${encodeURIComponent(sel.contractorId!)}`); }} />
              </div>
            )}
            <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.06)' }}>
              {sel.kind === 'Staff' || sel.employeeId ? (
                <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>Their login is managed on their employee record — <span onClick={() => { setSelectedId(null); navigate(sel.employeeId ? `/manpower_con?employee=${encodeURIComponent(sel.employeeId)}` : '/manpower_con'); }} style={{ color: 'var(--forest)', fontWeight: 700, cursor: 'pointer' }}>open it</span>.</div>
              ) : (
                <LoginCard
                  subject={{ id: sel.id, name: sel.kind === 'Sub' && sel.contact ? `${sel.contact} (${sel.name})` : sel.name, email: sel.email, userId: sel.userId }}
                  kind={sel.kind}
                  projects={sel.projects}
                  onLink={(userId, email) => api.people.update(String(sel.id), { userId, ...(email ? { email } : {}) })}
                  onChanged={() => reload()}
                />
              )}
            </div>
            <div style={{ padding: '18px 24px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div onClick={() => { setSelectedId(null); navigate('/tasks'); }} style={{ padding: '9px 15px', borderRadius: 999, background: 'var(--forest)', color: 'white', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>View their tasks</div>
              {sel.employeeId ? (
                // Staff and workers are one record with their employee file -- edited there, in full.
                <div onClick={() => { setSelectedId(null); navigate(`/manpower_con?employee=${encodeURIComponent(sel.employeeId!)}`); }} style={{ padding: '9px 15px', borderRadius: 999, background: 'var(--forest)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: 'white' }}>Open full record</div>
              ) : (
                <>
                  {canManage && <div onClick={() => openEdit(sel)} style={{ padding: '9px 15px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.1)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: 'var(--success)' }}>Edit record</div>}
                  {canManage && <div onClick={() => del(sel)} style={{ padding: '9px 15px', borderRadius: 999, border: '1px solid rgba(142,46,10,0.25)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: '#8E2E0A' }}>Delete</div>}
                </>
              )}
            </div>
            <div style={{ padding: '0 24px 24px', fontSize: 10.5, color: 'var(--muted)', lineHeight: 1.55 }}>Access tier controls what this person sees. Consultants and subs only see the projects listed above; clients see their own project only.</div>
          </div>
        </div>
      )}

      {/* New person panel */}
      {showNew && (
        <div className="side-overlay" onClick={closePersonForm} style={{ position: 'fixed', inset: 0, background: 'rgba(var(--rgb-shade), 0.5)', zIndex: 120, display: 'flex', justifyContent: 'flex-end', animation: 'fadeIn 0.18s ease' }}>
          <div className="side-panel" onClick={(e) => e.stopPropagation()} style={{ width: 640, maxWidth: '100vw', height: '100vh', background: 'var(--surface)', boxShadow: '-18px 0 48px rgba(var(--rgb-shade), 0.22)', display: 'flex', flexDirection: 'column', animation: 'slideInRight 0.2s ease' }}>
            <div style={{ padding: '22px 26px 18px', borderBottom: '1px solid rgba(var(--rgb-shade), 0.07)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexShrink: 0 }}>
              <div>
                <div style={{ fontFamily: BG, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>{editingId != null ? 'Edit person or company' : 'Add to People'}</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>One record serves the directory, the address book and access control.</div>
              </div>
              <CloseButton onClick={closePersonForm} />
            </div>
            <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
            <div style={{ padding: '20px 26px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                {lbl('Kind', 'sets the default access tier')}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {['Staff', 'Client', 'Consultant', 'Sub', 'Authority', 'Vendor'].map((o) => (
                    <div key={o} onClick={() => setNp({ ...np, kind: o as Person['kind'], tier: tierFor[o] })} style={{ padding: '7px 13px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: np.kind === o ? 'var(--forest)' : 'var(--surface)', color: np.kind === o ? 'white' : 'var(--muted)', border: '1px solid ' + (np.kind === o ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)') }}>{o}</div>
                  ))}
                </div>
              </div>
              {np.kind === 'Staff' && (
                <div style={{ gridColumn: '1 / -1' }}>
                  {lbl('Internal level', np.internalLevel ? 'set by hand' : 'from their role: ' + levelFromRole(np.role))}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {(['', ...INTERNAL_LEVELS] as string[]).map((o) => (
                      <div key={o || 'auto'} onClick={() => setNp({ ...np, internalLevel: o })} style={{ padding: '7px 13px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: np.internalLevel === o ? 'var(--forest)' : 'var(--surface)', color: np.internalLevel === o ? 'white' : 'var(--muted)', border: '1px solid ' + (np.internalLevel === o ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)') }}>{o || 'From role'}</div>
                    ))}
                  </div>
                </div>
              )}
              {np.kind === 'Staff' && editingId == null && (
                // Staff are employees too: one record, added with the full employee form.
                <div style={{ gridColumn: '1 / -1', padding: '14px 16px', borderRadius: 'var(--r-12)', background: 'var(--mist)', border: '1px solid var(--c-b9cdbd)', display: 'grid', gap: 10 }}>
                  <div style={{ fontSize: 13, color: 'var(--forest)', lineHeight: 1.55 }}>
                    <b>Staff are employees too.</b> Add them once with the full employee record — they appear here in People and in Manpower, and you can give them a login from the same record.
                  </div>
                  <div onClick={() => { setShowNew(false); navigate('/manpower_con?add=employee'); }} style={{ justifySelf: 'start', padding: '9px 16px', borderRadius: 999, background: 'var(--forest)', color: 'white', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>Add as an employee →</div>
                </div>
              )}
              <div style={{ gridColumn: '1 / -1' }}>
                <BusinessCardScan compact={editingId != null} onRead={(scan) => {
                  const r = fillFromCard(np, profile, scan.fields, isCompany);
                  setNp({ ...r.form, businessCardToken: scan.cardToken });
                  setProfile(r.profile);
                  toast(r.filled.length ? `Filled in ${r.filled.join(', ')} — check them, then it saves with the card photos` : 'Card photos added — nothing new to fill in');
                }} />
              </div>
              {isCompany ? field('Company or firm name', 'name', 'e.g. Kestrel Electric Co.', 'required', '1 / -1') : <>
                {/* A person's name is first and last (Oct 20): the directory shows them together. */}
                <div>{lbl('First name', 'required')}<input value={profile.firstName} placeholder="e.g. Dana" aria-label="First name" onChange={(e) => setPersonName({ firstName: e.target.value })} style={textBox} /></div>
                <div>{lbl('Last name')}<input value={profile.lastName} placeholder="e.g. Whitfield" aria-label="Last name" onChange={(e) => setPersonName({ lastName: e.target.value })} style={textBox} /></div>
              </>}
              {isCompany
                ? <div>{lbl(np.kind === 'Sub' || np.kind === 'Vendor' ? 'Trade' : 'Discipline')}<PickOrType value={np.role} options={np.kind === 'Sub' || np.kind === 'Vendor' ? tradeNames : DISCIPLINE_LIST} label={np.kind === 'Sub' || np.kind === 'Vendor' ? tradeLabel : undefined} placeholder="Type the trade" onChange={(role) => setNp({ ...np, role })} /></div>
                : np.kind === 'Consultant'
                  // A consultant is a person now (Nov 10), still with their discipline.
                  ? <div>{lbl('Discipline')}<PickOrType value={np.role} options={DISCIPLINE_LIST} placeholder="e.g. Structural engineer" onChange={(role) => setNp({ ...np, role })} /></div>
                  : np.kind === 'Staff'
                    ? <div>{lbl('Role')}<PickOrType value={np.role} options={INTERNAL_ROLE_LIST} placeholder="e.g. Project Coordinator" onChange={(role) => setNp({ ...np, role })} /></div>
                    : field('Role or title', 'role', 'e.g. Project Coordinator')}
              <div>{lbl(np.kind === 'Consultant' ? 'Firm' : 'Company shown in lists', isCompany ? 'same as above if left blank' : undefined)}<PickOrType value={np.company} options={companyNames} placeholder={isCompany ? 'Same as above if left blank' : 'e.g. Origami Design + Build'} newLabel="+ New company…" onChange={(company) => setNp({ ...np, company })} /></div>
              {isCompany && <>
                <div>{lbl('Primary contact · first name')}<input value={np.contactFirst ?? splitName(np.contact)[0]} placeholder="e.g. Dana" aria-label="Primary contact first name" onChange={(e) => setNp({ ...np, contactFirst: e.target.value, contactLast: np.contactLast ?? splitName(np.contact)[1] })} style={textBox} /></div>
                <div>{lbl('Primary contact · last name')}<input value={np.contactLast ?? splitName(np.contact)[1]} placeholder="e.g. Whitfield" aria-label="Primary contact last name" onChange={(e) => setNp({ ...np, contactLast: e.target.value, contactFirst: np.contactFirst ?? splitName(np.contact)[0] })} style={textBox} /></div>
              </>}
              {field('Phone', 'phone', '(415) 555 0000')}
              {field('Email', 'email', 'name@company.com')}
              <div style={{ gridColumn: '1 / -1' }}>
                {lbl('Projects they can access', np.projects.length ? np.projects.length + ' selected' : 'pick any number')}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {[...realProjects, ...np.projects.filter((o) => !realProjects.includes(o))].map((o) => {
                    const active = np.projects.includes(o);
                    const gone = realProjects.length > 0 && !realProjects.includes(o);
                    return <div key={o} title={gone ? 'No project has this name now — untick it, or pick the right project' : undefined} onClick={() => setNp({ ...np, projects: active ? np.projects.filter((x) => x !== o) : [...np.projects, o] })} style={{ padding: '7px 13px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: active ? 'var(--forest)' : 'var(--surface)', color: active ? 'white' : 'var(--muted)', border: '1px solid ' + (active ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)') }}>{o}{gone ? ' ⚠' : ''}</div>;
                  })}
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                {lbl('Access tier', 'what they can see in the platform')}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {['Internal', 'Client', 'Consultant'].map((o) => (
                    <div key={o} onClick={() => setNp({ ...np, tier: o as Person['tier'] })} style={{ padding: '7px 13px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: np.tier === o ? 'var(--forest)' : 'var(--surface)', color: np.tier === o ? 'white' : 'var(--muted)', border: '1px solid ' + (np.tier === o ? 'var(--forest)' : 'rgba(var(--rgb-shade), 0.12)') }}>{o}</div>
                  ))}
                </div>
              </div>
              {needsComply && field('Insurance expiry', 'complyDate', 'e.g. Expires Mar 2027')}
              {needsComply && field('Licence / EMR reference', 'complyRef', 'e.g. EMR 0.87 · Licence 1042118')}
            </div>

            {/* The full record: identity, addresses, licences and insurance. */}
            <div style={{ padding: '0 26px 18px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', margin: '4px 0 10px' }}>Full record</div>
              <PersonProfileEditor profile={profile} onChange={setProfile} />
            </div>
            <div style={{ padding: '0 26px 18px' }}>
              <div style={{ padding: '12px 14px', background: 'var(--panel)', borderRadius: 10, fontSize: 11, color: 'var(--body)', lineHeight: 1.55 }}>{np.tier === 'Internal' ? 'Internal tier sees every project, every task and all financials.' : np.tier === 'Client' ? 'Client tier sees only the projects selected above — no internal tasks, costs or margins.' : 'Consultant tier sees only the projects selected above, and only the tasks and files shared with them.'}</div>
            </div>
            </div>
            {editingId == null && dup.matches.length > 0 && (
              // Beside Save, so it's seen wherever the name was typed.
              <div style={{ padding: '12px 26px 0', borderTop: '1px solid rgba(var(--rgb-shade), 0.07)', flexShrink: 0, maxHeight: '40vh', overflowY: 'auto', display: 'grid' }}>
                <DuplicateWarning matches={dup.matches} decision={dup.decision} sameAs={dup.sameAs}
                  onSame={(id) => setDup({ ...dup, decision: 'same', sameAs: id })}
                  onNot={() => setDup({ ...dup, decision: 'not', sameAs: null })}
                  onUndo={() => setDup({ ...dup, decision: null, sameAs: null })} />
              </div>
            )}
            <div style={{ padding: '16px 26px 22px', borderTop: '1px solid rgba(var(--rgb-shade), 0.07)', display: 'flex', alignItems: 'center', gap: 9, flexShrink: 0, background: 'var(--surface)' }}>
              <span style={{ marginRight: 'auto', fontSize: 11, fontWeight: 600, color: !valid ? '#8E2E0A' : missingFields(profile).length ? '#93520F' : 'var(--success)' }}>
                {!valid
                  ? 'A name is required to save'
                  : missingFields(profile).length
                    ? `${missingFields(profile).length} required field(s) outstanding`
                    : 'Record complete'}
              </span>
              <div style={{ minWidth: 0 }}><SaveBar auto={personAuto} blocked={np.kind === 'Staff' && personIdRef.current == null ? 'Staff are added as employees (button above)' : !personNameOk ? 'Add a name to save' : dupPending ? 'Is it the same person? Choose above' : undefined} onDone={closePersonForm} /></div>
              {personAuto.dirty && !personNameOk && editingId == null && <button type="button" onClick={closePersonForm} style={{ padding: '11px 18px', background: 'var(--surface)', fontFamily: 'inherit', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.12)', fontSize: 13, fontWeight: 700, cursor: 'pointer', color: 'var(--body)' }}>Discard</button>}

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
