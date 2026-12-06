export const BRANCHES = ['Dubai', 'Ajman', 'Sharjah', 'Abu Dhabi', 'Al Ain', 'EV Hub', 'Qatar'] as const;
export type Branch = typeof BRANCHES[number];

/**
 * Branches that actually repair cars. EV Hub sells but has no workshop, so WIP
 * and the KPIs skip it — there is no job card to count or advisor to score.
 * The sales dashboards use the full BRANCHES list.
 */
export const WORKSHOP_BRANCHES = BRANCHES.filter((b) => b !== 'EV Hub') as readonly Branch[];

// ── Sub-branches ──────────────────────────────────────────────────────────
// Branches that operate multiple service locations. Omitted branches stay
// single-location. Keys for stored sub-values use the form `${branch}__${sub}`.
export const SUB_BRANCHES: Record<string, string[]> = {
  'Dubai':     ['Main branch', 'Emarat - Albarsha', 'Emarat - Altwar'],
  'Sharjah':   ['Main branch', 'Emarat - Muwafja'],
  'Abu Dhabi': ['Main branch', 'Almushrif'],
};
export const getSubBranches = (b: string): string[] => SUB_BRANCHES[b] ?? [];
export const hasSubBranches = (b: string): boolean => (SUB_BRANCHES[b]?.length ?? 0) > 0;
export const subKey = (branch: string, sub: string): string => `${branch}__${sub}`;

// Each dashboard sub-branch corresponds to exactly one Odoo company (the
// BRANCH_CLUSTERS spelling in lib/odoo.ts). Keys/labels mirror SUB_BRANCHES.
// Lives here, not in lib/odoo.ts, because the report pages filter by station
// in the browser and must agree with the WIP page about what a station is.
export const SUB_BRANCH_COMPANY: Record<string, Record<string, string>> = {
  'Dubai': {
    'Main branch':        'EVS ELECTRIC VEHICLE SERVICE DXB',
    'Emarat - Albarsha':  'Emarat - Albarsha',
    'Emarat - Altwar':    'Emarat - Altwar',
  },
  'Sharjah': {
    'Main branch':        'EVS ELECTRIC VEHICLE SERVICE SHARJAH',
    'Emarat - Muwafja':   'Emarat - Muwafja',
  },
  'Abu Dhabi': {
    'Main branch':        'EVS ELECTRIC VEHICLE SERVICE ABU DHABI',
    'Almushrif':          'Almushrif',
  },
};

/** The Odoo company behind a station, or null when the branch has no such station. */
export const stationCompany = (branch: string, station: string): string | null =>
  SUB_BRANCH_COMPANY[branch]?.[station] ?? null;

/**
 * The sub-branch every branch files its own site under. It is already a key in
 * both maps above; naming it keeps a third copy of the literal from drifting
 * away from them.
 */
export const MAIN_STATION = 'Main branch';

/**
 * The Odoo companies that are stations rather than main sites. Derived from
 * SUB_BRANCH_COMPANY, so adding a station there is the only edit a new station
 * needs — and 'Main branch' is itself a sub-branch, so it cannot be "every
 * company in that map".
 */
export const STATION_COMPANIES: ReadonlySet<string> = new Set(
  Object.values(SUB_BRANCH_COMPANY).flatMap((stations) =>
    Object.entries(stations)
      .filter(([station]) => station !== MAIN_STATION)
      .map(([, company]) => company),
  ),
);

/**
 * Whether an Odoo company is a station. Everything else is a main branch: each
 * branch's own site, and every company of a branch that has no stations at all.
 */
export const isStationCompany = (company: string): boolean => STATION_COMPANIES.has(company);

/**
 * Scopes that span the branches instead of naming one. Plain tokens by
 * necessity: parseScope reads anything carrying a '__' as `branch__station`.
 */
export const GROUP_SCOPES = ['branches', 'stations'] as const;
export type GroupScope = typeof GROUP_SCOPES[number];
export const isGroupScope = (scope: string): scope is GroupScope =>
  (GROUP_SCOPES as readonly string[]).includes(scope);

/** Split a WIP scope into its branch and, when present, its sub-branch. */
export function parseScope(scope: string): { branch: string | null; sub: string | null } {
  // A group scope names no branch, and carries no separator — left to the
  // fall-through below it would be read as a branch called 'branches'.
  if (scope === 'all' || isGroupScope(scope)) return { branch: null, sub: null };
  // Split on the FIRST separator only — branch and sub names carry spaces, hyphens and dots.
  const i = scope.indexOf('__');
  if (i === -1) return { branch: scope, sub: null };
  return { branch: scope.slice(0, i), sub: scope.slice(i + 2) || null };
}

/** The label a scope should show: 'All Branches', a group, the branch, or the station. */
export function scopeLabel(scope: string): string {
  if (scope === 'branches') return 'Branches';
  if (scope === 'stations') return 'Stations';
  const { branch, sub } = parseScope(scope);
  return sub ?? branch ?? 'All Branches';
}

