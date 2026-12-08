import { query } from "../../client.js";

export interface VendorRelationshipRow {
  id: string;
  buyer_org_id: string;
  vendor_org_id: string;
  status: "pending" | "active" | "declined" | "revoked";
  invited_by: string;
  accepted_by: string | null;
  accepted_at: string | null;
  revoked_at: string | null;
}

export function createPostgresVendorRelationshipRepository() {
  return {
    async listForActor(actorId: string, orgId: string, limit = 50, offset = 0) {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200 || !Number.isSafeInteger(offset) || offset < 0) throw new Error("Invalid pagination");
      return query<VendorRelationshipRow>(
        `SELECT r.* FROM public.vendor_relationships r
         WHERE (r.buyer_org_id=$2 OR r.vendor_org_id=$2)
         AND EXISTS (SELECT 1 FROM public.organization_memberships m JOIN public.organizations o ON o.id=m.organization_id
           WHERE m.user_id=$1 AND m.organization_id=$2 AND m.status='active' AND m.role IN ('owner','admin')
           AND o.deleted_at IS NULL AND o.status IN ('active','trial'))
         ORDER BY r.created_at DESC, r.id DESC LIMIT $3 OFFSET $4`,
        [actorId, orgId, limit, offset]
      );
    },
    async invite(actorId: string, buyerOrgId: string, vendorOrgId: string) {
      const rows = await query<VendorRelationshipRow>(
        `INSERT INTO public.vendor_relationships (buyer_org_id, vendor_org_id, invited_by)
         SELECT $2, $3, $1
         WHERE $2::uuid <> $3::uuid AND EXISTS (SELECT 1 FROM public.organizations WHERE id=$3 AND deleted_at IS NULL AND status IN ('active','trial')) AND EXISTS (
           SELECT 1 FROM public.organization_memberships m JOIN public.organizations o ON o.id=m.organization_id
           WHERE m.user_id=$1 AND m.organization_id=$2 AND m.status='active' AND m.role IN ('owner','admin')
           AND o.deleted_at IS NULL AND o.status IN ('active','trial')
         )
         ON CONFLICT (buyer_org_id, vendor_org_id) DO NOTHING RETURNING *`,
        [actorId, buyerOrgId, vendorOrgId]
      );
      return rows[0] ?? null;
    },
    async respond(actorId: string, vendorOrgId: string, relationshipId: string, accept: boolean) {
      const rows = await query<VendorRelationshipRow>(
        `UPDATE public.vendor_relationships SET status=CASE WHEN $4::boolean THEN 'active' ELSE 'declined' END,
           accepted_by=CASE WHEN $4::boolean THEN $1 ELSE NULL END,
           accepted_at=CASE WHEN $4::boolean THEN now() ELSE NULL END, updated_at=now()
         WHERE id=$3 AND vendor_org_id=$2 AND status='pending' AND EXISTS (
           SELECT 1 FROM public.organization_memberships m JOIN public.organizations o ON o.id=m.organization_id
           WHERE m.user_id=$1 AND m.organization_id=$2 AND m.status='active' AND m.role IN ('owner','admin')
           AND o.deleted_at IS NULL AND o.status IN ('active','trial')
         ) RETURNING *`,
        [actorId, vendorOrgId, relationshipId, accept]
      );
      return rows[0] ?? null;
    },
    async revoke(actorId: string, orgId: string, relationshipId: string) {
      const rows = await query<VendorRelationshipRow>(
        `UPDATE public.vendor_relationships SET status='revoked', revoked_at=now(), updated_at=now()
         WHERE id=$3 AND (buyer_org_id=$2 OR vendor_org_id=$2) AND status IN ('pending','active')
         AND EXISTS (SELECT 1 FROM public.organization_memberships m JOIN public.organizations o ON o.id=m.organization_id
           WHERE m.user_id=$1 AND m.organization_id=$2 AND m.status='active' AND m.role IN ('owner','admin')
           AND o.deleted_at IS NULL AND o.status IN ('active','trial'))
         RETURNING *`,
        [actorId, orgId, relationshipId]
      );
      return rows[0] ?? null;
    },
  };
}
