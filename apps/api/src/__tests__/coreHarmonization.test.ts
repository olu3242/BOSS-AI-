import { describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { createInMemoryContainer } from "../container.js";
import { createSchedulerService } from "../services/schedulerService.js";
import type { LoopRuntimeService } from "../services/loopRuntimeService.js";
import { createAiWorkforceService } from "../services/aiWorkforceService.js";
import { requireRole } from "../http/auth.js";

describe("Core harmonization regressions", () => {
  it("does not expose another organization's pending jobs", async () => {
    const repos = createInMemoryContainer();
    const loop = { execute: vi.fn() } as unknown as LoopRuntimeService;
    const scheduler = createSchedulerService(repos, loop, new Map());
    const own = await scheduler.scheduleImmediate("org-a", "biz-a", "shared", []);
    await scheduler.scheduleImmediate("org-b", "biz-b", "shared", []);
    expect((await scheduler.listPending("org-a")).map(j => j.id)).toEqual([own.id]);
  });

  it("rejects activation after tenant-specific deprecation", async () => {
    const svc = createAiWorkforceService(createInMemoryContainer());
    const employee = svc.listByLifecycle("available")[0]!;
    await svc.deprecateEmployee("org-a", employee.key);
    await expect(svc.activateEmployee("org-a", employee.key)).rejects.toThrow();
    await expect(svc.activateEmployee("org-b", employee.key)).resolves.toMatchObject({ orgId: "org-b" });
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
