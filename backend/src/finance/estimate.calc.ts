/**
 * Estimate / prime contract maths (financial tab, Nov 4). Pure, no imports, so
 * the very same file runs in the browser for live totals:
 * frontend/src/data/estimateCalc.ts must stay an exact copy (a test checks).
 *
 * Money is integer cents throughout; percentages are plain numbers (12 = 12%).
 * Every figure has a formula id (F1..F20) and a plain-words description,
 * shown behind the (i) next to each total.
 */

export const PRICING_TYPES = ['fc', 'tm', 'nte', 'allowance', 'ofci', 'nis'] as const;
export type PricingType = (typeof PRICING_TYPES)[number];
export const PRICING_LABEL: Record<PricingType, string> = {
  fc: 'Fixed Cost (FC)', tm: 'Time & Materials (T&M)', nte: 'Not to Exceed (NTE)',
  allowance: 'Allowance', ofci: 'Owner Furnished Contractor Installed (OFCI)', nis: 'Not In Scope (NIS)',
};

/** Performing strategy (Edward's list, Nov 13). */
export const STRATEGIES = [
  'sub_used', 'sub_required', 'self_perform', 'ofci', 'sub_procures', 'prime_procures', 'designer_procures', 'not_in_scope',
] as const;
export type Strategy = (typeof STRATEGIES)[number];
export const STRATEGY_LABEL: Record<Strategy, string> = {
  sub_used: 'Subcontract used', sub_required: 'Subcontract required', self_perform: 'Self perform',
  ofci: 'OFCI', sub_procures: 'Subcontractor procures', prime_procures: 'Prime procures',
  designer_procures: 'Designer procures', not_in_scope: 'Not In Scope',
};
/** The list before Nov 13; still read until the one-off mapping has run. */
export const OLD_STRATEGIES = ['subcontract', 'owner', 'contract_required', 'other'] as const;

/** Where an old strategy goes: a named sub makes a subcontract "used"; Owner is OFCI; Other is cleared. */
export function mapOldStrategy(strategy: string | null | undefined, hasSub: boolean): string | null {
  if (strategy === 'subcontract' || strategy === 'contract_required') return hasSub ? 'sub_used' : 'sub_required';
  if (strategy === 'owner') return 'ofci';
  if (strategy === 'other') return null;
  return strategy || null;
}

/**
 * The strategy that follows on its own from a line's sub and pricing:
 * OFCI pricing gives OFCI; naming a sub gives "Subcontract used", clearing it "Subcontract required".
 * A strategy picked by hand (self perform, procures, not in scope) is kept.
 */
export function autoStrategy(line: { strategy?: string | null; pricing?: string | null; subPricing?: string | null; subName?: string | null; contractorId?: string | null }): string | null {
  const s = mapOldStrategy(line.strategy, !!(line.subName?.trim() || line.contractorId));
  if (line.pricing === 'ofci' || line.subPricing === 'ofci') return 'ofci';
  const hasSub = !!(line.subName?.trim() || line.contractorId);
  if (!s || s === 'sub_used' || s === 'sub_required') return hasSub ? 'sub_used' : s ? 'sub_required' : null;
  return s;
}

export const NOTE_KINDS = ['details', 'inclusion', 'exclusion', 'assumption'] as const;
export const NOTE_LABEL: Record<(typeof NOTE_KINDS)[number], string> = {
  details: 'Details', inclusion: 'Inclusions', exclusion: 'Exclusions', assumption: 'Assumptions & Clarifications (A&C)',
};

export const COST_TYPES = ['Rough Labor', 'Rough Materials', 'Finish Labor', 'Finish Materials', 'Equipment'] as const;

