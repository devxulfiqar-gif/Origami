import { cleanDay, isMilestone, linksOf } from '../../data/scheduleLinks';
import { localISO } from '../../data/localDate';
import type { ProjectTask } from '../../data/projectTasks';

const DAY_W = 28;
const ROW_H = 34;
const STAGE_H = 28;
const HEAD_H = 36;
const SIDE_W = 220;
const ACCENT = '#5B2BC9';
const ACTUAL = '#0F766E';
const LINK = '#6B6375';

interface Row { kind: 'stage' | 'task' | 'summary' | 'sub'; y: number; task?: ProjectTask; stage?: any; start?: string | null; end?: string | null }

const at = (s: string) => new Date(s + 'T00:00:00');
const startOf = (t: ProjectTask) => cleanDay(t.startDate) || cleanDay(t.endDate) || cleanDay(t.dueDate);
const endOf = (t: ProjectTask) => cleanDay(t.endDate) || cleanDay(t.dueDate) || cleanDay(t.startDate);

/**
 * Nov 28 deck (slides 42, 44-45): the project Gantt.
 * - Projected bars from the planned dates, with the actual dates as a thin bar under them.
 * - Milestones (progress / inspection) as diamonds.
 * - A task with subtasks is a summary task: a bracket over its subtasks' span, subtasks under it.
 * - Relationship lines with arrows for End→Start, Start→Start and End→End links; the date line marks today.
 * - Deactivated tasks stay in the list but are left off the chart.
 */
