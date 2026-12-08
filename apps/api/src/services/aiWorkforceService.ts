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
  isActiveForOrg(orgId: string, employeeKey: string): Promise<boolean>;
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
      if (!aiEmployeeRegistry.get(employeeKey)) throw new Error(`Unknown AI employee: ${employeeKey}`);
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
      const state = (await repos.eventLog.listWorkforceLifecycle(orgId)).find(s => s.employeeKey === employeeKey);
      if (state?.deprecated) return "deprecated";
      if (state?.promoted) return "available";
      return employee.lifecycle;
    },

    async isActiveForOrg(orgId, employeeKey) {
      return (await this.listActiveForOrg(orgId)).some(employee => employee.key === employeeKey);
    },

    async listActiveForOrg(orgId) {
      const states = await repos.eventLog.listWorkforceLifecycle(orgId);
      const entries: AiEmployeeEntry[] = [];
      for (const state of states) {
        const employee = aiEmployeeRegistry.get(state.employeeKey);
        if (!employee || employee.lifecycle === "deprecated" || state.deprecated) continue;
        if (!state.promoted && employee.lifecycle !== "available") continue;
        const activeAt = Date.parse(state.activatedAt ?? "");
        const inactiveAt = state.deactivatedAt === null ? -Infinity : Date.parse(state.deactivatedAt);
        if (Number.isFinite(activeAt) && activeAt > inactiveAt) entries.push({ ...employee, lifecycle: "available" });
      }
      return entries;
    },
  };
}