/** How the figures are worked out, in words (formula id -> description). */
export const FORMULAS = {
  F1: { label: 'Line markup %', text: 'Markup $ ÷ Sub cost' },
  F2: { label: 'Line price', text: 'Sub cost + Markup $ (with markup entered as %: Sub cost × (1 + Markup %))' },
  F3: { label: 'Counted line price', text: 'Not In Scope lines count $0; every other line counts its price (OFCI lines count only what is entered on them)' },
  F4: { label: 'Precon higher end', text: 'Line price × Factor — shown for ranges, never added to totals' },
  F5: { label: 'Scope total', text: 'Sum of the counted line prices in the scope' },
  F6: { label: 'Scope profit %', text: 'Scope markup $ ÷ Scope sub cost' },
  F7: { label: 'Subcontracted total', text: 'Sum of sub cost on counted lines, before markup' },
  F8: { label: 'Subtotal', text: 'Sum of the scope totals (= Subcontracted total + all markups)' },
  F9: { label: 'GR line', text: 'Base amount × Quantity; only lines marked Included count' },
  F10: { label: 'General Requirements total', text: 'Sum of the Included GR lines' },
  F11: { label: 'Suggested GR max', text: 'GR % × Subtotal ÷ (1 − GR % − Profit % − Contingency %) — a guide only' },
  F12: { label: 'GR balance left', text: 'Suggested GR max − GR total (negative = over the suggestion)' },
  F13: { label: 'Total build cost', text: '(Subtotal + GR total + General Liability) ÷ (1 − Profit % − Contingency %)' },
  F14: { label: 'Profit', text: 'Profit % × Total build cost' },
  F15: { label: 'Contractor contingency', text: 'Contingency % × Total build cost (takes the rounding cent, so the parts add up exactly)' },
  F16: { label: 'Total build cost (revised)', text: 'Total build cost − Discounts & credits' },
  F17: { label: 'Total project cost', text: 'Total build cost (revised) + Total design cost' },
  F18: { label: 'Effective GR %', text: 'GR total ÷ Total build cost' },
  F19: { label: 'Payment', text: '% × Total project cost, or the fixed amount' },
  F20: { label: 'General Liability', text: 'GL rate × (Subtotal + GR total) — the rate as a % or as $ per $1,000 ($7 per $1,000 = 0.7%); counted in the total build cost like GR' },
  F21: { label: 'Line sub cost from quantity', text: 'Quantity × Unit cost (when both are filled; otherwise the sub cost typed in)' },
  F22: { label: 'Cost per square foot', text: 'Total project cost ÷ Total square feet (a scope: its total ÷ the same square feet)' },
  F23: { label: 'Total profit', text: 'Markups on the lines + Profit — what the job is set to earn; % of the total project cost' },
} as const;
export type FormulaId = keyof typeof FORMULAS;

export interface EstSettings {
  grPct: number;
  profitPct: number;
  contingencyPct: number;
  /** Dollars. */
  discount?: number | null;
  /** Dollars. */
  designCost?: number | null;
  /** General Liability rate (F20); null or 0 = not worked out (a GR line may carry it instead). */
  glPct?: number | null;
  /** Total square feet of the job (F22); null = no cost per square foot. */
  sqft?: number | null;
  /** Nov 28 deck: General Liability as dollars per square foot of the job (F20); used instead of the rate when set. */
  glPerSqft?: number | null;
}
export interface EstScopeIn { id: string; factor?: number | null }
export interface EstLineIn {
  id: string;
  scopeId: string;
  /** item (default) or a note row (details / inclusion / exclusion / assumption), which carries no money. */
  kind?: string | null;
  pricing?: string | null;
  /** Dollars. */
  cost?: number | null;
  /** 'amt' (markup typed in dollars) or 'pct'. */
  markupMode?: string | null;
  markupAmt?: number | null;
  markupPct?: number | null;
  /** Quantity and unit cost (dollars) (F21): when both are filled, Quantity × Unit cost is the sub cost. */
  qty?: number | null;
  unitCost?: number | null;
}
export interface EstGrIn { id: string; included?: boolean | null; base?: number | null; qty?: number | null }
export interface EstPaymentIn { id: string; label?: string; mode?: string | null; value?: number | null }

