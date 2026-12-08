import { describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { createInMemoryContainer } from "../container.js";
import { createSchedulerService } from "../services/schedulerService.js";
import type { LoopRuntimeService } from "../services/loopRuntimeService.js";
import { createAiWorkforceService } from "../services/aiWorkforceService.js";
import { requireRole } from "../http/auth.js";

describe("Core harmonization regressions", () => {
  it("rejects direct lifecycle writes after retirement without appending rejected events", async () => {
    const repos = createInMemoryContainer();
    const append = (type: string, orgId = "org-a", payloadOrgId = orgId) => repos.eventLog.append({
      type, orgId, payload: { orgId: payloadOrgId, employeeKey: "test-agent" },
      occurredAt: new Date().toISOString(),
    });
    await append("ai_workforce.employee.deprecated");
    const results = await Promise.allSettled([
      append("ai_workforce.employee.activated"),
      append("ai_workforce.employee.promoted"),
    ]);
    expect(results.every(r => r.status === "rejected")).toBe(true);
    await expect(append("ai_workforce.employee.activated", "org-a", "org-b")).rejects.toThrow("tenant mismatch");
    expect(await repos.eventLog.listByOrgId("org-a")).toHaveLength(1);
    await expect(append("ai_workforce.employee.activated", "org-b")).resolves.toBeDefined();
    expect(await repos.eventLog.listWorkforceLifecycle("org-b")).toEqual([
      expect.objectContaining({ employeeKey: "test-agent", deprecated: false }),
    ]);
  });

  it("does not expose another organization's pending jobs", async () => {
    const repos = createInMemoryContainer();
    const loop = { execute: vi.fn() } as unknown as LoopRuntimeService;
    const scheduler = createSchedulerService(repos, loop, new Map());
    const own = await scheduler.scheduleImmediate("org-a", "biz-a", "shared", []);
    await scheduler.scheduleImmediate("org-b", "biz-b", "shared", []);
    expect((await scheduler.listPending("org-a")).map(j => j.id)).toEqual([own.id]);
  });

  it("keeps same-named workflow definitions isolated across businesses", async () => {
    const repos = createInMemoryContainer();
    const execute = vi.fn().mockResolvedValue({ state: "completed" });
    const scheduler = createSchedulerService(repos, { execute } as unknown as LoopRuntimeService, new Map());
    const a = [{ stepKey: "a", taskType: "tool" as const, input: {} }];
    const b = [{ stepKey: "b", taskType: "tool" as const, input: {} }];
    await scheduler.scheduleImmediate("org-a", "biz-a", "shared", a);
    await scheduler.scheduleImmediate("org-b", "biz-b", "shared", b);
    await scheduler.runDue();
    expect(execute).toHaveBeenCalledWith("org-a", "biz-a", "shared", a);
    expect(execute).toHaveBeenCalledWith("org-b", "biz-b", "shared", b);
  });

  it("records unsuccessful scheduled execution as failed", async () => {
    const repos = createInMemoryContainer();
    const execute = vi.fn().mockResolvedValue({ state: "failed" });
    const scheduler = createSchedulerService(repos, { execute } as unknown as LoopRuntimeService, new Map());
    const job = await scheduler.scheduleImmediate("org-a", "biz-a", "failure", []);
    await scheduler.runDue();
    expect((await repos.schedulerJobs.findById("org-a", job.id))?.state).toBe("failed");
  });

  it("rejects activation after tenant-specific deprecation", async () => {
    const svc = createAiWorkforceService(createInMemoryContainer());
    const employee = svc.listByLifecycle("available")[0]!;
    await svc.deprecateEmployee("org-a", employee.key);
    await expect(svc.activateEmployee("org-a", employee.key)).rejects.toThrow();
    await expect(svc.activateEmployee("org-b", employee.key)).resolves.toMatchObject({ orgId: "org-b" });
  });

  it("excludes deprecated active agents and prevents promotion", async () => {
    const svc = createAiWorkforceService(createInMemoryContainer());
    const employee = svc.listByLifecycle("available")[0]!;
    await svc.activateEmployee("org-a", employee.key);
    await svc.activateEmployee("org-b", employee.key);
    await svc.deprecateEmployee("org-a", employee.key);
    expect((await svc.listActiveForOrg("org-a")).map(e => e.key)).not.toContain(employee.key);
    expect((await svc.listActiveForOrg("org-b")).map(e => e.key)).toContain(employee.key);
    await expect(svc.promoteEmployee("org-a", employee.key)).rejects.toThrow("deprecated");
  });

  it("rejects deactivation of an unknown agent", async () => {
    const svc = createAiWorkforceService(createInMemoryContainer());
    await expect(svc.deactivateEmployee("org-a", "nonexistent-agent")).rejects.toThrow("Unknown");
  });

  it("restores active visibility after a later reactivation", async () => {
    const repos = createInMemoryContainer();
    const svc = createAiWorkforceService(repos);
    const employee = svc.listByLifecycle("available")[0]!;
    for (const [type, occurredAt] of [
      ["ai_workforce.employee.activated", "2026-01-01T00:00:00Z"],
      ["ai_workforce.employee.deactivated", "2026-01-01T00:00:01Z"],
      ["ai_workforce.employee.activated", "2026-01-01T00:00:02Z"],
    ] as const) {
      await repos.eventBus.publish({ type, occurredAt, payload: { orgId: "org-a", employeeKey: employee.key } });
    }
    expect((await svc.listActiveForOrg("org-a")).map(e => e.key)).toContain(employee.key);
  });

  it("prefers deactivation on equal timestamps", async () => {
    const repos = createInMemoryContainer();
    const svc = createAiWorkforceService(repos);
    const employee = svc.listByLifecycle("available")[0]!;
    for (const type of ["ai_workforce.employee.deactivated", "ai_workforce.employee.activated"]) {
      await repos.eventBus.publish({ type, occurredAt: "2026-01-01T00:00:00Z", payload: { orgId: "org-a", employeeKey: employee.key } });
    }
    expect((await svc.listActiveForOrg("org-a")).map(e => e.key)).not.toContain(employee.key);
  });

  it("preserves tenant deprecation despite 501 unrelated lifecycle events", async () => {
    const repos = createInMemoryContainer();
    const svc = createAiWorkforceService(repos);
    const employee = svc.listByLifecycle("available")[0]!;
    await svc.deprecateEmployee("org-a", employee.key);
    for (let i = 0; i < 501; i++) {
      await repos.eventLog.append({
        type: "ai_workforce.employee.deprecated",
        payload: { orgId: "org-b", employeeKey: employee.key },
        occurredAt: new Date().toISOString(),
        orgId: "org-b", correlationId: null, causationId: null,
      });
    }
    expect(await svc.getEffectiveLifecycle("org-a", employee.key)).toBe("deprecated");
    await expect(svc.activateEmployee("org-a", employee.key)).rejects.toThrow();
  });

  it("preserves deprecation despite 501 other employee events in the same tenant", async () => {
    const repos = createInMemoryContainer();
    const svc = createAiWorkforceService(repos);
    const employee = svc.listByLifecycle("available")[0]!;
    await svc.deprecateEmployee("org-a", employee.key);
    for (let i = 0; i < 501; i++) {
      await repos.eventLog.append({
        type: "ai_workforce.employee.deprecated",
        payload: { orgId: "org-a", employeeKey: "other-" + i },
        occurredAt: new Date().toISOString(),
        orgId: "org-a", correlationId: null, causationId: null,
      });
    }
    expect(await svc.getEffectiveLifecycle("org-a", employee.key)).toBe("deprecated");
    await expect(svc.activateEmployee("org-a", employee.key)).rejects.toThrow();
  });

  it("retains authorization history during event compaction", async () => {
    const repos = createInMemoryContainer();
    const svc = createAiWorkforceService(repos);
    const employee = svc.listByLifecycle("available")[0]!;
    const occurredAt = "2000-01-01T00:00:00Z";
    for (const type of ["ai_workforce.employee.activated", "ai_workforce.employee.deactivated", "ai_workforce.employee.promoted", "ai_workforce.employee.deprecated", "test.expired"]) {
      await repos.eventLog.append({ type, occurredAt, payload: { orgId: "org-a", employeeKey: employee.key }, orgId: "org-a", correlationId: null, causationId: null });
    }
    expect(await repos.eventLog.compact(90, "org-a")).toBe(1);
    for (const type of ["activated", "deactivated", "promoted", "deprecated"]) {
      expect(await repos.eventLog.listByType("ai_workforce.employee." + type, 1, "org-a", employee.key)).toHaveLength(1);
    }
    expect(await svc.getEffectiveLifecycle("org-a", employee.key)).toBe("deprecated");
    await expect(svc.activateEmployee("org-a", employee.key)).rejects.toThrow();
  });

  it("executes persisted workflow after scheduler reconstruction", async () => {
    const repos = createInMemoryContainer();
    const execute = vi.fn().mockResolvedValue({ state: "completed" });
    const loop = { execute } as unknown as LoopRuntimeService;
    const steps = [{ stepKey: "persisted", taskType: "tool" as const, input: {} }];
    await createSchedulerService(repos, loop, new Map()).scheduleImmediate("org-a", "biz-a", "restart", steps);
    await createSchedulerService(repos, loop, new Map()).runDue();
    expect(execute).toHaveBeenCalledWith("org-a", "biz-a", "restart", steps);
  });

  it("allows only one concurrent worker to execute a pending job", async () => {
    const repos = createInMemoryContainer();
    const execute = vi.fn().mockResolvedValue({ state: "completed" });
    const loop = { execute } as unknown as LoopRuntimeService;
    const first = createSchedulerService(repos, loop, new Map());
    const second = createSchedulerService(repos, loop, new Map());
    await first.scheduleImmediate("org-a", "biz-a", "concurrent", []);
    await Promise.all([first.runDue(), second.runDue()]);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("honors a future retry time in due selection and claiming", async () => {
    const repos = createInMemoryContainer();
    const execute = vi.fn().mockResolvedValue({ state: "completed" });
    const scheduler = createSchedulerService(repos, { execute } as unknown as LoopRuntimeService, new Map());
    const job = await scheduler.scheduleImmediate("org-a", "biz-a", "retry", []);
    const future = new Date(Date.now() + 60000).toISOString();
    await repos.schedulerJobs.updateState("org-a", job.id, "pending", { nextRunAt: future });
    const now = new Date().toISOString();
    expect(await repos.schedulerJobs.listDuePending(now)).toEqual([]);
    expect(await repos.schedulerJobs.claimDue("org-a", job.id, now)).toBeNull();
  });

  it("does not repeat a successful immediate job even with multiple maxRuns", async () => {
    const repos = createInMemoryContainer();
    const execute = vi.fn().mockResolvedValue({ state: "completed" });
    const scheduler = createSchedulerService(repos, { execute } as unknown as LoopRuntimeService, new Map());
    const job = await scheduler.scheduleImmediate("org-a", "biz-a", "once", [], { maxRuns: 3 });
    await scheduler.runDue();
    await scheduler.runDue();
    expect(execute).toHaveBeenCalledTimes(1);
    expect((await repos.schedulerJobs.findById("org-a", job.id))?.state).toBe("completed");
  });

  it("rejects invalid cron expressions before persistence", async () => {
    const repos = createInMemoryContainer();
    const scheduler = createSchedulerService(repos, { execute: vi.fn() } as unknown as LoopRuntimeService, new Map());
    await expect(scheduler.scheduleCron("org-a", "biz-a", "invalid", "invalid", [])).rejects.toThrow("Invalid cron");
    expect(await repos.schedulerJobs.listByBusiness("org-a", "biz-a")).toEqual([]);
  });

  it.each([undefined, "authenticated", "constructor", "unknown"])("rejects invalid role %s", async (role) => {
    const secret = "harmonization-test-secret-000000000000";
    vi.stubEnv("SUPABASE_JWT_SECRET", secret);
    try {
      const token = await new SignJWT({ org_id: "org-a", ...(role === undefined ? {} : { role }) })
        .setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h")
        .sign(new TextEncoder().encode(secret));
      await expect(requireRole({ header: name => name === "authorization" ? "Bearer " + token : undefined }, "owner"))
        .rejects.toMatchObject({ code: "invalid_role_claim" });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