// ── WIP metrics (7 fields shown in both WIP dashboard views) ──────────────
export const WIP_METRICS = [
  { key: 'saleOrdersToInvoice',  label: 'Sale Orders / Quotations Without Invoices', short: 'SOs to Invoice', lowerIsBetter: true,  isCurrency: false, description: 'Confirmed sale orders / quotations that still have no invoice generated — billed work not yet invoiced.' },
  { key: 'openRepairOrders',     label: 'Open Repair Orders',                         short: 'Open ROs',       lowerIsBetter: true,  isCurrency: false, description: 'Repair orders currently in progress — not cancelled and not yet completed.' },
  { key: 'warrantiesActivated',  label: 'Warranties Activated',                       short: 'Warranties',     lowerIsBetter: false, isCurrency: false, description: 'Warranties activated in the period. Higher is better.' },
  { key: 'rosWithoutQuotations', label: 'ROs Completed Without Quotations',           short: 'No Quotes',      lowerIsBetter: true,  isCurrency: false, description: 'Repair orders marked done but closed without a linked quotation / sale order.' },
  { key: 'rosWithoutTags',       label: 'ROs Without Tags',                           short: 'No Tags',        lowerIsBetter: true,  isCurrency: false, description: 'Active repair orders with no tags assigned.' },
  { key: 'quotationsNotApproved',label: 'Quotations Not Approved',                    short: 'Pend. Appr.',    lowerIsBetter: true,  isCurrency: false, description: 'Draft quotations / sale orders still awaiting approval.' },
  { key: 'rosWithoutInvoices',   label: 'Repair Orders With No Invoices',             short: 'No Invoices',    lowerIsBetter: true,  isCurrency: false, description: 'Repair orders not yet invoiced & closed (priority-matrix status is not "Invoiced & Closed", and not tagged Cancel).' },
  { key: 'repairedNotInvoiced',  label: 'Repaired But Not Invoiced',                  short: 'Repaired, Unbilled', lowerIsBetter: true, isCurrency: false, description: 'Repair work is finished (status Repaired) but the job has not reached "Invoiced & Closed" — finished work still waiting to be billed.' },
] as const;
export type WipMetricKey = typeof WIP_METRICS[number]['key'];

// ── Legacy weekly metrics (kept for backward compat with existing data) ───
export const WEEKLY_METRICS = [
  { key: 'saleOrdersToInvoice',   label: 'Sale Orders to Invoice',                lowerIsBetter: true,  isCurrency: false },
  { key: 'openRepairOrders',      label: 'Open Repair Orders',                    lowerIsBetter: true,  isCurrency: false },
  { key: 'warrantiesActivated',   label: 'Warranties Activated',                  lowerIsBetter: false, isCurrency: false },
  { key: 'rosWithoutQuotations',  label: 'ROs Completed Without Quotations',      lowerIsBetter: true,  isCurrency: false },
  { key: 'rosWithoutTags',        label: 'ROs Without Tags',                      lowerIsBetter: true,  isCurrency: false },
  { key: 'quotationsNotApproved', label: 'Quotations Not Approved on Odoo',       lowerIsBetter: true,  isCurrency: false },
  { key: 'rosWithoutInvoices',    label: 'Repair Orders With No Invoices',        lowerIsBetter: true,  isCurrency: false },
  { key: 'totalRepairOrders',     label: 'Total Repair Orders',                   lowerIsBetter: false, isCurrency: false },
  { key: 'totalInvoicedSales',    label: 'Total Invoiced Sales',                  lowerIsBetter: false, isCurrency: true  },
] as const;
export type WeeklyMetricKey = typeof WEEKLY_METRICS[number]['key'];

export const DAILY_METRICS = [
  { key: 'newSaleOrders',       label: 'New Sale Orders Created',    lowerIsBetter: false, isCurrency: false },
  { key: 'saleOrdersInvoiced',  label: 'Sale Orders Invoiced',       lowerIsBetter: false, isCurrency: false },
  { key: 'rosOpened',           label: 'Repair Orders Opened',       lowerIsBetter: false, isCurrency: false },
  { key: 'rosClosed',           label: 'Repair Orders Closed',       lowerIsBetter: false, isCurrency: false },
  { key: 'warrantiesActivated', label: 'Warranties Activated',       lowerIsBetter: false, isCurrency: false },
  { key: 'quotationsCreated',   label: 'Quotations Created',         lowerIsBetter: false, isCurrency: false },
  { key: 'quotationsApproved',  label: 'Quotations Approved',        lowerIsBetter: false, isCurrency: false },
  { key: 'invoicesIssued',      label: 'Invoices Issued',            lowerIsBetter: false, isCurrency: false },
  { key: 'invoicedSales',       label: 'Invoiced Sales',             lowerIsBetter: false, isCurrency: true  },
] as const;
export type DailyMetricKey = typeof DAILY_METRICS[number]['key'];

export type BranchValues<K extends string> = Record<K, Record<Branch, number>>;

export interface WeeklySnapshot {
  weekStarting: string;
  weekEnding: string;
  values: BranchValues<WeeklyMetricKey>;
}

export interface DailySnapshot {
  date: string;
  values: BranchValues<DailyMetricKey>;
}

