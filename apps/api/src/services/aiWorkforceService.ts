import { aiEmployeeRegistry } from "@boss/registries";
import type { AiEmployeeEntry } from "@boss/registries";
import type { RepositoryContainer } from "../container.js";

export interface AiWorkforceService {
  listAll(): AiEmployeeEntry[];
  getEmployee(key: string): AiEmployeeEntry | null;
  listByLifecycle(lifecycle: AiEmployeeEntry["lifecycle"]): AiEmployeeEntry[];
  listByCapability(capability: string): AiEmployeeEntry[];
  activateEmployee(orgId: string, employeeKey: string): Promise<{ employeeKey: string; orgId: string; activatedAt: string }>;
  deactivateEmployee(orgId: string, employeeKey: string): Promise<void>;
  listActiveForOrg(orgId: string): Promise<AiEmployeeEntry[]>;
  promoteEmployee(orgId: string, employeeKey: string): Promise<{ employeeKey: string; lifecycle: "available"; promotedAt: string }>;
  deprecateEmployee(orgId: string, employeeKey: string): Promise<{ employeeKey: string; lifecycle: "deprecated"; deprecatedAt: string }>;
  getEffectiveLifecycle(orgId: string, employeeKey: string): Promise<AiEmployeeEntry["lifecycle"]>;
}

export function createAiWorkforceService(repos: RepositoryContainer): AiWorkforceService {
  return {
    listAll() {
      return aiEmployeeRegistry.list();
    },

    getEmployee(key: string) {
      return aiEmployeeRegistry.get(key) ?? null;
    },

    listByLifecycle(lifecycle) {
      return aiEmployeeRegistry.list().filter((e) => e.lifecycle === lifecycle);
    },

    listByCapability(capability: string) {
      return aiEmployeeRegistry.list().filter((e) => e.capabilities.includes(capability));
    },

    async activateEmployee(orgId: string, employeeKey: string) {
      const employee = aiEmployeeRegistry.get(employeeKey);
      if (!employee) {
        throw new Error(`Unknown AI employee: ${employeeKey}`);
      }
      if (await this.getEffectiveLifecycle(orgId, employeeKey) !== "available") {
        throw new Error(`AI employee '${employeeKey}' is not available for activation`);
      }
      const activatedAt = new Date().toISOString();
      await repos.eventBus.publish({
        type: "ai_workforce.employee.activated",
        payload: { orgId, employeeKey, lifecycle: employee.lifecycle },
        occurredAt: activatedAt,
      });
      return { employeeKey, orgId, activatedAt };
    },

    async deactivateEmployee(orgId: string, employeeKey: string) {
      await repos.eventBus.publish({
        type: "ai_workforce.employee.deactivated",
        payload: { orgId, employeeKey },
        occurredAt: new Date().toISOString(),
      });
    },

    async promoteEmployee(orgId: string, employeeKey: string) {
      const employee = aiEmployeeRegistry.get(employeeKey);
      if (!employee) throw new Error(`Unknown AI employee: ${employeeKey}`);
      if (await this.getEffectiveLifecycle(orgId, employeeKey) === "deprecated") throw new Error(`AI employee '${employeeKey}' is deprecated and cannot be promoted`);
      const promotedAt = new Date().toISOString();
      await repos.eventBus.publish({
        type: "ai_workforce.employee.promoted",
        payload: { orgId, employeeKey, lifecycle: "available" },
        occurredAt: promotedAt,
      });
      return { employeeKey, lifecycle: "available" as const, promotedAt };
    },

    async deprecateEmployee(orgId: string, employeeKey: string) {
      const employee = aiEmployeeRegistry.get(employeeKey);
      if (!employee) throw new Error(`Unknown AI employee: ${employeeKey}`);
      const deprecatedAt = new Date().toISOString();
      await repos.eventBus.publish({
        type: "ai_workforce.employee.deprecated",
        payload: { orgId, employeeKey, lifecycle: "deprecated" },
        occurredAt: deprecatedAt,
      });
      return { employeeKey, lifecycle: "deprecated" as const, deprecatedAt };
    },

    async getEffectiveLifecycle(orgId: string, employeeKey: string) {
      const employee = aiEmployeeRegistry.get(employeeKey);
      if (!employee) throw new Error(`Unknown AI employee: ${employeeKey}`);

      if (employee.lifecycle === "deprecated") return "deprecated";

      const [promoted, deprecated] = await Promise.all([
        repos.eventLog.listByType("ai_workforce.employee.promoted", 1, orgId, employeeKey),
        repos.eventLog.listByType("ai_workforce.employee.deprecated", 1, orgId, employeeKey),
      ]);

      const forEmployee = (events: typeof promoted) =>
        events.filter(
          (e) =>
            (e.payload as { orgId?: string; employeeKey?: string }).orgId === orgId &&
            (e.payload as { employeeKey?: string }).employeeKey === employeeKey,
        );

      const wasPromoted = forEmployee(promoted).length > 0;
      const wasDeprecated = forEmployee(deprecated).length > 0;

      if (wasDeprecated) return "deprecated";
      if (wasPromoted) return "available";
      return employee.lifecycle;
    },

    async listActiveForOrg(orgId: string) {
      const activatedEvents = await repos.eventLog.listByType("ai_workforce.employee.activated", 500, orgId);
      const deactivatedEvents = await repos.eventLog.listByType("ai_workforce.employee.deactivated", 500, orgId);

      // Resolve the latest observed transition; deactivation wins timestamp ties.
      const latest = new Map<string, { at: number; active: boolean }>();
      for (const [events, active] of [[activatedEvents, true], [deactivatedEvents, false]] as const) {
        for (const event of events) {
          const payload = event.payload as { orgId?: string; employeeKey?: string };
          if (payload.orgId !== orgId || !payload.employeeKey) continue;
          const at = Date.parse(event.occurredAt);
          if (!Number.isFinite(at)) continue;
          const previous = latest.get(payload.employeeKey);
          if (!previous || at > previous.at || (at === previous.at && !active)) {
            latest.set(payload.employeeKey, { at, active });
          }
        }
      }
      const activated = Array.from(latest).filter(([, state]) => state.active).map(([key]) => key);

      const entries = await Promise.all(Array.from(activated).map(async (key) => {
        const employee = aiEmployeeRegistry.get(key);
        return employee && await this.getEffectiveLifecycle(orgId, key) === "available" ? employee : null;
      }));
      return entries.filter((e): e is AiEmployeeEntry => e != null);
    },
  };
}
