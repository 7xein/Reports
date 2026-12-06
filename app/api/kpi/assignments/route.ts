/**
 * POST /api/kpi/assignments — set which KPIs one person carries.
 *
 * Body: `{ odooUserId: number, kpiIds: number[] | null }`.
 *
 *   • `kpiIds: null`  → remove the person's entry: back to "Automatic", where
 *                       derived ownership and the work they performed decide.
 *   • `kpiIds: [...]` → the person carries exactly these KPIs (see
 *                       KpiConfig.kpiAssignments). Unknown ids are dropped, the
 *                       rest deduped and sorted. An empty array is allowed and
 *                       means the person carries no KPIs at all.
 *
 * Admin only. Writes `kpiConfig.kpiAssignments` and stamps `updatedAt`, which is
 * part of the KPI cache key, so the next load of the KPI page recomputes. If no
 * KPI config has been stored yet it is created from the defaults, the same way
 * the ownership refresh does, so the first assignment never fails for want of
 * an Admin save. Responds `{ ok: true, kpiAssignments }`.
 *
 * Admin → Save (POST /api/data, 'kpi-config') keeps the stored assignments over
 * whatever the form sends, so an Admin tab opened earlier cannot wipe them.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, hasTab } from '@/lib/auth';
import { readData, writeData } from '@/lib/data-store';
import { KPI_DEFINITIONS, withKpiDefaults } from '@/lib/types';

export const dynamic = 'force-dynamic';

const KNOWN_KPI_IDS = new Set<number>(KPI_DEFINITIONS.map((d) => d.id as number));

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!hasTab(user, 'admin')) {
    return NextResponse.json({ error: 'Only an admin can assign KPIs' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const { odooUserId, kpiIds } = (body ?? {}) as { odooUserId?: unknown; kpiIds?: unknown };

  if (typeof odooUserId !== 'number' || !Number.isInteger(odooUserId) || odooUserId <= 0) {
    return NextResponse.json({ error: 'odooUserId must be a positive integer' }, { status: 400 });
  }
  if (kpiIds !== null && !Array.isArray(kpiIds)) {
    return NextResponse.json({ error: 'kpiIds must be an array of KPI ids, or null for Automatic' }, { status: 400 });
  }

  const cleaned = kpiIds === null
    ? null
    : [...new Set(
        (kpiIds as unknown[]).filter(
          (id): id is number => typeof id === 'number' && Number.isInteger(id) && KNOWN_KPI_IDS.has(id),
        ),
      )].sort((a, b) => a - b);

  try {
    const data = await readData();
    // Spread, never mutate: withKpiDefaults(undefined) returns the shared default object.
    const current = data.kpiConfig ?? withKpiDefaults(undefined);
    const kpiAssignments: Record<string, number[]> = { ...(current.kpiAssignments ?? {}) };
    const key = String(odooUserId);
    if (cleaned === null) delete kpiAssignments[key];
    else kpiAssignments[key] = cleaned;

    data.kpiConfig = {
      ...current,
      kpiAssignments,
      updatedAt: new Date().toISOString(),
    };
    await writeData(data);
    return NextResponse.json({ ok: true, kpiAssignments });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error('[POST /api/kpi/assignments] failed:', detail);
    return NextResponse.json({ error: 'Failed to save KPI assignment', detail }, { status: 500 });
  }
}
