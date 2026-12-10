-- Interim retention safeguard until durable lifecycle projection is certified.
CREATE OR REPLACE FUNCTION compact_event_log(
  p_retention_days integer DEFAULT 90,
  p_org_id         text    DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cutoff       timestamptz;
  v_deleted      integer;
  v_oldest_kept  timestamptz;
BEGIN
  IF p_retention_days IS NULL OR p_retention_days < 1 THEN
    RAISE EXCEPTION 'retention_days must be positive' USING ERRCODE = '22023';
  END IF;
  v_cutoff := now() - (p_retention_days || ' days')::interval;

  IF p_org_id IS NOT NULL THEN
    DELETE FROM public.event_log
    WHERE occurred_at < v_cutoff
      AND type NOT IN ('ai_workforce.employee.activated', 'ai_workforce.employee.deactivated', 'ai_workforce.employee.promoted', 'ai_workforce.employee.deprecated')
      AND org_id = p_org_id;
  ELSE
    DELETE FROM public.event_log
    WHERE occurred_at < v_cutoff
      AND type NOT IN ('ai_workforce.employee.activated', 'ai_workforce.employee.deactivated', 'ai_workforce.employee.promoted', 'ai_workforce.employee.deprecated');
  END IF;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  SELECT MIN(occurred_at) INTO v_oldest_kept
  FROM public.event_log
  WHERE (p_org_id IS NULL OR org_id = p_org_id);

  INSERT INTO public.event_log_compaction_runs
    (org_id, retention_days, deleted_count, oldest_kept_at)
  VALUES
    (p_org_id, p_retention_days, v_deleted, v_oldest_kept);

  RETURN v_deleted;
END;
$$;

COMMENT ON FUNCTION compact_event_log(integer, text) IS
  'Delete expired non-lifecycle events; preserve workforce authorization history. Pass org_id to scope to one tenant; NULL sweeps all orgs. Records audit row in event_log_compaction_runs.';

-- Maintenance is server-side only; do not expose SECURITY DEFINER to client roles.
REVOKE ALL ON FUNCTION public.compact_event_log(integer, text) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.compact_event_log(integer, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.compact_event_log(integer, text) FROM authenticated';
  END IF;
END;
$$;
