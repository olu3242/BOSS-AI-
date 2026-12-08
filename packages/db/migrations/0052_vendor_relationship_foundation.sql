-- Foundation only: no client access or commercial activation.
-- Both parties reuse canonical organizations; no duplicate vendor tenant.
CREATE TABLE public.vendor_relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_org_id uuid NOT NULL REFERENCES public.organizations(id),
  vendor_org_id uuid NOT NULL REFERENCES public.organizations(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','declined','revoked')),
  invited_by text NOT NULL,
  accepted_by text,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (buyer_org_id <> vendor_org_id),
  CHECK ((accepted_by IS NULL) = (accepted_at IS NULL)),
  CHECK (status <> 'active' OR accepted_at IS NOT NULL),
  CHECK ((status = 'revoked') = (revoked_at IS NOT NULL)),
  UNIQUE (buyer_org_id, vendor_org_id)
);
CREATE INDEX vendor_relationships_vendor_idx ON public.vendor_relationships(vendor_org_id, status);
ALTER TABLE public.vendor_relationships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendor_relationships FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.vendor_relationships FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON public.vendor_relationships FROM authenticated';
  END IF;
END;
$$;
-- No client policies or grants until invitation acceptance, membership checks,
-- scoped sharing, transition audit and revocation are implemented and tested.
-- A relationship alone must never authorize access to another tenant's data.