// Per-sub-branch WIP numbers. Keys are `${branch}__${sub}` (see subKey()).
// Optional & additive: legacy / Odoo-synced snapshots simply omit it, and
// `values[metric][branch]` always stays the authoritative branch total.
export type WipSubValues = Record<WipMetricKey, Record<string, number>>;

// ── New: daily WIP history entry — cumulative totals since July, updated daily
export interface WipDailyEntry {
  date: string;                        // ISO date "2026-04-11"
  values: BranchValues<WipMetricKey>;  // branch totals (authoritative)
  subValues?: WipSubValues;            // optional per-sub-branch detail
}

// ── New: weekly WIP entry — this week's counts only (not cumulative), entered Thursday
export interface WipWeeklyEntry {
  weekEnding: string;                  // ISO date of the Thursday "2026-04-10"
  values: BranchValues<WipMetricKey>;  // branch totals (authoritative)
  subValues?: WipSubValues;            // optional per-sub-branch detail
}

export interface RegionalSalesEntry {
  date: string;
  branch: string;
  actualSales: number;            // TOTAL sales (authoritative overall)
  salesWithoutWarranty?: number;  // optional: portion of total that is without warranty
  notes?: string;
}

export interface RegionalBranchConfig {
  monthlyTarget: number;
  daysInMonth: number;
}

export interface RegionalData {
  weekStart: string;
  branchConfig: Record<string, RegionalBranchConfig>;
  salesLog: RegionalSalesEntry[];
}

// ── KPI section ───────────────────────────────────────────────────────────

/**
 * The branches the KPI section scores: the five UAE emirates, each one's MAIN
 * company only.
 *
 * Deliberately narrower than WORKSHOP_BRANCHES. The owner's rule is "only Odoo
 * IDs that do not have a parent company", so every station (Emarat - Altwar,
 * Emarat - Albarsha, Emarat - Muwafja, Almushrif) is out, and so are Qatar and
 * EV Hub. The main company behind each name is SUB_BRANCH_COMPANY[b][MAIN_STATION]
 * where the branch has stations, and its single BRANCH_CLUSTERS entry where it
 * does not.
 *
 * KPI-only: WIP, the sales pages and the EVHUB/CEO reports keep the wider
 * BRANCHES / WORKSHOP_BRANCHES scoping, so this list must not narrow them.
 */
export const KPI_BRANCHES: readonly Branch[] = ['Dubai', 'Ajman', 'Sharjah', 'Abu Dhabi', 'Al Ain'];

// Display order: per-job compliance first, then the "sitting too long" rules.
// `id` values are stable (they're stored in config) — only the order changes.
// Names here are threshold-free fallbacks — kpiDisplayName() builds the label
// shown in the UI from the configured thresholds, so they can never drift.
export const KPI_DEFINITIONS = [
  { id: 1, name: 'Invoice on delivery',      group: 'Delivery & invoicing', section: 'advisor', rule: 'The invoice linked to the RO must be posted within the configured time of the repair being marked Repaired.' },
  { id: 11, name: 'Delivered after repair',  group: 'Delivery & invoicing', section: 'advisor', rule: 'Delivery is measured by invoicing: the linked invoice must be posted within the configured time of the repair being marked Repaired.' },
  { id: 13, name: 'Customer follow-up',     group: 'Delivery & invoicing', section: 'advisor', rule: 'Every QA-flagged vehicle that reaches Repaired must have the service advisor follow-up screenshot uploaded.' },
  { id: 22, name: 'Ready by promised time',  group: 'Delivery & invoicing', section: 'advisor', target: 95, rule: 'The vehicle must reach Repaired by the scheduled delivery date promised to the customer.' },
  { id: 3, name: 'SO before repaired',       group: 'Quotations', section: 'workshop', rule: 'The quotation must be approved (confirmed into a sale order) before the RO moves into Under Repair.' },
  { id: 12, name: 'Quote sent to customer',  group: 'Quotations', section: 'workshop', rule: 'The quotation must reach the customer within the configured time of check-in finishing — measured from the RO entering Inspection to the quotation being created. The appendix chains each stage to the one before it, so this clock starts at check-in, not at the job card opening.' },
  { id: 4, name: 'Quote before starting repair', group: 'Quotations', section: 'workshop', rule: 'A quotation must exist before repair work starts.' },
  { id: 5, name: 'Tag on creation',          group: 'Tagging', section: 'advisor', rule: 'A tag must be added to every RO within the configured time of creation.' },
  { id: 8, name: 'Car in / out tag',         group: 'Tagging', section: 'advisor', rule: 'Every RO must carry a CAR-IN or CAR-OUT tag showing whether the vehicle is on site.' },
  { id: 2, name: 'Quote approval',           group: 'Quotations', section: 'advisor', rule: 'Quotations must not sit awaiting approval beyond the configured time. Insurance jobs are excluded — approval is the insurer\'s to give.' },
  { id: 21, name: 'Quotation approval rate', group: 'Quotations', section: 'advisor', target: 70, rule: 'Of the quotations raised, the share the customer approves. Send by Email is unused here, so an unapproved quotation stays in draft and the denominator is quotations raised. Insurance jobs are exempt.' },
  { id: 9, name: 'Weekly closure rate',      group: 'Throughput & backlog', section: 'workshop', rule: 'Repair orders received this week should be closed this week (closed ÷ received).' },
  { id: 6, name: 'Awaiting parts',           group: 'Throughput & backlog', section: 'workshop', rule: 'An open RO with parts still outstanding (Done qty below Demand) cannot wait beyond the configured time.' },
  { id: 7, name: 'Awaiting labour',          group: 'Throughput & backlog', section: 'workshop', rule: 'A vehicle cannot await labour beyond the configured time.' },
  { id: 17, name: 'Chatter response',        group: 'Throughput & backlog', section: 'workshop', target: 95, rule: 'An @mention on a repair order must be answered in the chatter within the configured time. Tagging several people is one request — any of them may answer it; unanswered, it falls to the one tagged first.' },
  { id: 14, name: 'Open a repair order',     group: 'Throughput & backlog', section: 'advisor', rule: 'Check-in must be completed within the configured time of the RO being created — measured by the RO reaching Inspection.' },
  { id: 15, name: 'Inspection duration',     group: 'Workshop stages', section: 'workshop', rule: 'Inspection must not run longer than the configured time — measured from the RO entering Inspection to its quotation being created.' },
  { id: 16, name: 'QA duration',             group: 'Workshop stages', section: 'workshop', rule: 'A repair order must not sit in QA longer than the configured time.' },
  { id: 18, name: 'RFQ after approval',      group: 'Workshop stages', section: 'workshop', rule: 'An RFQ must be raised within the configured time of the quotation being approved, counted only for repair orders whose parts are not all available. Repair orders with no parts lines are not judged.' },
  { id: 19, name: 'RFQ confirmed',           group: 'Workshop stages', section: 'workshop', rule: 'An RFQ must be confirmed into a purchase order within the configured time of being raised.' },
  { id: 20, name: 'Parts placed',            group: 'Workshop stages', section: 'workshop', rule: 'Once a purchase order is confirmed, the repair order\'s parts must be received (Done quantity reaching Demand) within the configured time.' },
] as const;
export type KpiId = typeof KPI_DEFINITIONS[number]['id'];

