'use client';

import { useCallback, useEffect, useState } from 'react';
import { KPI_BRANCHES } from '@/lib/types';
import type { KpiTree, BranchNode, SaNode, KpiCell, KpiLeaderboard } from '@/lib/kpi';
import {
  KPI_DEFINITIONS, KpiWeekSummary, EXCLUDED_FROM_OVERALL, DEFAULT_KPI_TARGET, targetOf,
} from '@/lib/types';

const BRANCH_COLORS: Record<string, string> = {
  Dubai: '#78C41A', Ajman: '#3B82F6', Sharjah: '#F59E0B',
  'Abu Dhabi': '#8B5CF6', 'Al Ain': '#EF4444', 'EV Hub': '#EC4899', Qatar: '#06B6D4',
};

const LOW_VOLUME = 5;      // fewer applicable records than this gets an n=X badge

/** How far below its target a KPI may fall before amber turns red. */
const AMBER_SPAN = 15;

/**
 * Achievement bands, relative to the KPI's own target. Bars are painted at full
 * strength via inline styles rather than utility classes, so a stray token in
 * the Tailwind config can never wash one of them out again.
 *
 * At the default target of 90 the cut-offs are the familiar 90 / 75.
 */
function band(pct: number | null, target: number = DEFAULT_KPI_TARGET): { text: string; hex: string } {
  if (pct === null) return { text: 'text-ink-muted', hex: '#c2c7bf' };
  if (pct >= target) return { text: 'text-evs-green-dark', hex: '#78C41A' };
  if (pct >= target - AMBER_SPAN) return { text: 'text-amber-600', hex: '#f5a300' };
  return { text: 'text-danger', hex: '#e53e3e' };
}

// Grouping comes from the shared definitions, so the page can't drift from them.
const GROUP_OF: Record<number, string> = Object.fromEntries(KPI_DEFINITIONS.map((d) => [d.id, d.group]));
const GROUP_ORDER: string[] = [...new Set(KPI_DEFINITIONS.map((d) => d.group as string))];

/**
 * The two KPIs nobody performs (7, Awaiting labour; 9, Weekly closure rate).
 * They reach no individual, so they appear at branch and company level only,
 * under a heading of their own rather than in their definition group.
 */
const BRANCH_ONLY_IDS: readonly number[] = [7, 9];
const BRANCH_ONLY_NOTE = 'No individual is scored on these — nobody performs them, so they are a reading for the branch rather than a score for a person.';

const fmtPct = (p: number | null) => (p === null ? 'N/A' : `${p.toFixed(1)}%`);

function fmtWeek(start: string, end: string) {
  const f = (d: string, withYear = false) =>
    new Date(d + 'T00:00:00').toLocaleDateString('en-GB', {
      day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}),
    });
  return `${f(start)} – ${f(end, true)}`;
}

/** Recent week-start Saturdays, newest first. */
function recentWeekStarts(count = 12): string[] {
  const now = new Date(Date.now() + 4 * 3600 * 1000);
  const back = (now.getUTCDay() - 6 + 7) % 7;
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - back);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - 7);
  }
  return out;
}

function Delta({ value, className = '' }: { value: number | null; className?: string }) {
  if (value === null || Math.abs(value) < 0.05) {
    return <span className={`text-[11px] text-ink-muted tabular-nums ${className}`}>—</span>;
  }
  const up = value > 0;
  return (
    <span className={`text-[11px] font-semibold tabular-nums ${up ? 'text-evs-green-dark' : 'text-danger'} ${className}`}>
      {up ? '▲' : '▼'} {Math.abs(value).toFixed(1)}
    </span>
  );
}

function AlertIcon({ className = '' }: { className?: string }) {
  return (
    <svg className={`h-3.5 w-3.5 shrink-0 text-danger ${className}`} viewBox="0 0 20 20" fill="currentColor" aria-label="Critical">
      <path fillRule="evenodd" d="M9.4 2.6a.7.7 0 011.2 0l7.2 13a.7.7 0 01-.6 1H2.8a.7.7 0 01-.6-1l7.2-13zM10 7a.8.8 0 00-.8.8v3.4a.8.8 0 001.6 0V7.8A.8.8 0 0010 7zm0 8a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
    </svg>
  );
}

