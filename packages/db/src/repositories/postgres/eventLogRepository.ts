import { query } from "../../client.js";
import type { EventLogEntry, EventLogRepository } from "../types.js";

interface EventLogRow {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  occurred_at: string;
  org_id: string | null;
  correlation_id: string | null;
  causation_id: string | null;
  created_at: string;
}

function toEntry(row: EventLogRow): EventLogEntry {
  return {
    id: row.id,
    type: row.type,
    payload: row.payload,
    occurredAt: row.occurred_at,
    orgId: row.org_id,
    correlationId: row.correlation_id,
    causationId: row.causation_id,
    createdAt: row.created_at,
  };
}

export function createPostgresEventLogRepository(): EventLogRepository {
  return {
    async append(input) {
      const rows = await query<EventLogRow>(
        `INSERT INTO event_log (type, payload, occurred_at, org_id, correlation_id, causation_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [input.type, JSON.stringify(input.payload), input.occurredAt, input.orgId ?? null, input.correlationId ?? null, input.causationId ?? null]
      );
      return toEntry(rows[0]!);
    },

    async listWorkforceLifecycle(orgId) {
      const rows = await query<{ employee_key: string; promoted: boolean; deprecated: boolean; activated_at: string | null; deactivated_at: string | null }>(
        "SELECT employee_key, promoted, deprecated, activated_at, deactivated_at FROM public.workforce_lifecycle_state WHERE org_id = $1",
        [orgId]
      );
      return rows.map(row => ({
        employeeKey: row.employee_key, promoted: row.promoted, deprecated: row.deprecated,
        activatedAt: row.activated_at === null ? null : new Date(row.activated_at).toISOString(),
        deactivatedAt: row.deactivated_at === null ? null : new Date(row.deactivated_at).toISOString(),
      }));
    },

    async listByType(type, limit = 100, payloadOrgId, employeeKey) {
      const rows = await query<EventLogRow>(
        `SELECT * FROM event_log WHERE type = $1 AND ($3::text IS NULL OR payload->>'orgId' = $3) AND ($4::text IS NULL OR payload->>'employeeKey' = $4) ORDER BY occurred_at DESC LIMIT $2`,
        [type, limit, payloadOrgId ?? null, employeeKey ?? null]
      );
      return rows.map(toEntry);
    },

    async listByOrgId(orgId, limit = 200) {
      const rows = await query<EventLogRow>(
        `SELECT * FROM event_log WHERE org_id = $1 ORDER BY occurred_at DESC LIMIT $2`,
        [orgId, limit]
      );
      return rows.map(toEntry);
    },

    async listByCorrelationId(correlationId) {
      const rows = await query<EventLogRow>(
        `SELECT * FROM event_log WHERE correlation_id = $1 ORDER BY occurred_at ASC`,
        [correlationId]
      );
      return rows.map(toEntry);
    },

    async listSince(since, limit = 500) {
      const rows = await query<EventLogRow>(
        `SELECT * FROM event_log WHERE occurred_at >= $1 ORDER BY occurred_at ASC LIMIT $2`,
        [since, limit]
      );
      return rows.map(toEntry);
    },

    async compact(retentionDays = 90, orgId) {
      const rows = await query<{ compact_event_log: number }>(
        `SELECT compact_event_log($1, $2) AS compact_event_log`,
        [retentionDays, orgId ?? null]
      );
      return rows[0]?.compact_event_log ?? 0;
    },
  };
}