export interface LineOut { id: string; scopeId: string; cost: number; markup: number; markupPct: number | null; price: number; counted: boolean; countedPrice: number; high: number }
export interface ScopeOut { id: string; cost: number; markup: number; total: number; profitPct: number | null; high: number; factor: number; /** F22, cents per square foot. */ perSqft: number | null }
export interface GrOut { id: string; amount: number; included: boolean }
export interface PaymentOut { id: string; amount: number }
export interface EstimateTotals {
  subcontracted: number; markup: number; subtotal: number; high: number;
  grTotal: number; grSuggested: number; grBalance: number; effectiveGrPct: number | null;
  /** General Liability (F20). */
  gl: number;
  /** F22: cents per square foot of the total project cost; null without square feet. */
  costPerSqft: number | null;
  /** F23: line markups + profit, and its % of the total project cost. */
  totalProfit: number; totalProfitPct: number | null;
  totalBuild: number; profit: number; contingency: number;
  discount: number; revisedBuild: number; designCost: number; totalProject: number;
  /** The letter's cost split; parts add up to the total project cost. */
  split: { soft: number; fixed: number; allowance: number; tm: number; contingency: number };
  scheduled: number; unscheduled: number;
  /** Set when the percentages leave nothing to divide by (Profit % + Contingency % ≥ 100). */
  error: string | null;
}
export interface EstimateResult { lines: LineOut[]; scopes: ScopeOut[]; gr: GrOut[]; payments: PaymentOut[]; totals: EstimateTotals }

const cents = (v: number | string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? Math.round((n + Math.sign(n) * Number.EPSILON) * 100) : 0;
};
const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
/** Round half away from zero. */
const rnd = (x: number) => Math.sign(x) * Math.round(Math.abs(x) + 1e-9);
const pctOf = (c: number, p: number) => rnd((c * p) / 100);
const ratio = (a: number, b: number) => (b ? Math.round((a / b) * 1e6) / 1e4 : null);

export const isPricing = (p: unknown): p is PricingType => (PRICING_TYPES as readonly string[]).includes(String(p));

/** F1-F4 for one line. */
/** F21: Quantity × Unit cost when both are filled, else null. */
export function qtyCost(l: { qty?: number | null; unitCost?: number | null }): number | null {
  const filled = (v: unknown) => v !== null && v !== undefined && (v as unknown) !== '' && Number.isFinite(Number(v));
  return filled(l.qty) && filled(l.unitCost) ? rnd(cents(l.unitCost) * Number(l.qty)) : null;
}

export function lineMath(l: EstLineIn, factor = 1): LineOut {
  const cost = qtyCost(l) ?? cents(l.cost);
  const markup = l.markupMode === 'pct' ? pctOf(cost, num(l.markupPct)) : cents(l.markupAmt);
  const price = cost + markup;
  const counted = l.pricing !== 'nis';
  return {
    id: l.id, scopeId: l.scopeId, cost, markup,
    markupPct: l.markupMode === 'pct' ? num(l.markupPct) : ratio(markup, cost),
    price, counted, countedPrice: counted ? price : 0,
    high: rnd(price * (num(factor, 1) || 1)),
  };
}