// ── KPI row ────────────────────────────────────────────────────────
function KpiRow({ cell, delta, expandable = false }: {
  cell: KpiCell;
  delta: number | null;
  expandable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const target = targetOf(cell.id);
  const b = band(cell.pct, target);
  const lowVolume = cell.applicable > 0 && cell.applicable < LOW_VOLUME;

  return (
    <div id={`kpi-${cell.id}`} className="px-4 py-2.5 border-b border-border last:border-b-0">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="text-[13px] font-semibold truncate text-ink" title={cell.name}>
            {cell.name}
          </span>
          {/* Every KPI that has a note shows it, not only the snapshot pair. The
              engine writes one for all 21; rendering it for two meant a person
              asked to account for a score could not see how it was measured. */}
          {(cell.note || cell.snapshot) && (
            <span className="text-ink-muted cursor-help text-[11px]"
              title={cell.note || 'Point-in-time: reflects open ROs right now, not the selected week.'}>ⓘ</span>
          )}
          {/* A visible badge, not just the hover: these two ignore the week
              selector, and a hover tooltip survives neither a screenshot nor a
              printout — which is how this number reaches most people. */}
          {cell.snapshot && (
            <span className="text-[10px] font-semibold text-ink-muted bg-surface border border-border rounded px-1.5 py-0.5 shrink-0"
              title="Point-in-time: reflects open ROs right now, not the selected week — not suitable for weekly scoring.">not this week</span>
          )}
          {lowVolume && (
            <span className="text-[10px] font-semibold text-ink-muted bg-surface border border-border rounded px-1.5 py-0.5 shrink-0"
              title="Low volume — small sample, read with care">n={cell.applicable}</span>
          )}
          {EXCLUDED_FROM_OVERALL.includes(cell.id) && (
            <span className="text-[10px] font-semibold text-ink-muted bg-surface border border-border rounded px-1.5 py-0.5 shrink-0"
              title="Shown for reference — not included in the overall achievement">not in overall</span>
          )}
        </span>

        <span className="flex-1 min-w-[8px]" />

        <Delta value={delta} className="w-12 text-right" />
        <span className="text-[11px] text-ink-muted tabular-nums w-14 text-right">
          {cell.compliant}/{cell.applicable}
        </span>
        {target !== DEFAULT_KPI_TARGET && (
          <span className="text-[11px] text-ink-muted tabular-nums shrink-0"
            title={`This KPI is judged against ${target}%, not the general ${DEFAULT_KPI_TARGET}%`}>target {target}%</span>
        )}
        <span className={`text-sm font-bold tabular-nums w-16 text-right ${b.text}`}>
          {cell.pct === null ? '—' : fmtPct(cell.pct)}
        </span>
      </div>

      <div className="h-1.5 bg-border rounded-full overflow-hidden mt-2">
        <div
          className="h-full rounded-full transition-all"
          style={{
            background: b.hex,
            // Nothing applicable runs the full width in grey — the row still reads
            // as complete without claiming a score it never earned.
            width: cell.pct === null ? '100%' : `${Math.min(cell.pct, 100)}%`,
            minWidth: (cell.pct ?? 0) > 0 ? 3 : 0,
          }}
        />
      </div>

      {expandable && cell.violations.length > 0 && (
        <div className="mt-1.5">
          <button onClick={() => setOpen((v) => !v)} className="text-[11px] font-semibold text-evs-green-dark hover:underline cursor-pointer">
            {open ? 'Hide' : 'View'} {cell.violations.length}{cell.violations.length === 50 ? '+' : ''} violation{cell.violations.length !== 1 ? 's' : ''}
          </button>
          {open && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {cell.violations.map((v) => (
                <code key={v} className="text-[11px] bg-surface border border-border rounded px-1.5 py-0.5 text-ink-soft select-all">{v}</code>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Grouped by KPI group ───────────────────────────────────────────
/** One card per KPI group, in definition order; a group with no cells is skipped. */
function GroupCards({ cells, deltaFor, expandable }: {
  cells: KpiCell[];
  deltaFor: (id: number) => number | null;
  expandable: boolean;
}) {
  const cards = GROUP_ORDER
    .map((group) => ({ group, all: cells.filter((c) => GROUP_OF[c.id] === group) }))
    .filter((c) => c.all.length > 0);
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {cards.map(({ group, all }, i) => {
        // An odd number of cards leaves the last one alone on its row —
        // let it run full width rather than sit next to a gap.
        const wide = cards.length % 2 === 1 && i === cards.length - 1;
        // Worst-first within the group; unmeasured KPIs sink to the bottom.
        const ordered = [...all].sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
        return (
          <div key={group} className={`border border-border rounded-lg overflow-hidden bg-white ${wide ? 'lg:col-span-2' : ''}`}>
            <div className="bg-surface border-b border-border px-4 py-2 flex items-center gap-2">
              <span className="w-1 h-3.5 rounded-full bg-evs-green shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider text-ink">{group}</span>
              <span className="text-[11px] text-ink-muted ml-auto">{all.length} KPI{all.length !== 1 ? 's' : ''}</span>
            </div>
            {ordered.map((c) => (
              <KpiRow key={c.id} cell={c} delta={deltaFor(c.id)} expandable={expandable} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The KPI rows a node carries, grouped by each KPI's own definition group, with
 * the branch-only readings (7 and 9) split out under their own heading. Renders
 * whatever cells the node has — which KPIs a person owns is the engine's call.
 */
function KpiGroups({ cells, deltaFor, expandable = false }: {
  cells: KpiCell[];
  deltaFor: (id: number) => number | null;
  expandable?: boolean;
}) {
  const scored = cells.filter((c) => !BRANCH_ONLY_IDS.includes(c.id));
  const branchOnly = cells.filter((c) => BRANCH_ONLY_IDS.includes(c.id));

  return (
    <div className="mb-4">
      {scored.length > 0 && <GroupCards cells={scored} deltaFor={deltaFor} expandable={expandable} />}
      {branchOnly.length > 0 && (
        <div className={scored.length > 0 ? 'mt-8' : ''}>
          <div className="flex items-baseline flex-wrap gap-x-2 pb-2 mb-3 border-b border-border">
            <span className="w-1 h-4 rounded-full shrink-0 bg-border" />
            <span className="text-[13px] font-black uppercase tracking-[0.18em] text-ink-muted">Branch only</span>
          </div>
          <p className="text-[11px] text-ink-muted mb-3">{BRANCH_ONLY_NOTE}</p>
          <GroupCards cells={branchOnly} deltaFor={deltaFor} expandable={expandable} />
        </div>
      )}
    </div>
  );
}

// ── Top performers ─────────────────────────────────────────────────
/**
 * The top people of every KPI branch by overall score, shown to everyone who
 * can open the tab. Name and score only — the server sends nothing more — and
 * no click-through: a restricted user can see who leads, not their KPIs.
 */
function TopPerformers({ board }: { board: KpiLeaderboard }) {
  return (
    <div className="mb-4">
      <div className="text-sm font-bold uppercase tracking-wide text-ink-muted mb-3">Top performers</div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {board.map(({ branch, people }) => (
          <div key={branch} className="bg-white rounded-lg shadow-sm overflow-hidden">
            <div className="bg-surface border-b border-border px-4 py-2 flex items-center gap-2">
              <span className="w-1 h-3.5 rounded-full bg-evs-green shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider text-ink">{branch}</span>
            </div>
            {people.length === 0 ? (
              <div className="px-4 py-2.5 text-[11px] text-ink-muted">No scores yet this week</div>
            ) : (
              people.map((p, i) => (
                <div key={`${i}-${p.name}`} className="px-4 py-2.5 border-b border-border last:border-b-0 flex items-center gap-3">
                  <span className="text-[11px] font-bold text-ink-muted tabular-nums w-5 shrink-0">#{i + 1}</span>
                  <span className="text-[13px] font-semibold text-ink truncate flex-1" title={p.name}>{p.name}</span>
                  <span className={`text-sm font-bold tabular-nums w-16 text-right shrink-0 ${band(p.achievement).text}`}>{fmtPct(p.achievement)}</span>
                </div>
              ))
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────
type TreeWithHistory = KpiTree & {
  history?: KpiWeekSummary[];
  /**
   * Set when the user sees one KPI person's KPIs only (Admin → Users → KPIs).
   * The server has already narrowed the tree to that person's cards, so the
   * page shows the hero and those cards and hides every comparison.
   */
  person?: { odooUserId: number; name: string } | null;
  /** Every KPI branch's top people, name and overall score only; absent hides the section. */
  leaderboard?: KpiLeaderboard;
  /**
   * Set when the user may not see company-wide figures (anyone but the owner
   * and Admin, on "All KPIs"). The server has emptied the company level and its
   * history, so the page shows no company hero, KPI lines or deltas.
   */
  companyHidden?: boolean;
  /**
   * Every KPI branch's name, achievement and week-on-week delta (points), sent
   * only with companyHidden. The Branch Leaderboard ranks from it; only the
   * branches in `branches` can be drilled into.
   */
  branchBoard?: { name: string; achievement: number | null; delta: number | null }[];
  /**
   * Admin only: the KPIs an admin has chosen per person, keyed by Odoo user id
   * (as a string). A person with no key is on Automatic (from Odoo).
   */
  assignments?: Record<string, number[]>;
  /** Admin only: the KPIs switched on in the configuration. */
  enabledKpis?: number[];
};

// ── Admin: choose a person's KPIs ──────────────────────────────────
function KpiAssignPanel({ odooUserId, name, enabledKpis, saved, currentIds, onCancel, onSaved }: {
  odooUserId: number;
  name: string;
  enabledKpis: number[];
  saved: number[] | undefined;
  currentIds: number[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [mode, setMode] = useState<'auto' | 'custom'>(saved ? 'custom' : 'auto');
  const [ticked, setTicked] = useState<Set<number>>(() => new Set(saved ?? currentIds));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const choosable = enabledKpis.filter((id) => !BRANCH_ONLY_IDS.includes(id));
  const groups = GROUP_ORDER
    .map((g) => ({
      group: g,
      defs: KPI_DEFINITIONS.filter((d) => d.group === g && choosable.includes(d.id)),
    }))
    .filter((g) => g.defs.length > 0);

  const toggle = (id: number) => setTicked((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  async function save() {
    setSaving(true); setErr('');
    try {
      const kpiIds = mode === 'auto'
        ? null
        : [...ticked].filter((id) => choosable.includes(id)).sort((a, b) => a - b);
      const res = await fetch('/api/kpi/assignments', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ odooUserId, kpiIds }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        setErr(body?.error || res.statusText || `Request failed (${res.status})`);
        return;
      }
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setSaving(false); }
  }

  return (
    <div className="bg-white rounded-lg shadow-sm p-5 mb-4">
      <h2 className="text-sm font-semibold text-ink">KPIs for {name}</h2>
      <p className="text-xs text-ink-muted mt-1">
        Applies in every branch this person appears in. A KPI left unticked still counts for the branch, but not on this person&apos;s card.
      </p>

      <div className="mt-4 space-y-2 text-sm text-ink">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="radio" name={`kpi-mode-${odooUserId}`} checked={mode === 'auto'}
            onChange={() => setMode('auto')} disabled={saving} />
          Automatic — from what they do in Odoo
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="radio" name={`kpi-mode-${odooUserId}`} checked={mode === 'custom'}
            onChange={() => setMode('custom')} disabled={saving} />
          Choose KPIs
        </label>
      </div>

      {mode === 'custom' && (
        <div className="mt-4">
          <div className="flex items-center gap-3 text-xs">
            <button type="button" disabled={saving}
              onClick={() => setTicked(new Set(choosable))}
              className="text-evs-green-dark hover:underline cursor-pointer disabled:opacity-50">Select all</button>
            <span className="text-ink-muted">/</span>
            <button type="button" disabled={saving}
              onClick={() => setTicked(new Set())}
              className="text-evs-green-dark hover:underline cursor-pointer disabled:opacity-50">Clear</button>
          </div>
          <div className="mt-3 space-y-4">
            {groups.map(({ group, defs }) => (
              <div key={group}>
                <div className="text-xs font-semibold text-ink-muted uppercase tracking-wide">{group}</div>
                <div className="mt-1.5 space-y-1">
                  {defs.map((d) => (
                    <label key={d.id} className="flex items-center gap-2 text-sm text-ink cursor-pointer">
                      <input type="checkbox" checked={ticked.has(d.id)}
                        onChange={() => toggle(d.id)} disabled={saving} />
                      {d.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center gap-2">
        <button type="button" onClick={save} disabled={saving}
          className="px-4 py-1.5 bg-evs-green text-white text-sm font-bold rounded-md hover:bg-evs-green-dark transition-colors cursor-pointer disabled:opacity-50">
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}
          className="text-xs font-semibold px-3 py-1.5 rounded border border-border text-ink-muted hover:border-evs-green hover:text-evs-green-dark transition-colors cursor-pointer disabled:opacity-50">
          Cancel
        </button>
      </div>
      {err && <p className="mt-2 text-xs text-danger">{err}</p>}
      <p className="mt-2 text-xs text-ink-muted">Saving recalculates this week&apos;s KPIs, which can take a minute.</p>
    </div>
  );
}

export function KpiClient({ isAdmin }: { isAdmin: boolean }) {
  const weeks = recentWeekStarts();
  const [week, setWeek] = useState(weeks[0]);
  const [tree, setTree] = useState<TreeWithHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [branch, setBranch] = useState<string | null>(null);
  const [sa, setSa] = useState<number | null>(null);
  // Admin: the inline "Choose KPIs" panel on the person view.
  const [choosing, setChoosing] = useState(false);
  useEffect(() => { setChoosing(false); }, [sa, branch]);

  const load = useCallback(async (w: string, refresh = false) => {
    setLoading(true); setError(''); setTree(null);
    try {
      const res = await fetch(`/api/kpi?week=${w}${refresh ? '&refresh=1' : ''}`, { credentials: 'include' });
      // Parsed defensively: a route that times out answers with Vercel's own
      // plain-text error page, and res.json() on that throws "Unexpected token
      // 'A'…" — which the catch below then showed to the user in place of the
      // actual reason. A failure has to be able to explain itself.
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const timedOut = res.status === 504 || res.status === 503;
        setError(
          body?.detail || body?.error ||
          (timedOut
            ? 'The KPI report took too long to build and the request timed out. Try again — the first load after a quiet spell is the slow one, and the rest are served from the cache.'
            : res.statusText || `Request failed (${res.status})`)
        );
        return;
      }
      if (!body) { setError('The server answered with something that was not a report.'); return; }
      setTree(body as TreeWithHistory);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(week); }, [week, load]);

  const branchNode: BranchNode | undefined = tree?.branches.find((b) => b.name === branch);
  const saNode: SaNode | undefined = branchNode?.serviceAdvisors.find((s) => s.odooUserId === sa);
  const person = tree?.person ?? null;
  // No company level for this user: branches and people only.
  const companyHidden = !!tree?.companyHidden && !person;
  // The person's own cards, one per branch they appear in.
  const personCards = person
    ? (tree?.branches ?? []).flatMap((b) =>
        b.serviceAdvisors.filter((s) => s.odooUserId === person.odooUserId).map((s) => ({ branch: b.name, card: s })))
    : [];

  // ── History-derived deltas ───────────────────────────────────────
  const history = tree?.history ?? [];
  const past = history.filter((h) => h.weekStart !== tree?.week.start);
  const prev = past.length ? past[past.length - 1] : null;

  const companyDelta = !companyHidden && prev && tree?.company.achievement != null && prev.company.achievement != null
    ? tree.company.achievement - prev.company.achievement : null;

  const branchDelta = (name: string) => {
    const now = tree?.branches.find((b) => b.name === name)?.achievement;
    const before = prev?.branches?.[name]?.achievement;
    return now != null && before != null ? now - before : null;
  };

  // KPI history is company-wide at level 1, branch-scoped once drilled in.
  const currentCells = () => (branch ? branchNode?.kpis : tree?.company.kpis) ?? [];
  const kpiDelta = (id: number) => {
    const cur = currentCells().find((c) => c.id === id)?.pct;
    const before = branch ? prev?.branches?.[branch]?.kpis?.[String(id)] : prev?.company.kpis?.[String(id)];
    return cur != null && before != null ? cur - before : null;
  };

  const scrollToKpi = (id: number) =>
    document.getElementById(`kpi-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  return (
    <>
      {/* Controls */}
      <div className="bg-white rounded-lg p-4 mb-4 shadow-sm flex flex-wrap items-center gap-3">
        <span className="text-sm font-bold text-ink shrink-0">Week:</span>
        <select value={week} onChange={(e) => { setWeek(e.target.value); setBranch(null); setSa(null); }}
          className="text-sm border border-border rounded px-3 py-1.5 text-ink bg-white">
          {weeks.map((w, i) => {
            const end = new Date(w + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + 6);
            return <option key={w} value={w}>{fmtWeek(w, end.toISOString().slice(0, 10))}{i === 0 ? ' (current)' : ''}</option>;
          })}
        </select>
        <span className="flex-1" />
        {tree && (
          <span className="text-xs text-ink-muted">
            Updated {new Date(tree.generatedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
        {isAdmin && (
          <button onClick={() => load(week, true)} disabled={loading}
            className="text-xs font-semibold px-3 py-1.5 rounded border border-border text-ink-muted hover:border-evs-green hover:text-evs-green-dark transition-colors cursor-pointer disabled:opacity-50">
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      </div>

      {/* Breadcrumb */}
      {(branch || sa) && (
        <div className="flex items-center gap-2 mb-4 text-sm">
          <button onClick={() => { setBranch(null); setSa(null); }} className="text-evs-green-dark font-semibold hover:underline cursor-pointer">KPI</button>
          {branch && !person && <><span className="text-ink-muted">/</span>
            <button onClick={() => setSa(null)} className={sa ? 'text-evs-green-dark font-semibold hover:underline cursor-pointer' : 'text-ink font-semibold'}>{branch}</button></>}
          {saNode && <><span className="text-ink-muted">/</span><span className="text-ink font-semibold">{saNode.name}</span></>}
        </div>
      )}

      {loading && <div className="bg-white rounded-lg p-8 text-center text-sm text-ink-muted shadow-sm">Loading live KPI data from Odoo…</div>}
      {error && !loading && (
        <div className="bg-white rounded-lg p-6 shadow-sm border-l-4 border-danger">
          <div className="font-bold text-danger mb-1">Could not load KPIs</div>
          <div className="text-sm text-ink-muted">{error}</div>
        </div>
      )}

      {tree && !loading && person && !branchNode && personCards.length === 0 && (
        <>
          <div className="bg-white rounded-lg p-6 text-sm text-ink-muted shadow-sm mb-4">No KPIs for you this week.</div>
          {tree.leaderboard && <TopPerformers board={tree.leaderboard} />}
        </>
      )}

      {tree && !loading && (
        <>
          {/* ── Level 1 — overview ── For one person: the hero (their own
              achievement) and their own cards; every comparison is hidden. */}
          {!branchNode && (!person || personCards.length > 0) && (
            <>
              <div className="grid lg:grid-cols-2 gap-4 mb-4">
                {/* Company achievement — or, with the company level withheld, just
                    the week and the branches shown, in the same hero styling. */}
                {companyHidden ? (
                <div className="rounded-lg p-6 shadow-sm flex flex-col justify-between"
                  style={{ background: 'linear-gradient(135deg,#0d1f08 0%,#1a3a0d 60%,#0f2a09 100%)' }}>
                  <div className="text-xs text-white/45">
                    <span className="uppercase tracking-widest text-white/50">KPI</span> · {fmtWeek(tree.week.start, tree.week.end)} · {tree.branches.length >= KPI_BRANCHES.length ? 'all branches' : tree.branches.map((b) => b.name).join(', ')}
                  </div>
                </div>
                ) : (
                <div className="rounded-lg p-6 shadow-sm flex flex-col justify-between"
                  style={{ background: 'linear-gradient(135deg,#0d1f08 0%,#1a3a0d 60%,#0f2a09 100%)' }}>
                  <div className="text-xs uppercase tracking-widest text-white/50">{person ? 'KPI Achievement' : 'Company KPI Achievement'}</div>
                  <div className="flex items-end gap-4 mt-3 flex-wrap">
                    <span className="text-5xl font-black tabular-nums leading-none"
                      style={{ color: band(tree.company.achievement).hex }}>
                      {tree.company.achievement === null ? 'N/A' : `${tree.company.achievement.toFixed(1)}%`}
                    </span>
                    {companyDelta !== null && (
                      <span className={`text-sm font-bold tabular-nums pb-1 ${companyDelta >= 0 ? 'text-evs-green' : 'text-danger'}`}>
                        {companyDelta >= 0 ? '▲' : '▼'} {Math.abs(companyDelta).toFixed(1)} vs last week
                      </span>
                    )}
                  </div>
                  <div className="text-white/45 text-xs mt-4">{fmtWeek(tree.week.start, tree.week.end)} · {person ? person.name : tree.branches.length >= KPI_BRANCHES.length ? 'all branches' : tree.branches.map((b) => b.name).join(', ')}</div>
                </div>
                )}

                {/* Needs attention */}
                {!person && (
                <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                  <div className="bg-surface border-b border-border px-4 py-2 flex items-center gap-2">
                    <AlertIcon />
                    <span className="text-xs font-bold uppercase tracking-wider text-ink">Needs Attention</span>
                  </div>
                  <div className={`grid ${companyHidden ? '' : 'sm:grid-cols-2'} divide-y sm:divide-y-0 sm:divide-x divide-border`}>
                    {/* Lowest KPIs are company lines: withheld with the company level. */}
                    {!companyHidden && (
                    <div className="p-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-2">Lowest KPIs</div>
                      {[...tree.company.kpis].filter((c) => c.pct !== null)
                        .sort((a, b) => (a.pct as number) - (b.pct as number)).slice(0, 3)
                        .map((c) => (
                          <button key={c.id} onClick={() => scrollToKpi(c.id)}
                            className="w-full text-left flex items-center gap-2 py-1.5 px-1 rounded hover:bg-surface cursor-pointer">
                            <span className="text-[12px] text-ink truncate flex-1">{c.name}</span>
                            <span className="text-[10px] text-ink-muted tabular-nums">{c.compliant}/{c.applicable}</span>
                            <Delta value={kpiDelta(c.id)} />
                            <span className="text-[12px] font-bold tabular-nums text-danger w-12 text-right">{fmtPct(c.pct)}</span>
                          </button>
                        ))}
                      {!tree.company.kpis.some((c) => c.pct !== null) && (
                        <div className="text-[11px] text-ink-muted py-1.5">No scored KPIs this week.</div>
                      )}
                    </div>
                    )}
                    <div className="p-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-2">Lowest Branches</div>
                      {[...tree.branches].filter((b) => b.achievement !== null)
                        .sort((a, b) => (a.achievement as number) - (b.achievement as number)).slice(0, 3)
                        .map((b) => (
                          <button key={b.name} onClick={() => { setBranch(b.name); setSa(null); }}
                            className="w-full text-left flex items-center gap-2 py-1.5 px-1 rounded hover:bg-surface cursor-pointer">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: BRANCH_COLORS[b.name] ?? '#999' }} />
                            <span className="text-[12px] text-ink truncate flex-1">{b.name}</span>
                            <span className="text-[10px] text-ink-muted tabular-nums">{b.applicableTotal}</span>
                            <Delta value={branchDelta(b.name)} />
                            <span className="text-[12px] font-bold tabular-nums text-danger w-12 text-right">{fmtPct(b.achievement)}</span>
                          </button>
                        ))}
                      {!tree.branches.some((b) => b.achievement !== null) && (
                        <div className="text-[11px] text-ink-muted py-1.5">No branch data this week.</div>
                      )}
                    </div>
                  </div>
                </div>
                )}
              </div>

              {/* Directly below the hero, above everything else, for everyone. */}
              {tree.leaderboard && <TopPerformers board={tree.leaderboard} />}

              {/* One person: their own cards, one per branch they appear in. */}
              {person && (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {personCards.map(({ branch: b, card: s }) => {
                    const sb = band(s.achievement);
                    return (
                      <button key={b} onClick={() => { setBranch(b); setSa(s.odooUserId); }}
                        className="text-left bg-white rounded-lg p-4 shadow-sm hover:shadow-md transition-all cursor-pointer border-t-2"
                        style={{ borderTopColor: sb.hex }}>
                        <div className="font-bold text-ink truncate">{s.name}</div>
                        <div className={`text-2xl font-black tabular-nums mt-1 ${sb.text}`}>{fmtPct(s.achievement)}</div>
                        <div className="text-xs text-ink-muted mt-1.5">{b} · {s.roCount} RO{s.roCount !== 1 ? 's' : ''} this week</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Branch leaderboard */}
              {!person && (
              <div className="bg-white rounded-lg shadow-sm overflow-hidden mb-4">
                <div className="bg-surface border-b border-border px-4 py-2 flex items-center gap-2">
                  <span className="w-1 h-3.5 rounded-full bg-evs-green shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider text-ink">Branch Leaderboard</span>
                  <span className="text-[11px] text-ink-muted ml-auto">best → worst · click to drill down</span>
                </div>
                {(tree.branchBoard
                  ? tree.branchBoard
                  : tree.branches.map((b) => ({ name: b.name, achievement: b.achievement, delta: branchDelta(b.name) })))
                  .slice()
                  .sort((a, b) => (b.achievement ?? -1) - (a.achievement ?? -1))
                  .map((b, i) => {
                    const bb = band(b.achievement);
                    // Drill-down only into branches this user's tree carries.
                    const open = tree.branches.some((x) => x.name === b.name);
                    const row = (
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-bold text-ink-muted tabular-nums w-5 shrink-0">#{i + 1}</span>
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: BRANCH_COLORS[b.name] ?? '#999' }} />
                        <span className={`text-[13px] font-semibold w-24 shrink-0 truncate ${open ? 'text-ink' : 'text-ink-muted'}`}>{b.name}</span>
                        <span className="hidden sm:block flex-1 h-1.5 bg-border rounded-full overflow-hidden">
                          <span className="block h-full rounded-full"
                            style={{ background: bb.hex, width: `${Math.min(b.achievement ?? 0, 100)}%` }} />
                        </span>
                        <span className="flex-1 sm:hidden" />
                        <Delta value={b.delta} className="w-14 text-right" />
                        <span className={`text-sm font-bold tabular-nums w-16 text-right ${bb.text}`}>{fmtPct(b.achievement)}</span>
                      </div>
                    );
                    return open ? (
                      <button key={b.name} onClick={() => { setBranch(b.name); setSa(null); }}
                        className="w-full text-left px-4 py-2.5 border-b border-border last:border-b-0 hover:bg-surface transition-colors cursor-pointer">
                        {row}
                      </button>
                    ) : (
                      <div key={b.name} title="You don't have access to this branch"
                        className="w-full text-left px-4 py-2.5 border-b border-border last:border-b-0 cursor-default">
                        {row}
                      </div>
                    );
                  })}
              </div>
              )}

              {!person && !companyHidden && <KpiGroups cells={tree.company.kpis} deltaFor={kpiDelta} />}
            </>
          )}

          {/* ── Level 2 — branch ── (not for one person: their branch line is their card) */}
          {branchNode && !saNode && !person && (
            <>
              <div className="bg-white rounded-lg shadow-sm p-5 mb-4 flex items-center gap-4 flex-wrap">
                <div>
                  <div className="text-xs uppercase tracking-widest text-ink-muted">{branchNode.name}</div>
                  <div className="flex items-baseline gap-3 mt-1">
                    <span className={`text-3xl font-black tabular-nums ${band(branchNode.achievement).text}`}>
                      {fmtPct(branchNode.achievement)}
                    </span>
                    <Delta value={branchDelta(branchNode.name)} />
                  </div>
                </div>
              </div>

              <KpiGroups cells={branchNode.kpis} deltaFor={kpiDelta} />

              <div className="text-sm font-bold uppercase tracking-wide text-ink-muted mb-3 mt-5">People</div>
              {branchNode.serviceAdvisors.length === 0 ? (
                <div className="bg-white rounded-lg p-6 text-sm text-ink-muted shadow-sm">
                  No people on the roster for {branchNode.name}. Add them in <strong>Admin → KPI Configuration</strong>.
                </div>
              ) : (
                /* One flat list, in the order the engine sorted it (best
                   achievement first). */
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {branchNode.serviceAdvisors.map((s) => {
                    const sb = band(s.achievement);
                    return (
                      <button key={s.odooUserId} onClick={() => setSa(s.odooUserId)}
                        className="text-left bg-white rounded-lg p-4 shadow-sm hover:shadow-md transition-all cursor-pointer border-t-2"
                        style={{ borderTopColor: sb.hex }}>
                        <div className="font-bold text-ink truncate">{s.name}</div>
                        <div className={`text-2xl font-black tabular-nums mt-1 ${sb.text}`}>{fmtPct(s.achievement)}</div>
                        <div className="text-xs text-ink-muted mt-1.5">{s.roCount} RO{s.roCount !== 1 ? 's' : ''} this week</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ── Level 3 — service advisor ── */}
          {saNode && (
            <>
              <div className="bg-white rounded-lg shadow-sm p-5 mb-4 flex items-center justify-between flex-wrap gap-3">
                <div>
                  <div className="text-lg font-bold text-ink">{saNode.name}</div>
                  <div className="text-xs text-ink-muted mt-0.5">{branchNode?.name} · {saNode.roCount} RO{saNode.roCount !== 1 ? 's' : ''} this week</div>
                  {isAdmin && tree.enabledKpis && (() => {
                    const chosen = tree.assignments?.[String(saNode.odooUserId)];
                    return (
                      <div className="text-xs text-ink-muted mt-0.5">
                        {chosen ? `KPIs: Chosen by admin (${chosen.length})` : 'KPIs: Automatic (from Odoo)'}
                      </div>
                    );
                  })()}
                </div>
                <span className="flex-1" />
                {isAdmin && tree.enabledKpis && (
                  <button onClick={() => setChoosing((v) => !v)}
                    className="text-xs font-semibold px-3 py-1.5 rounded border border-border text-ink-muted hover:border-evs-green hover:text-evs-green-dark transition-colors cursor-pointer disabled:opacity-50">
                    Choose KPIs
                  </button>
                )}
                <span className={`text-3xl font-black tabular-nums ${band(saNode.achievement).text}`}>{fmtPct(saNode.achievement)}</span>
              </div>
              {isAdmin && tree.enabledKpis && choosing && (
                <KpiAssignPanel
                  key={saNode.odooUserId}
                  odooUserId={saNode.odooUserId}
                  name={saNode.name}
                  enabledKpis={tree.enabledKpis}
                  saved={tree.assignments?.[String(saNode.odooUserId)]}
                  currentIds={saNode.kpis.map((c) => c.id)}
                  onCancel={() => setChoosing(false)}
                  onSaved={() => { setChoosing(false); load(week, true); }}
                />
              )}
              <KpiGroups cells={saNode.kpis} deltaFor={() => null} expandable />
            </>
          )}

          {/* The engine's caveats, which used to be computed and discarded. They
              belong on the page, not in the server's return value: a figure
              whose caveats cannot reach the person acting on it is not something
              anyone can be held to. Never collapsed — that is how a caveat gets
              skipped — and shown at every level, since the week and the
              configuration they describe are the same at all three. */}
          {tree.notes.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm p-5 mt-4">
              <h2 className="text-sm font-semibold text-ink">How to read these numbers</h2>
              <ul className="mt-3 space-y-1.5 list-disc pl-5 text-sm text-ink-soft">
                {tree.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </>
  );
}