export type KpiSection = 'advisor' | 'workshop';

/**
 * The achievement a KPI is judged against when its own definition names none.
 * The appendix's general rule: below 90% is red.
 */
export const DEFAULT_KPI_TARGET = 90;

/** The target percentage for a KPI — its own, or the general 90%. */
export function targetOf(id: number): number {
  const def = KPI_DEFINITIONS.find((d) => d.id === id) as { target?: number } | undefined;
  return def?.target ?? DEFAULT_KPI_TARGET;
}

export const KPI_SECTION_ORDER: readonly KpiSection[] = ['advisor', 'workshop'];

/** KPIs every person is scored on, whichever section they sit in. */
export const KPI_IDS_FOR_EVERYONE: readonly number[] = [17];

export const KPI_SECTION_LABELS: Record<KpiSection, string> = {
  advisor: 'Service Advisor',
  workshop: 'Workshop',
};

/** Which section a KPI belongs to: the saved override first, then the definition's default. */
export function sectionOf(id: number, cfg?: { kpiSections?: Record<number, KpiSection> }): KpiSection {
  const override = cfg?.kpiSections?.[id];
  if (override === 'advisor' || override === 'workshop') return override;
  return (KPI_DEFINITIONS.find((d) => d.id === id)?.section ?? 'advisor') as KpiSection;
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** "60" → "1 hour", "90" → "90 minutes". */
function minutesLabel(mins: number): string {
  return mins > 0 && mins % 60 === 0 ? plural(mins / 60, 'hour') : plural(mins, 'minute');
}

/** "1" → "1 business hr", "48" → "48 business hrs". */
function businessHoursLabel(hrs: number): string {
  return plural(hrs, 'business hr');
}

/**
 * KPI label with its configured threshold baked in, e.g. "QA ≤ 9 business hrs".
 * Every retimed KPI says "business" so nobody reads these limits as wall-clock.
 */
export function kpiDisplayName(id: number, fallback: string, t: KpiConfig['thresholds']): string {
  const days = (n: number) => plural(n, 'day');
  const hrs = businessHoursLabel;
  switch (id) {
    case 1:  return `Invoice within ${hrs(t.invoiceHours ?? 1)} of repair`;
    case 2:  return `Quote approval ≤ ${hrs(t.quoteApprovalHours ?? 48)}`;
    case 5:  return `Tag within ${minutesLabel(t.tagMinutes ?? 60)}`;
    case 6:  return `Awaiting parts ≤ ${days(t.awaitingPartsDays ?? 14)}`;
    case 7:  return `Awaiting labour ≤ ${days(t.awaitingLabourDays ?? 2)}`;
    case 11: return `Delivered within ${hrs(t.deliveryHours ?? 48)}`;
    case 12: return `Quote sent within ${hrs(t.quoteSentHours ?? 4)}`;
    case 14: return `Check-in within ${hrs(t.checkInHours ?? 3)}`;
    case 15: return `Inspection ≤ ${hrs(t.inspectionHours ?? 27)}`;
    case 16: return `QA ≤ ${hrs(t.qaHours ?? 9)}`;
    case 17: return `Reply to a mention ≤ ${hrs(t.mentionResponseHours ?? 1)}`;
    // The RFQ chain stays on the calendar: the appendix covers the advisor's
    // journey, not the parts desk, so nothing licenses retiming it.
    case 18: return `RFQ within ${days(t.rfqAfterApprovalDays ?? 1)} of approval`;
    case 19: return `RFQ confirmed within ${days(t.rfqConfirmDays ?? 1)}`;
    case 20: return `Parts placed within ${days(t.partsPlacedDays ?? 21)}`;
    default: return fallback;  // 21 & 22 are a rate and a deadline, so neither carries a duration
  }
}

/** Point-in-time KPIs (current state), so they ignore the week window. */
export const SNAPSHOT_KPI_IDS: number[] = [6, 7];

/**
 * KPIs shown on the page but left out of the overall achievement average.
 *
 * Weekly closure rate measures throughput rather than compliance — an RO opened
 * on Thursday cannot reasonably close by Friday — so averaging it in dragged
 * every branch's headline down for reasons no advisor controls.
 */
export const EXCLUDED_FROM_OVERALL: readonly number[] = [9];

/**
 * How a workflow state is identified on repair.order. This Odoo instance keeps
 * its workflow in `priority_matrix_status` (stage_id is unused), but stage/tag
 * are supported so the mapping stays configurable.
 */
export type StageSelectorKind = 'priority' | 'state' | 'repairState' | 'stage' | 'tag';
export interface StageSelector {
  kind: StageSelectorKind;
  values: (string | number)[];
}

/**
 * What a person actually does, which is what decides the KPIs they answer for.
 *
 * Read out of Odoo in November 2026: the work separates into three groups, not
 * the two the `section` model offered. Advisors open job cards, write and
 * confirm quotations and raise the invoice. Controllers move cars through
 * Inspection, QA and Repaired and write no quotations at all. Parts staff raise
 * RFQs and confirm purchase orders and do nothing else. Filed under the old two
 * sections, a parts man was scored either on quotations he never touches or on
 * stage timings he never touches — wrong either way.
 *
 * A person may hold several roles: one Dubai user writes quotations, raises
 * RFQs and moves cars through QA.
 */
export type KpiRole = 'advisor' | 'controller' | 'parts';

export const KPI_ROLE_ORDER: readonly KpiRole[] = ['advisor', 'controller', 'parts'];

export const KPI_ROLE_LABELS: Record<KpiRole, string> = {
  advisor: 'Service Advisor',
  controller: 'Workshop Controller',
  parts: 'Parts & Purchasing',
};

/**
 * Which KPIs each role answers for, decided with the owner against the Odoo
 * activity map.
 *
 * Not listed here, deliberately: 17 (Chatter response) belongs to everyone via
 * KPI_IDS_FOR_EVERYONE, because anyone can be @mentioned; and 7 (Awaiting
 * labour) and 9 (Weekly closure rate) belong to nobody, because no individual
 * performs them — they are branch readings.
 *
 * 1 and 11 sit with the advisor on the owner's instruction: the controller
 * marks a car Repaired but has no say in whether the invoice goes out. 13 does
 * too, for the same reason — "always the service advisor that created the
 * repair order".
 */
export const ROLE_KPIS: Record<KpiRole, readonly number[]> = {
  advisor:    [1, 2, 3, 4, 5, 8, 11, 12, 13, 21, 22],
  controller: [14, 15, 16],
  parts:      [6, 18, 19, 20],
};

/** The roles that answer for a KPI, or [] for one nobody is scored on. */
export const rolesForKpi = (id: number): KpiRole[] =>
  KPI_ROLE_ORDER.filter((r) => ROLE_KPIS[r].includes(id));

/**
 * Migrating a section to roles without taking anyone's KPIs away.
 *
 * The old 'workshop' section covered the stage timings AND the parts chain, so
 * it maps to both roles rather than to a guess between them. Nobody loses
 * coverage on the day this ships; "Refresh roles from Odoo" then narrows each
 * person to what they are observed to actually do.
 */
export const ROLES_FROM_SECTION: Record<KpiSection, readonly KpiRole[]> = {
  advisor: ['advisor'],
  workshop: ['controller', 'parts'],
};

/**
 * Who answers for each KPI, per branch — **derived from Odoo, never configured.**
 *
 * The owner's rule: "it should be purely based on what they do on the system."
 * A person owns a KPI in a branch when they perform that KPI's own action there
 * often enough to be responsible for it, counted from Odoo. Nobody labels
 * anybody: one Dubai user writes 843 quotations and moves 704 cars through QA,
 * so he owns the quotation KPIs and QA duration, and nothing on the page calls
 * him an advisor or a controller. If somebody else starts raising the invoices
 * after repair, they pick up the invoicing KPIs at the next refresh without
 * anyone being asked.
 *
 * Shape: branch → KPI id → Odoo user ids. The inner key is a string because
 * this round-trips through JSON in Redis, where object keys are always strings.
 */
export type KpiOwners = Record<string, Record<string, number[]>>;

/**
 * The floor: more than this many actions inside KPI_OWNER_WINDOW_DAYS earns
 * ownership. The owner's words — "it happens more than 10 times in one month,
 * then they also should be responsible."
 *
 * Thirty days rather than ninety matters: the chatter-derived counts only reach
 * about thirty, so a ninety-day floor measured against a thirty-day count would
 * under-count and strip ownership from people who hold it.
 */
export const KPI_OWNER_FLOOR = 10;
export const KPI_OWNER_WINDOW_DAYS = 30;

/** The Odoo user ids that answer for a KPI in a branch. */
export const ownersFor = (
  cfg: { kpiOwners?: KpiOwners },
  branch: string,
  kpiId: number,
): number[] => cfg.kpiOwners?.[branch]?.[String(kpiId)] ?? [];

/** Whether this person answers for this KPI in this branch. */
export const ownsKpi = (
  cfg: { kpiOwners?: KpiOwners },
  branch: string,
  kpiId: number,
  userId: number,
): boolean => ownersFor(cfg, branch, kpiId).includes(userId);

export interface SaRosterEntry {
  odooUserId: number;
  name: string;
  /** Primary branch — where the person is listed. Still the only one for most people. */
  branch: string;
  /**
   * Every branch this person works in, when that is more than one. The owner's
   * decision: one user opens job cards and writes quotations in all five
   * branches, and pinning him to one left four fifths of his work scoring a
   * branch while appearing on nobody's card. Absent means `branch` alone.
   */
  branches?: string[];
  /**
   * What this person does. Absent falls back to `section` through
   * ROLES_FROM_SECTION, so a roster saved before roles existed keeps working.
   */
  roles?: KpiRole[];
  /** Legacy, superseded by `roles`. Absent means Service Advisor. */
  section?: KpiSection;
  /**
   * Never scored, while still counting at branch level. For OdooBot, the
   * Administrator account and central staff whose work is not the branch's —
   * procurement that buys consumables rather than parts, for instance. Listed
   * rather than deleted so the exclusion is visible and reversible.
   */
  excluded?: boolean;
}

/** Every branch a roster entry covers. */
export const rosterBranches = (e: SaRosterEntry): string[] =>
  e.branches?.length ? e.branches : (e.branch ? [e.branch] : []);

/** The roles a roster entry holds, falling back to its legacy section. */
export const rosterRoles = (e: SaRosterEntry): KpiRole[] =>
  e.roles?.length ? e.roles : [...ROLES_FROM_SECTION[e.section ?? 'advisor']];

export interface KpiConfig {
  weekStartDay: number;                 // 6 = Saturday
  thresholds: {
    // ── Journey limits, in BUSINESS hours ───────────────────────────────────
    // The KPI appendix (effective 1 Nov 2026) sets every journey limit on the
    // business-hours clock: Sat–Thu 09:00–18:00 Gulf, Friday and publicHolidays
    // excluded. See lib/business-hours.ts.
    /** Business hours from RO creation to check-in completing, i.e. reaching Inspection (KPI 14). */
    checkInHours?: number;
    /** Business hours from the RO being created to the quotation being sent to the customer (KPI 12). */
    quoteSentHours?: number;
    /** Business hours a quotation may sit awaiting customer approval (KPI 2). */
    quoteApprovalHours?: number;
    /** Business hours from job card closure to the invoice / service note being posted (KPI 1). */
    invoiceHours?: number;
    /** Business hours from job card closure to the vehicle being delivered (KPI 11). */
    deliveryHours?: number;
    /** Business hours to reply after being @mentioned in a repair order's chatter (KPI 17). */
    mentionResponseHours?: number;
    /** Business hours inspection may run before a quotation exists (KPI 15). */
    inspectionHours?: number;
    /** Business hours a repair order may sit in QA (KPI 16). */
    qaHours?: number;

    // ── Calendar-time thresholds ────────────────────────────────────────────
    // These stay in calendar time because they measure the calendar ageing of a
    // backlog rather than service response time.
    tagMinutes: number;
    awaitingPartsDays: number;
    awaitingLabourDays: number;
    /** Window KPIs 6, 7 & 9 measure against — all ROs created in the last N days. */
    snapshotBaselineDays?: number;
    /** Max days from a quotation being approved to an RFQ being raised (KPI 18). */
    rfqAfterApprovalDays?: number;
    /** Max days from an RFQ being raised to it being confirmed into a purchase order (KPI 19). */
    rfqConfirmDays?: number;
    /** Max days from a purchase order being confirmed to the parts being received (KPI 20). */
    partsPlacedDays?: number;
    /** Grace after delivery before the follow-up KPI judges an RO. */
    followUpGraceDays?: number;
    /** Below this many applicable records a KPI is flagged as low-volume (n=X). */
    lowVolumeMin?: number;
  };
  /** Gulf dates (YYYY-MM-DD) excluded from the business-hours clock. */
  publicHolidays?: string[];
  stageMap: {
    repaired: StageSelector;
    underRepair: StageSelector;
    awaitingParts: StageSelector;
    awaitingLabour: StageSelector;
    /** Tags that mark a vehicle as on/off site (CAR-IN / CAR-OUT). Leave empty
     *  to auto-detect tags named like "CAR IN" / "CAR-OUT". */
    presenceTags: StageSelector;
    /** Tags marking an insurance job, excluded from Quote approval. Leave empty
     *  to auto-detect tags named like "Insurance". */
    insuranceTags: StageSelector;
    /** States that count as CLOSED. Anything else is an open RO (KPI 9). */
    closed: StageSelector;
    /** Reaching this state means check-in is done and inspection has begun (KPIs 12, 14, 15). */
    inspection: StageSelector;
    /** The quality-check state whose dwell time KPI 16 measures. */
    qa: StageSelector;
  };
  saRoster: SaRosterEntry[];
  /**
   * Derived, not configured: who answers for each KPI in each branch, refreshed
   * from Odoo activity. Absent until the first refresh, which is the honest
   * reading of "nobody has been shown to own anything yet" — so an individual
   * card carries no KPIs rather than guessing at a set.
   */
  kpiOwners?: KpiOwners;
  /**
   * Configured, not derived: the KPIs an admin has assigned to each person.
   *
   * Key: Odoo user id as a string (JSON object keys round-trip as strings).
   * Value: the KPI ids that person carries — in every branch they are rostered
   * in. An ABSENT key means "Automatic": the person's card and attribution
   * follow the derived ownership (`kpiOwners`) and the work they performed,
   * exactly as before assignments existed. A PRESENT key, even an empty array,
   * overrides that: their card carries exactly the assigned ∩ enabled KPIs
   * (never 7 or 9, which are branch readings), and a verdict they performed on
   * a KPI outside the list goes to the branch only. KPIs 15 and 16 reach a
   * person only through an explicit assignment.
   *
   * Never defaulted to {} by withKpiDefaults, and kept from the store over the
   * Admin form on save — it is written only by POST /api/kpi/assignments.
   */
  kpiAssignments?: Record<string, number[]>;
  enabledKpis: number[];
  /**
   * Per-KPI section override, edited in Admin — it overrides the per-definition
   * default. Absent ids fall back to the KPI_DEFINITIONS default.
   */
  kpiSections?: Record<number, KpiSection>;
  /**
   * Who raises RFQs for each branch. KPI 18 judges repair orders, so by default it
   * scores whoever opened the job card rather than the person who actually raises
   * the RFQ. Naming a coordinator moves every one of that branch's KPI 18
   * verdicts — hits and misses alike — onto them. Unset means the old behaviour.
   */
  rfqCoordinators?: Partial<Record<Branch, { id: number; name: string }>>;
  /**
   * Which date KPIs 6 & 7 measure "time in state" from.
   *  auto         → status_since, else date_last_stage_update, else create_date
   *  status_since → when the record entered its current status (this instance has it)
   *  create_date  → age of the RO itself (never hides a stale vehicle)
   *  write_date   → last modified (WARNING: any edit resets the clock)
   */
  ageBasis?: 'auto' | 'status_since' | 'date_last_stage_update' | 'create_date' | 'write_date';
  /**
   * How "Awaiting parts" decides a vehicle is held up:
   *  parts → open RO with a parts line whose Done qty is below Demand
   *  state → the mapped "Awaiting parts" state (e.g. priority matrix P)
   */
  awaitingPartsSource?: 'parts' | 'state';
  /**
   * KPI start date (YYYY-MM-DD, Gulf calendar date). For every week that starts
   * on or after it, verdicts on repair orders — or, for verdicts tied to no
   * repair order, on quotations / purchase orders — created before Gulf
   * midnight of this date are ignored by every KPI. Weeks that started before it
   * are computed exactly as before. Null / absent = no cutoff.
   */
  kpiStartDate?: string | null;
  /** Set on save — part of the KPI cache key so config edits take effect immediately. */
  updatedAt?: string;
}

/**
 * Which date KPIs 6 & 7 age from, in order of preference under `auto`.
 * status_since leads because those KPIs ask how long a vehicle has been stuck
 * in its CURRENT status, which is what that stamp records; create_date is only
 * the whole job card's age and overstates every wait. write_date is never
 * preferred — any edit resets it and hides a genuinely stale vehicle.
 */
export const AGE_FIELD_PREFERENCE = ['status_since', 'date_last_stage_update', 'create_date'] as const;

/**
 * Shared by the engine and by the admin field report, so the dashboard and its
 * own diagnostics cannot disagree about which field is in use — they did, and
 * the report described a fallback that was no longer being taken.
 */
export function resolveAgeField(
  has: (field: string) => boolean,
  basis: KpiConfig['ageBasis'] = 'auto',
): string {
  if (basis && basis !== 'auto') return has(basis) ? basis : 'create_date';
  return AGE_FIELD_PREFERENCE.find((f) => has(f)) ?? 'create_date';
}

/** Safe defaults, using the priority-matrix codes this instance actually uses. */
export const DEFAULT_KPI_CONFIG: KpiConfig = {
  weekStartDay: 6,
  thresholds: {
    // Business hours — see lib/business-hours.ts
    checkInHours: 3, quoteSentHours: 4, quoteApprovalHours: 48,
    invoiceHours: 1, deliveryHours: 48, mentionResponseHours: 1, inspectionHours: 27, qaHours: 9,
    // Calendar time
    tagMinutes: 60, awaitingPartsDays: 21, awaitingLabourDays: 2, snapshotBaselineDays: 90, lowVolumeMin: 5,
    // The parts desk's own chain, in calendar days (KPIs 18-20).
    rfqAfterApprovalDays: 1, rfqConfirmDays: 1, partsPlacedDays: 21,
  },
  stageMap: {
    repaired:       { kind: 'priority', values: ['C', 'G', 'D'] },  // Labour Complete / QC Complete / Vehicle Ready
    underRepair:    { kind: 'state',    values: ['under_repair'] }, // repair.order state
    awaitingParts:  { kind: 'priority', values: ['P'] },            // Awaiting Parts
    awaitingLabour: { kind: 'priority', values: ['I'] },            // Awaiting Labour
    presenceTags:   { kind: 'tag',      values: [] },               // empty → auto-detect CAR-IN / CAR-OUT
    insuranceTags:  { kind: 'tag',      values: [] },               // empty → auto-detect "Insurance"
    closed:         { kind: 'priority', values: ['X'] },            // Closed and Invoiced
    // repair_state ("Repair Status") is the field driving this instance's workflow
    // bar: New → Inspection → Confirmed → Under Repair → QA → After QA → Repaired.
    inspection:     { kind: 'repairState', values: ['inspection'] },
    qa:             { kind: 'repairState', values: [] },             // pick the QA value in Admin
  },
  saRoster: [],
  // Every KPI that ships on. mergeEnabledKpis() auto-enables ids above a stored
  // config's maximum, but a fresh install reads this list verbatim — leaving one
  // out here ships it silently switched off.
  enabledKpis: [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
  ageBasis: 'auto',
  awaitingPartsSource: 'parts',
};

/**
 * KPI ids only ever increase, so any id above the highest stored one is a KPI
 * that didn't exist when the config was saved — enable it rather than leaving a
 * new KPI silently switched off. Deliberate opt-outs of existing KPIs survive.
 */
function mergeEnabledKpis(stored?: number[]): number[] {
  if (!stored?.length) return DEFAULT_KPI_CONFIG.enabledKpis;
  const highest = Math.max(...stored);
  const added = KPI_DEFINITIONS.map((d) => d.id as number).filter((id) => id > highest);
  return [...new Set([...stored, ...added])];
}

/** Merge a stored (possibly partial/legacy) config over the defaults. */
export function withKpiDefaults(cfg?: Partial<KpiConfig> | null): KpiConfig {
  if (!cfg) return DEFAULT_KPI_CONFIG;
  return {
    ...DEFAULT_KPI_CONFIG,
    ...cfg,
    thresholds: { ...DEFAULT_KPI_CONFIG.thresholds, ...(cfg.thresholds ?? {}) },
    stageMap:   { ...DEFAULT_KPI_CONFIG.stageMap,   ...(cfg.stageMap ?? {}) },
    saRoster:   cfg.saRoster ?? DEFAULT_KPI_CONFIG.saRoster,
    enabledKpis: mergeEnabledKpis(cfg.enabledKpis),
  };
}

/**
 * Compact per-week snapshot of computed KPI results, persisted so the dashboard
 * can show week-over-week deltas and sparklines. Only percentages are kept —
 * storing whole trees would bloat the store for no benefit.
 */
export interface KpiWeekSummary {
  weekStart: string;
  generatedAt: string;
  company: {
    achievement: number | null;
    kpis: Record<string, number | null>;
    /** Per-section achievement. Absent on weeks stored before sections existed. */
    sections?: Record<string, number | null>;
  };
  branches: Record<string, {
    achievement: number | null;
    kpis: Record<string, number | null>;
    /** Per-section achievement. Absent on weeks stored before sections existed. */
    sections?: Record<string, number | null>;
  }>;
}

export interface ReportData {
  weekly: {
    targets: BranchValues<WeeklyMetricKey>;
    current: WeeklySnapshot;
    previous: WeeklySnapshot;
    history: WeeklySnapshot[];
  };
  daily: {
    targets: BranchValues<DailyMetricKey>;
    current: DailySnapshot;
    previous: DailySnapshot;
    history: DailySnapshot[];
  };
  regional: RegionalData;
  wipHistory: WipDailyEntry[];         // cumulative daily snapshots (trend chart)
  wipWeeklyHistory: WipWeeklyEntry[];  // week-only counts entered every Thursday
  kpiConfig?: KpiConfig;               // optional — falls back to DEFAULT_KPI_CONFIG
  kpiHistory?: Record<string, KpiWeekSummary>; // keyed by weekStart
}