export function computeEstimate(input: { settings: EstSettings; scopes: EstScopeIn[]; lines: EstLineIn[]; gr: EstGrIn[]; payments?: EstPaymentIn[] }): EstimateResult {
  const s = input.settings;
  const factorOf = new Map(input.scopes.map((sc) => [sc.id, num(sc.factor, 1) || 1]));
  const lines = input.lines.filter((l) => !l.kind || l.kind === 'item').map((l) => lineMath(l, factorOf.get(l.scopeId) ?? 1));

  const scopes: ScopeOut[] = input.scopes.map((sc) => {
    const mine = lines.filter((l) => l.scopeId === sc.id && l.counted);
    const cost = mine.reduce((a, l) => a + l.cost, 0);
    const markup = mine.reduce((a, l) => a + l.markup, 0);
    const total = mine.reduce((a, l) => a + l.countedPrice, 0);
    const sqft = num(s.sqft);
    return { id: sc.id, cost, markup, total, profitPct: ratio(markup, cost), high: mine.reduce((a, l) => a + l.high, 0), factor: factorOf.get(sc.id) ?? 1, perSqft: sqft > 0 ? rnd(total / sqft) : null };
  });
  const known = new Set(input.scopes.map((sc) => sc.id));
  const counted = lines.filter((l) => l.counted && known.has(l.scopeId));
  const subcontracted = counted.reduce((a, l) => a + l.cost, 0);
  const markup = counted.reduce((a, l) => a + l.markup, 0);
  const subtotal = scopes.reduce((a, sc) => a + sc.total, 0);
  const high = scopes.reduce((a, sc) => a + sc.high, 0);

  const gr = input.gr.map((g) => ({ id: g.id, included: g.included !== false, amount: rnd(cents(g.base) * num(g.qty, 1)) }));
  const grTotal = gr.filter((g) => g.included).reduce((a, g) => a + g.amount, 0);

  const grPct = num(s.grPct), profitPct = num(s.profitPct), contPct = num(s.contingencyPct);
  const denom = 1 - (profitPct + contPct) / 100;
  const denomAll = 1 - (grPct + profitPct + contPct) / 100;
  const error = denom <= 0 ? 'Profit % and Contingency % add up to 100% or more, so there is no total build cost.' : null;

  const grSuggested = denomAll > 0 ? rnd(((grPct / 100) * subtotal) / denomAll) : 0;
  const gl = num(s.glPerSqft) > 0 && num(s.sqft) > 0 ? cents(num(s.glPerSqft) * num(s.sqft)) : pctOf(subtotal + grTotal, num(s.glPct));
  const totalBuild = error ? subtotal + grTotal + gl : rnd((subtotal + grTotal + gl) / denom);
  const profit = error ? 0 : pctOf(totalBuild, profitPct);
  const contingency = error ? 0 : totalBuild - subtotal - grTotal - gl - profit;
  const discount = cents(s.discount);
  const revisedBuild = totalBuild - discount;
  const designCost = cents(s.designCost);
  const totalProject = revisedBuild + designCost;

  // Cost split for the letter: lines by pricing type; GR, profit and discounts sit with Fixed.
  const pricingOf = new Map(input.lines.map((l) => [l.id, l.pricing ?? 'fc']));
  const sumBy = (t: string[]) => counted.filter((l) => t.includes(String(pricingOf.get(l.id)))).reduce((a, l) => a + l.price, 0);
  const allowance = sumBy(['allowance']);
  const tm = sumBy(['tm']);
  const split = { soft: designCost, allowance, tm, contingency, fixed: totalProject - designCost - allowance - tm - contingency };

  const payments = (input.payments || []).map((p) => ({ id: p.id, amount: p.mode === 'amt' ? cents(p.value) : pctOf(totalProject, num(p.value)) }));
  const scheduled = payments.reduce((a, p) => a + p.amount, 0);

  return {
    lines, scopes, gr, payments,
    totals: {
      subcontracted, markup, subtotal, high, grTotal, gl, grSuggested, grBalance: grSuggested - grTotal,
      effectiveGrPct: ratio(grTotal, totalBuild), totalBuild, profit, contingency, discount, revisedBuild, designCost, totalProject,
      costPerSqft: num(s.sqft) > 0 ? rnd(totalProject / num(s.sqft)) : null,
      totalProfit: markup + profit, totalProfitPct: ratio(markup + profit, totalProject),
      split, scheduled, unscheduled: totalProject - scheduled, error,
    },
  };
}

