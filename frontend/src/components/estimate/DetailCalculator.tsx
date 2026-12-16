import {
  LABOR_UNITS, LABOR_UNIT_LABEL, PAY_UNITS, PAY_UNIT_LABEL, TIME_UNITS, TIME_UNIT_LABEL, MEASURE_TYPES, MEASURE_LABEL, MEASURE_UNITS,
  detailTotals, type DetailCalc, type LaborRow, type MaterialRow, type MeasureType,
} from '../../data/estimateDetail';

const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const rid = () => 'r' + Math.random().toString(36).slice(2, 9);
const numIn = (v: string) => (v.trim() === '' ? null : Number(v));

/**
 * The Detail calculator under an estimate line (Nov 28 deck, slides 36-38): labor rows
 * (quantity × crew × pay × time, plus burden) and material rows (L × W × D or a plugged
 * measurement × count × $/unit). Its total becomes the line's Sub cost.
 */
export function DetailCalculator({ value, editable, onChange, onStop }: {
  value: DetailCalc | null | undefined; editable: boolean;
  onChange: (next: DetailCalc, total: number) => void;
  /** Stop using the calculator: the line keeps its Sub cost, typed in by hand from now on. */
  onStop: () => void;
}) {
  const calc: DetailCalc = { labor: value?.labor || [], material: value?.material || [] };
  const t = detailTotals(calc);
  const put = (next: DetailCalc) => onChange(next, detailTotals(next).total);
  const setLabor = (id: string, patch: Partial<LaborRow>) => put({ ...calc, labor: calc.labor!.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const setMat = (id: string, patch: Partial<MaterialRow>) => put({ ...calc, material: calc.material!.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const cell = (v: number | null | undefined, on: (n: number | null) => void, label: string, w = 70) => (
    <input aria-label={label} disabled={!editable} inputMode="decimal" defaultValue={v ?? ''} key={label + (v ?? '')} style={{ width: w }}
      onBlur={(e) => { const n = numIn(e.target.value); if (n != null && !Number.isFinite(n)) { e.target.value = String(v ?? ''); return; } if (n !== (v ?? null)) on(n); }} />
  );
  return (
    <div className="eg-detailcalc" onClick={(e) => e.stopPropagation()}>
      <div className="eg-detailcalc-head">
        <b>Detail calculator</b>
        <span>Its total is this line’s Sub cost: <b>{usd(t.total)}</b></span>
        {editable && <button type="button" className="eg-btn" onClick={onStop} title="Keep the Sub cost and type it by hand from now on">Stop using it</button>}
      </div>

      <div className="eg-detailcalc-sec">Labor</div>
      <div className="eg-detailcalc-table">
        <table>
          <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Avg pay</th><th>Per</th><th>Time</th><th>Unit</th><th>Subtotal</th><th>Burden %</th><th>Burden $</th><th>Total</th><th /></tr></thead>
          <tbody>
            {calc.labor!.map((r, i) => (
              <tr key={r.id}>
                <td><input aria-label="Labor item" disabled={!editable} defaultValue={r.label || ''} key={'l' + r.id + (r.label || '')} placeholder="e.g. Framers" onBlur={(e) => e.target.value !== (r.label || '') && setLabor(r.id, { label: e.target.value })} style={{ width: 120 }} /></td>
                <td>{cell(r.qty, (n) => setLabor(r.id, { qty: n }), `Labor ${i + 1} quantity`, 54)}</td>
                <td><select aria-label="Crew unit" disabled={!editable} value={r.unit || 'persons'} onChange={(e) => setLabor(r.id, { unit: e.target.value as LaborRow['unit'] })}>{LABOR_UNITS.map((u) => <option key={u} value={u}>{LABOR_UNIT_LABEL[u]}</option>)}</select></td>
                <td>{cell(r.pay, (n) => setLabor(r.id, { pay: n }), `Labor ${i + 1} average pay`)}</td>
                <td><select aria-label="Pay unit" disabled={!editable} value={r.payUnit || 'day'} onChange={(e) => setLabor(r.id, { payUnit: e.target.value as LaborRow['payUnit'] })}>{PAY_UNITS.map((u) => <option key={u} value={u}>{PAY_UNIT_LABEL[u]}</option>)}</select></td>
                <td>{cell(r.time, (n) => setLabor(r.id, { time: n }), `Labor ${i + 1} time`, 54)}</td>
                <td><select aria-label="Time unit" disabled={!editable} value={r.timeUnit || 'days'} onChange={(e) => setLabor(r.id, { timeUnit: e.target.value as LaborRow['timeUnit'] })}>{TIME_UNITS.map((u) => <option key={u} value={u}>{TIME_UNIT_LABEL[u]}</option>)}</select></td>
                <td className="num">{usd(t.labor[i].subtotal)}</td>
                <td>{cell(r.burdenPct, (n) => setLabor(r.id, { burdenPct: n }), `Labor ${i + 1} burden percent`, 54)}</td>
                <td className="num">{usd(t.labor[i].burden)}</td>
                <td className="num"><b>{usd(t.labor[i].total)}</b></td>
                <td>{editable && <button type="button" className="eg-btn" aria-label="Remove this labor row" onClick={() => put({ ...calc, labor: calc.labor!.filter((x) => x.id !== r.id) })}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="eg-detailcalc-foot">
        {editable && <button type="button" className="eg-btn" onClick={() => put({ ...calc, labor: [...calc.labor!, { id: rid(), qty: 1, unit: 'persons', payUnit: 'day', timeUnit: 'days', burdenPct: 25 }] })}>+ Labor</button>}
        <span>Labor total <b>{usd(t.laborTotal)}</b></span>
        <small>A day is 8 hours, a week 40.</small>
      </div>

      <div className="eg-detailcalc-sec">Material</div>
      <div className="eg-detailcalc-table">
        <table>
          <thead><tr><th>Item</th><th>Measure</th><th>Unit</th><th>L (ft)</th><th>W (ft)</th><th>D / H (ft)</th><th>Measurement</th><th>Count</th><th>$ / unit</th><th>Total</th><th /></tr></thead>
          <tbody>
            {calc.material!.map((r, i) => {
              const type = r.type || 'lump';
              const out = t.material[i];
              const dims = type === 'length' ? 1 : type === 'area' ? 2 : type === 'volume' ? 3 : 0;
              return (
                <tr key={r.id}>
                  <td><input aria-label="Material item" disabled={!editable} defaultValue={r.label || ''} key={'m' + r.id + (r.label || '')} placeholder="e.g. Concrete" onBlur={(e) => e.target.value !== (r.label || '') && setMat(r.id, { label: e.target.value })} style={{ width: 120 }} /></td>
                  <td><select aria-label="Measurement type" disabled={!editable} value={type} onChange={(e) => { const nt = e.target.value as MeasureType; setMat(r.id, { type: nt, unit: MEASURE_UNITS[nt][0] }); }}>{MEASURE_TYPES.map((m) => <option key={m} value={m}>{MEASURE_LABEL[m]}</option>)}</select></td>
                  <td><select aria-label="Measurement unit" disabled={!editable} value={r.unit || MEASURE_UNITS[type][0]} onChange={(e) => setMat(r.id, { unit: e.target.value })}>{MEASURE_UNITS[type].map((u) => <option key={u}>{u}</option>)}</select></td>
                  <td>{dims >= 1 ? cell(r.l, (n) => setMat(r.id, { l: n }), `Material ${i + 1} length`, 54) : '—'}</td>
                  <td>{dims >= 2 ? cell(r.w, (n) => setMat(r.id, { w: n }), `Material ${i + 1} width`, 54) : '—'}</td>
                  <td>{dims >= 3 ? cell(r.d, (n) => setMat(r.id, { d: n }), `Material ${i + 1} depth`, 54) : '—'}</td>
                  <td>{dims && (r.l != null) ? <span className="num">{out.measure.toLocaleString('en-US')} {r.unit || MEASURE_UNITS[type][0]}</span> : cell(r.measure, (n) => setMat(r.id, { measure: n }), `Material ${i + 1} measurement`)}</td>
                  <td>{cell(r.count, (n) => setMat(r.id, { count: n }), `Material ${i + 1} count`, 54)}</td>
                  <td>{cell(r.price, (n) => setMat(r.id, { price: n }), `Material ${i + 1} price per unit`)}</td>
                  <td className="num"><b>{usd(out.total)}</b></td>
                  <td>{editable && <button type="button" className="eg-btn" aria-label="Remove this material row" onClick={() => put({ ...calc, material: calc.material!.filter((x) => x.id !== r.id) })}>✕</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="eg-detailcalc-foot">
        {editable && <button type="button" className="eg-btn" onClick={() => put({ ...calc, material: [...calc.material!, { id: rid(), type: 'area', unit: 'SF', count: 1 }] })}>+ Material</button>}
        <span>Material total <b>{usd(t.materialTotal)}</b></span>
        <small>Length, area and volume come from L × W × D in feet; lump and packaged take the measurement you type. Count multiplies it.</small>
      </div>
    </div>
  );
}