export function ScheduleGantt({ stages, filtered, onOpen, isDone, allTasks }: {
  stages: any[];
  filtered: { task: ProjectTask; stage: any }[];
  onOpen: (id: string) => void;
  isDone: (t: ProjectTask) => boolean;
  allTasks: ProjectTask[];
}) {
  const live = (t: ProjectTask) => !t.deactivated && !t.archivedAt;
  const subsOf = (id: string) => allTasks.filter((t) => t.parentId === id && live(t));
  const off = filtered.filter((r) => r.task.deactivated).length;

  // Lay the rows out top to bottom.
  const rows: Row[] = [];
  let y = HEAD_H;
  let undated = 0;
  for (const stage of stages) {
    const mine = filtered.filter((r) => r.stage.key === stage.key && live(r.task));
    if (!mine.length) continue;
    const headerAt = rows.length;
    rows.push({ kind: 'stage', y, stage }); y += STAGE_H;
    for (const { task } of mine) {
      const subs = subsOf(task.id);
      const dates = [task, ...subs].flatMap((t) => [startOf(t), endOf(t)]).filter(Boolean) as string[];
      if (!dates.length) { undated++; continue; }
      if (subs.length) {
        rows.push({ kind: 'summary', y, task, stage, start: dates.reduce((a, b) => (a < b ? a : b)), end: dates.reduce((a, b) => (a > b ? a : b)) }); y += ROW_H;
        for (const st of subs) { rows.push({ kind: 'sub', y, task: st, stage, start: startOf(st), end: endOf(st) }); y += ROW_H; }
      } else {
        rows.push({ kind: 'task', y, task, stage, start: startOf(task), end: endOf(task) }); y += ROW_H;
      }
    }
    // No dated task in this stage: drop its header so it doesn't show as an empty row.
    if (rows.length === headerAt + 1) { rows.pop(); y -= STAGE_H; }
  }
  const height = y;

  // The chart's span: every date shown, today, and a little either side.
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const all = rows.flatMap((r) => [r.start, r.end, r.task?.actualStart, r.task?.actualEnd]).filter(Boolean).map((d) => at(d as string));
  let from = new Date(today); from.setDate(from.getDate() - 14);
  let to = new Date(today); to.setDate(to.getDate() + 28);
  for (const d of all) { if (d < from) from = new Date(d); if (d > to) to = new Date(d); }
  from.setDate(from.getDate() - 3); to.setDate(to.getDate() + 5);
  const days: Date[] = [];
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  const idx = (s: string | Date) => Math.round(((typeof s === 'string' ? at(s) : s).getTime() - from.getTime()) / 86400000);
  const xL = (s: string) => idx(s) * DAY_W;
  const xR = (s: string) => (idx(s) + 1) * DAY_W;
  const todayX = idx(today) * DAY_W + DAY_W / 2;
  const width = days.length * DAY_W;

  // Where each bar sits, for the relationship lines.
  const place = new Map<string, { y: number; l: number; r: number }>();
  for (const r of rows) {
    if (!r.task || !r.start || !r.end) continue;
    const ms = isMilestone(r.task);
    place.set(r.task.id, { y: r.y + ROW_H / 2 - 4, l: ms ? xL(r.start) + DAY_W / 2 - 7 : xL(r.start), r: ms ? xL(r.start) + DAY_W / 2 + 7 : xR(r.end) });
  }
  const arrows: { key: string; d: string; title: string }[] = [];
  for (const r of rows) {
    if (!r.task) continue;
    const me = place.get(r.task.id);
    if (!me) continue;
    for (const l of linksOf(r.task)) {
      const p = place.get(l.id);
      if (!p) continue;
      const lag = l.lag ? ` ${l.lag > 0 ? '+' : ''}${l.lag}d` : '';
      const title = `${allTasks.find((t) => t.id === l.id)?.title || ''} → ${r.task.title} (${l.type === 'FS' ? 'End→Start' : l.type === 'SS' ? 'Start→Start' : 'End→End'}${lag})`;
      let d: string;
      if (l.type === 'SS') { const x = Math.min(p.l, me.l) - 8; d = `M${p.l},${p.y} H${x} V${me.y} H${me.l - 1}`; }
      else if (l.type === 'FF') { const x = Math.max(p.r, me.r) + 8; d = `M${p.r},${p.y} H${x} V${me.y} H${me.r + 1}`; }
      else { const x = p.r + 8; d = me.l - 1 >= x ? `M${p.r},${p.y} H${x} V${me.y} H${me.l - 1}` : `M${p.r},${p.y} H${x} V${me.y - ROW_H / 2 + 2} H${me.l - 10} V${me.y} H${me.l - 1}`; }
      arrows.push({ key: `${l.id}-${r.task.id}`, d, title });
    }
  }

  const legend = (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11, color: 'var(--muted)', marginBottom: 10, alignItems: 'center' }}>
      <span><span style={{ display: 'inline-block', width: 18, height: 9, borderRadius: 3, background: ACCENT, verticalAlign: 'middle' }} /> Projected</span>
      <span><span style={{ display: 'inline-block', width: 18, height: 4, borderRadius: 2, background: ACTUAL, verticalAlign: 'middle' }} /> Actual</span>
      <span><span style={{ display: 'inline-block', width: 9, height: 9, background: ACCENT, transform: 'rotate(45deg)', verticalAlign: 'middle' }} /> Progress milestone</span>
      <span><span style={{ display: 'inline-block', width: 9, height: 9, background: '#C2410C', transform: 'rotate(45deg)', verticalAlign: 'middle' }} /> Inspection milestone</span>
      <span><span style={{ display: 'inline-block', width: 18, height: 5, background: 'var(--ink)', verticalAlign: 'middle' }} /> Summary task</span>
      <span>→ Link</span>
      <span><span style={{ display: 'inline-block', width: 2, height: 12, background: '#B4232A', verticalAlign: 'middle' }} /> Today</span>
    </div>
  );

  return (
    <div style={{ padding: '18px 26px 28px', background: 'var(--surface)' }}>
      {legend}
      {(undated > 0 || off > 0) && (
        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 10 }}>
          {[undated > 0 && `${undated} task${undated === 1 ? '' : 's'} with no dates aren't shown`, off > 0 && `${off} deactivated task${off === 1 ? ' is' : 's are'} left off the chart`].filter(Boolean).join(' · ')}.
        </div>
      )}
      {rows.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--muted)', padding: '18px 0' }}>Tasks show on the chart once they have dates.</div>
      ) : (
      <div style={{ display: 'flex', border: '1px solid rgba(var(--rgb-shade), .09)', borderRadius: 'var(--r-14)', overflow: 'hidden' }}>
        <div style={{ width: SIDE_W, flexShrink: 0, borderRight: '1px solid rgba(var(--rgb-shade), .08)' }}>
          <div style={{ height: HEAD_H, borderBottom: '1px solid rgba(var(--rgb-shade), .08)', background: 'var(--c-f7f3ea)' }} />
          {rows.map((r) => r.kind === 'stage' ? (
            <div key={'s-' + r.stage.key} style={{ height: STAGE_H, display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', background: 'var(--panel)', fontSize: 11, fontWeight: 700, color: 'var(--ink)' }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: r.stage.colors?.dot || ACCENT }} />
              {r.stage.name}
            </div>
          ) : (
            <div key={r.task!.id} onClick={() => onOpen(r.kind === 'sub' ? r.task!.parentId! : r.task!.id)} title={r.task!.title}
              style={{ height: ROW_H, display: 'flex', alignItems: 'center', gap: 5, padding: `0 10px 0 ${r.kind === 'sub' ? 26 : 10}px`, fontSize: r.kind === 'sub' ? 11.5 : 12, fontWeight: r.kind === 'summary' ? 700 : 500, color: 'var(--ink)', cursor: 'pointer', overflow: 'hidden', whiteSpace: 'nowrap', borderTop: '1px solid rgba(var(--rgb-shade), .04)', boxSizing: 'border-box' }}>
              {r.kind === 'summary' && <span aria-hidden>▾</span>}
              {isMilestone(r.task!) && <span aria-hidden style={{ color: r.task!.taskType === 'inspection' ? '#C2410C' : ACCENT }}>◆</span>}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.task!.title}</span>
            </div>
          ))}
        </div>
        <div style={{ overflowX: 'auto', flex: 1 }}>
          <div style={{ position: 'relative', width, height }}>
            <div style={{ display: 'flex', height: HEAD_H, borderBottom: '1px solid rgba(var(--rgb-shade), .08)', background: 'var(--c-f7f3ea)' }}>
              {days.map((d) => (
                <div key={localISO(d)} style={{ width: DAY_W, flexShrink: 0, textAlign: 'center', fontSize: 9, color: '#9c96a4', paddingTop: 4, borderRight: '1px solid rgba(var(--rgb-shade), .04)' }}>
                  {d.getDate() === 1 || d.getDay() === 0 ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : d.getDate()}
                </div>
              ))}
            </div>
            {rows.map((r) => {
              if (r.kind === 'stage') return <div key={'s-' + r.stage.key} style={{ position: 'absolute', top: r.y, left: 0, right: 0, height: STAGE_H, background: 'var(--panel)' }} />;
              const t = r.task!;
              const box: React.CSSProperties = { position: 'absolute', top: r.y, left: 0, right: 0, height: ROW_H, borderTop: '1px solid rgba(var(--rgb-shade), .04)' };
              if (!r.start || !r.end) return <div key={t.id} style={box} />;
              const color = isDone(t) ? 'var(--c-16a34a)' : r.stage?.colors?.dot || ACCENT;
              const open = () => onOpen(r.kind === 'sub' ? t.parentId! : t.id);
              const aS = cleanDay(t.actualStart), aE = cleanDay(t.actualEnd) || (aS && !isDone(t) ? localISO(today) : null);
              return (
                <div key={t.id} style={box}>
                  {r.kind === 'summary' ? (
                    <div onClick={open} title={`${t.title} (summary)`} style={{ position: 'absolute', left: xL(r.start), width: Math.max(DAY_W, xR(r.end) - xL(r.start)), top: 10, height: 7, background: 'var(--ink)', cursor: 'pointer' }}>
                      <span style={{ position: 'absolute', left: 0, top: 7, borderLeft: '5px solid var(--ink)', borderBottom: '6px solid transparent' }} />
                      <span style={{ position: 'absolute', right: 0, top: 7, borderRight: '5px solid var(--ink)', borderBottom: '6px solid transparent' }} />
                    </div>
                  ) : isMilestone(t) ? (
                    <div onClick={open} title={`${t.title} — ${t.taskType === 'inspection' ? 'inspection' : 'progress'} milestone`}
                      style={{ position: 'absolute', left: xL(r.start) + DAY_W / 2 - 7, top: 6, width: 14, height: 14, transform: 'rotate(45deg)', background: t.taskType === 'inspection' ? '#C2410C' : ACCENT, cursor: 'pointer', borderRadius: 2 }} />
                  ) : (
                    <div onClick={open} title={t.title}
                      style={{ position: 'absolute', left: xL(r.start), width: Math.max(DAY_W, xR(r.end) - xL(r.start)), top: 5, height: 16, borderRadius: 5, cursor: 'pointer', background: color, opacity: t.taskType === 'unscheduled' ? 0.6 : isDone(t) ? 0.85 : 1, border: t.taskType === 'unscheduled' ? '1px dashed var(--ink)' : undefined }} />
                  )}
                  {aS && aE && r.kind !== 'summary' && (
                    <div title={`Actual: ${aS} → ${cleanDay(t.actualEnd) || 'ongoing'}`} style={{ position: 'absolute', left: xL(aS), width: Math.max(6, xR(aE) - xL(aS)), top: 24, height: 5, borderRadius: 3, background: ACTUAL }} />
                  )}
                </div>
              );
            })}
            <svg width={width} height={height} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }} aria-hidden>
              <defs>
                <marker id="gantt-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0,0 L8,4 L0,8 z" fill={LINK} />
                </marker>
              </defs>
              {arrows.map((a) => (
                <path key={a.key} d={a.d} fill="none" stroke={LINK} strokeWidth={1.2} markerEnd="url(#gantt-arrow)"><title>{a.title}</title></path>
              ))}
            </svg>
            <div title="Today" style={{ position: 'absolute', top: 0, height, left: todayX, width: 1.5, background: '#B4232A' }} />
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
