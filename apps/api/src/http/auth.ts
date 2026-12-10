import {
  createPostgresOrganizationRepository,
  createPostgresPlatformSuperAdminRepository,
} from "@boss/db";
import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from "jose";
import type { SuperAdminSession } from "../security.js";
import { ApiError } from "./apiError.js";

export type UserRole = "owner" | "admin" | "member" | "viewer";

const ROLE_LEVELS: Record<UserRole, number> = { owner: 4, admin: 3, member: 2, viewer: 1 };

const encoder = new TextEncoder();

// Prefer remote JWKS (ES256 — Supabase default for new projects, handles key rotation).
// Fall back to symmetric HS256 secret for local dev / older projects.
const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const JWKS: JWTVerifyGetKey | null = supabaseUrl
  ? createRemoteJWKSet(new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`))
  : null;

function symmetricSecret(): Uint8Array {
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("JWT verification secret is not configured");
  }
  return encoder.encode(secret ?? "dev-only-insecure-secret-do-not-use-in-production");
}

async function requireActiveMembership(payload: Record<string, unknown>, orgId: string) {
  const userId = typeof payload.sub === "string" ? payload.sub : undefined;
  if (!userId) throw new ApiError(403, "missing_sub_claim", "Token does not carry a user identity");
  const membership = await createPostgresOrganizationRepository().getMembership(userId, orgId);
  if (!membership || membership.status !== "active") {
    throw new ApiError(403, "tenant_access_denied", "The user is not an active member of this organization");
  }
  return membership;
}

async function verifyToken(token: string): Promise<Record<string, unknown>> {
  if (JWKS) {
    return (await jwtVerify(token, JWKS)).payload as Record<string, unknown>;
  }
  return (await jwtVerify(token, symmetricSecret())).payload as Record<string, unknown>;
}

/**
 * Verifies a Supabase-issued JWT (HS256, `Authorization: Bearer <token>`) and
 * extracts the tenant id from its `org_id` claim. The `org_id` and `role`
 * claims are stamped by the Supabase custom access-token hook defined in
 * migration 0047_custom_access_token_hook.sql (TD-030 resolved).
 */
export async function requireOrgId(req: { header(name: string): string | undefined }): Promise<string> {
  const authHeader = req.header("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : undefined;
  if (!token) {
    throw new ApiError(401, "missing_token", "Authorization: Bearer <token> header is required");
  }

  let payload: Record<string, unknown>;
  try {
    payload = await verifyToken(token);
  } catch {
    throw new ApiError(401, "invalid_token", "Token signature is invalid or expired");
  }

  const claimedOrgId = payload.org_id;
  if (typeof claimedOrgId === "string" && claimedOrgId.length > 0) {
    if (process.env.NODE_ENV === "production") await requireActiveMembership(payload, claimedOrgId);
    return claimedOrgId;
  }

  // Native Supabase access tokens do not contain BOSS's org_id claim. In that
  // case the caller must name the tenant and we authorize it against the
  // durable membership table using the verified token subject.
  const userId = typeof payload.sub === "string" ? payload.sub : undefined;
  const requestedOrgId = req.header("x-organization-id");
  if (!userId || !requestedOrgId) {
    throw new ApiError(
      403,
      "missing_tenant_context",
      "A verified user token and x-organization-id header are required",
    );
  }

  const membership = await createPostgresOrganizationRepository().getMembership(
    userId,
    requestedOrgId,
  );
  if (!membership || membership.status !== "active") {
    throw new ApiError(403, "tenant_access_denied", "The user is not an active member of this organization");
  }
  return requestedOrgId;
}

/**
 * Verifies the token and enforces a minimum role level.
 * Role claim `role` is stamped by the Supabase custom access-token hook
 * (migration 0047_custom_access_token_hook.sql). Missing or unrecognized roles are rejected.
 */
export async function requireRole(
  req: { header(name: string): string | undefined },
  minRole: UserRole
): Promise<{ orgId: string; role: UserRole }> {
  const authHeader = req.header("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : undefined;
  if (!token) throw new ApiError(401, "missing_token", "Authorization: Bearer <token> header is required");

  let payload: Record<string, unknown>;
  try {
    payload = await verifyToken(token);
  } catch {
    throw new ApiError(401, "invalid_token", "Token signature is invalid or expired");
  }

  const claimedOrgId = payload.org_id;
  const orgId = typeof claimedOrgId === "string" && claimedOrgId.length > 0 ? claimedOrgId : req.header("x-organization-id");
  if (!orgId) {
    throw new ApiError(403, "missing_org_claim", "Token does not carry an org_id claim");
  }

  const nativeMembership = !claimedOrgId ? await requireActiveMembership(payload, orgId) : null;
  const rawRole = nativeMembership ? nativeMembership.role : payload.role;
  if (typeof rawRole !== "string" || !Object.prototype.hasOwnProperty.call(ROLE_LEVELS, rawRole)) {
    throw new ApiError(403, "invalid_role_claim", "Token does not carry a recognized organization role");
  }
  let role = rawRole as UserRole;
  if (process.env.NODE_ENV === "production") {
    const membership = nativeMembership ?? await requireActiveMembership(payload, orgId);
    if (!Object.prototype.hasOwnProperty.call(ROLE_LEVELS, membership.role)) {
      throw new ApiError(403, "invalid_membership_role", "Organization membership role is invalid");
    }
    const currentRole = membership.role as UserRole;
    if (ROLE_LEVELS[currentRole] < ROLE_LEVELS[role]) role = currentRole;
  }
  if ((ROLE_LEVELS[role] ?? 0) < (ROLE_LEVELS[minRole] ?? 0)) {
    throw new ApiError(403, "insufficient_role", `This action requires role '${minRole}' or higher`);
  }
  return { orgId, role };
}

/**
 * Mints a signed JWT carrying `org_id` and `role` claims for local development
 * and integration tests — mirrors what the production custom access-token hook
 * (migration 0047) stamps on real Supabase sign-in. Only exposed in non-production.
 */
export async function mintDevToken(orgId: string, role: UserRole = "owner"): Promise<string> {
  const secret = process.env.SUPABASE_JWT_SECRET ?? "dev-only-insecure-secret-do-not-use-in-production";
  return new SignJWT({ org_id: orgId, role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("dev-user")
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(encoder.encode(secret));
}

/**
 * Verifies a JWT and checks that the sub (user_id) is an active platform super
 * admin. Throws 401/403 like the other requireX helpers — never returns null.
 */
export async function requireSuperAdmin(
  req: { header(name: string): string | undefined },
): Promise<SuperAdminSession> {
  const authHeader = req.header("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : undefined;
  if (!token) {
    throw new ApiError(401, "missing_token", "Authorization: Bearer <token> header is required");
  }

  let payload: Record<string, unknown>;
  try {
    payload = await verifyToken(token);
  } catch {
    throw new ApiError(401, "invalid_token", "Token signature is invalid or expired");
  }

  const userId = typeof payload.sub === "string" ? payload.sub : undefined;
  if (!userId) {
    throw new ApiError(403, "missing_sub_claim", "Token does not carry a sub (user_id) claim");
  }

  const repo = createPostgresPlatformSuperAdminRepository();
  const isActive = await repo.isActive(userId);
  if (!isActive) {
    throw new ApiError(403, "not_super_admin", "This action requires platform super admin access");
  }

  return { userId, isSuperAdmin: true };
}

/**
 * Grants super admin status. Requires `CRON_SECRET` in the Authorization
 * header — allows bootstrapping before any super admin exists.
 */
export function requireCronSecret(
  req: { header(name: string): string | undefined },
): void {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    throw new ApiError(503, "cron_secret_not_configured", "CRON_SECRET is not configured on this server");
  }
  const auth = req.header("authorization");
  const provided = auth?.startsWith("Bearer ") ? auth.slice("Bearer ".length) : undefined;
  if (provided !== cronSecret) {
    throw new ApiError(401, "invalid_cron_secret", "Invalid CRON_SECRET");
  }
}

/** Vendor mutations require a verified subject and live membership in every environment. */
export async function requireVendorActor(req: { header(name: string): string | undefined }): Promise<{ userId: string; orgId: string }> {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) throw new ApiError(401, "missing_token", "Bearer token required");
  let payload: Record<string, unknown>;
  try { payload = await verifyToken(header.slice(7)); }
  catch { throw new ApiError(401, "invalid_token", "Invalid token"); }
  const orgId = typeof payload.org_id === "string" ? payload.org_id : req.header("x-organization-id");
  if (!orgId) throw new ApiError(403, "missing_tenant_context", "Organization required");
  const membership = await requireActiveMembership(payload, orgId);
  if (membership.role !== "owner" && membership.role !== "admin") throw new ApiError(403, "insufficient_role", "Administrator required");
  if (payload.org_id && payload.role !== "owner" && payload.role !== "admin") throw new ApiError(403, "insufficient_role", "Administrator token required");
  return { userId: payload.sub as string, orgId };
}