/** $1,234.56 from cents. */
export const money = (c: number) => `${c < 0 ? '−' : ''}$${(Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (p: number) => `${Math.round(p * 100) / 100}%`;

/**
 * The (i) text for a total: the formula in words, then the same formula with
 * this estimate's numbers ("Profit = 12% × $56,775.41 = $6,813.05").
 */
export function explainTotal(id: FormulaId, r: EstimateResult, s: EstSettings): string {
  const t = r.totals;
  const f = FORMULAS[id];
  const worked: Partial<Record<FormulaId, string>> = {
    F7: money(t.subcontracted),
    F8: `${money(t.subcontracted)} + ${money(t.markup)} markup = ${money(t.subtotal)}`,
    F10: money(t.grTotal),
    F11: `${pct(s.grPct)} × ${money(t.subtotal)} ÷ (1 − ${pct(s.grPct)} − ${pct(s.profitPct)} − ${pct(s.contingencyPct)}) = ${money(t.grSuggested)}`,
    F12: `${money(t.grSuggested)} − ${money(t.grTotal)} = ${money(t.grBalance)}`,
    F13: `(${money(t.subtotal)} + ${money(t.grTotal)}${t.gl ? ` + ${money(t.gl)} GL` : ''}) ÷ (1 − ${pct(s.profitPct)} − ${pct(s.contingencyPct)}) = ${money(t.totalBuild)}`,
    F14: `${pct(s.profitPct)} × ${money(t.totalBuild)} = ${money(t.profit)}`,
    F15: `${pct(s.contingencyPct)} × ${money(t.totalBuild)} = ${money(t.contingency)}`,
    F16: `${money(t.totalBuild)} − ${money(t.discount)} = ${money(t.revisedBuild)}`,
    F17: `${money(t.revisedBuild)} + ${money(t.designCost)} = ${money(t.totalProject)}`,
    F20: num(s.glPerSqft) > 0 && num(s.sqft) > 0 ? `${money(cents(num(s.glPerSqft)))} per sq ft × ${num(s.sqft).toLocaleString('en-US')} sq ft = ${money(t.gl)}` : `${pct(num(s.glPct))} (${money(Math.round(num(s.glPct) * 1000))} per $1,000) × (${money(t.subtotal)} + ${money(t.grTotal)}) = ${money(t.gl)}`,
    F22: t.costPerSqft == null ? 'Enter the total square feet' : `${money(t.totalProject)} ÷ ${num(s.sqft).toLocaleString('en-US')} sq ft = ${money(t.costPerSqft)} per sq ft`,
    F23: `${money(t.markup)} markups + ${money(t.profit)} profit = ${money(t.totalProfit)}${t.totalProfitPct == null ? '' : ` (${pct(t.totalProfitPct)} of ${money(t.totalProject)})`}`,
    F18: t.effectiveGrPct == null ? '—' : `${money(t.grTotal)} ÷ ${money(t.totalBuild)} = ${pct(t.effectiveGrPct)}`,
  };
  return `${f.label} = ${f.text}${worked[id] ? `\n${worked[id]}` : ''}`;
}

// ---------------------------------------------------------------- compare (Nov 13)

export interface CmpScope { id: string; originId?: string | null; title?: string | null; csiCodeId?: string | null }
export interface CmpLine extends EstLineIn { originId?: string | null; description?: string | null; strategy?: string | null; subName?: string | null }
export interface CmpSheet { scopes: CmpScope[]; lines: CmpLine[]; result: EstimateResult }
export type CmpStatus = 'added' | 'removed' | 'changed' | 'same';
export interface CmpField { field: string; label: string; a: string | number | null; b: string | number | null }
export interface CmpLineOut { key: string; status: CmpStatus; kind: string; description: string; priceA: number | null; priceB: number | null; fields: CmpField[] }
export interface CmpScopeOut { key: string; status: CmpStatus; title: string; totalA: number | null; totalB: number | null; lines: CmpLineOut[] }
export interface CmpOut { scopes: CmpScopeOut[]; totals: { key: string; label: string; a: number; b: number }[]; counts: Record<CmpStatus, number> }

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Rev A against Rev B of the same estimate: scopes and lines added, removed
 * and changed (field by field), and the totals. Rows are matched by the row
 * they were copied from (originId, carried by each new revision); rows from
 * before that was kept are matched by scope CSI code + title and line text.
 */
export function compareSheets(a: CmpSheet, b: CmpSheet): CmpOut {
  const sKey = (s: CmpScope) => s.originId || s.id;
  const aScopeKey = new Map(a.scopes.map((s) => [s.id, sKey(s)]));
  // Scopes in B without a match by origin take an A scope's key by CSI code + title.
  const aByText = new Map(a.scopes.map((s) => [`${s.csiCodeId || ''}|${norm(s.title)}`, sKey(s)]));
  const aKeys = new Set(a.scopes.map(sKey));
  const bScopeKey = new Map(b.scopes.map((s) => {
    const k = sKey(s);
    return [s.id, aKeys.has(k) ? k : aByText.get(`${s.csiCodeId || ''}|${norm(s.title)}`) || k];
  }));
  const priceOf = (sh: CmpSheet) => new Map(sh.result.lines.map((l) => [l.id, l]));
  const pa = priceOf(a), pb = priceOf(b);
  const scopeTotal = (sh: CmpSheet) => new Map(sh.result.scopes.map((s) => [s.id, s.total]));
  const ta = scopeTotal(a), tb = scopeTotal(b);
  const lineKeyed = (sh: CmpSheet, scopeKey: Map<string, string>, known?: Map<string, string>) => {
    const out = new Map<string, CmpLine>();
    const seen = new Map<string, number>();
    for (const l of sh.lines) {
      const sk = scopeKey.get(l.scopeId);
      if (!sk) continue;
      let k = l.originId || l.id;
      if (known && !known.has(k)) {
        // fall back to the line's text within the same scope (nth occurrence)
        const t = `${sk}|${l.kind || 'item'}|${norm(l.description)}`;
        const n = (seen.get(t) || 0) + 1; seen.set(t, n);
        k = known.get(`${t}#${n}`) || k;
      }
      out.set(k, l);
    }
    return out;
  };
  const la = lineKeyed(a, aScopeKey);
  const aText = new Map<string, string>();
  { const seen = new Map<string, number>();
    for (const [k, l] of la) { const t = `${aScopeKey.get(l.scopeId)}|${l.kind || 'item'}|${norm(l.description)}`; const n = (seen.get(t) || 0) + 1; seen.set(t, n); aText.set(`${t}#${n}`, k); aText.set(k, k); } }
  const lb = lineKeyed(b, bScopeKey, aText);

  const FIELDS: [string, string, (l: CmpLine, p?: LineOut) => string | number | null][] = [
    ['description', 'Description', (l) => l.description || ''],
    ['pricing', 'Pricing', (l) => l.pricing || 'fc'],
    ['cost', 'Sub cost', (_l, p) => p?.cost ?? 0],
    ['markup', 'Markup $', (_l, p) => p?.markup ?? 0],
    ['price', 'Line price', (_l, p) => p?.price ?? 0],
    ['strategy', 'Performing strategy', (l) => l.strategy || ''],
    ['subName', 'Performing sub', (l) => l.subName || ''],
  ];
  const counts: Record<CmpStatus, number> = { added: 0, removed: 0, changed: 0, same: 0 };
  const lineOut = (k: string, x: CmpLine | undefined, y: CmpLine | undefined): CmpLineOut => {
    const px = x ? pa.get(x.id) : undefined, py = y ? pb.get(y.id) : undefined;
    const fields = x && y ? FIELDS.map(([f, label, get]) => ({ field: f, label, a: get(x, px), b: get(y, py) })).filter((f) => f.a !== f.b) : [];
    const status: CmpStatus = !x ? 'added' : !y ? 'removed' : fields.length ? 'changed' : 'same';
    counts[status]++;
    return { key: k, status, kind: (y || x)!.kind || 'item', description: (y || x)!.description || '', priceA: px ? px.price : null, priceB: py ? py.price : null, fields };
  };
  const scopeIds = (sh: CmpSheet, km: Map<string, string>) => sh.scopes.map((s) => km.get(s.id)!);
  const order = [...new Set([...scopeIds(b, bScopeKey), ...scopeIds(a, aScopeKey)])];
  const scopes: CmpScopeOut[] = order.map((k) => {
    const sa = a.scopes.find((s) => aScopeKey.get(s.id) === k);
    const sb = b.scopes.find((s) => bScopeKey.get(s.id) === k);
    const keys = [...new Set([...[...lb].filter(([, l]) => bScopeKey.get(l.scopeId) === k).map(([lk]) => lk), ...[...la].filter(([, l]) => aScopeKey.get(l.scopeId) === k).map(([lk]) => lk)])];
    const lines = keys.map((lk) => lineOut(lk, la.get(lk), lb.get(lk)));
    const totalA = sa ? ta.get(sa.id) ?? 0 : null, totalB = sb ? tb.get(sb.id) ?? 0 : null;
    const status: CmpStatus = !sa ? 'added' : !sb ? 'removed' : lines.some((l) => l.status !== 'same') || norm(sa.title) !== norm(sb.title) ? 'changed' : 'same';
    return { key: k, status, title: (sb || sa)!.title || '', totalA, totalB, lines };
  });
  const T: [keyof EstimateTotals, string][] = [
    ['subtotal', 'Subtotal'], ['grTotal', 'General Requirements'], ['gl', 'General Liability'], ['profit', 'Profit'], ['contingency', 'Contingency'],
    ['totalBuild', 'Total build cost'], ['discount', 'Discounts & credits'], ['designCost', 'Design cost'], ['totalProject', 'Total project cost'],
  ];
  const totals = T.map(([key, label]) => ({ key, label, a: Number(a.result.totals[key]) || 0, b: Number(b.result.totals[key]) || 0 }));
  return { scopes, totals, counts };
}
