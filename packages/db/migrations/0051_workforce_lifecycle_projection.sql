-- Durable projection of existing workforce events. Registry remains definition authority.
CREATE TABLE public.workforce_lifecycle_state (
  org_id text NOT NULL,
  employee_key text NOT NULL,
  promoted boolean NOT NULL DEFAULT false,
  deprecated boolean NOT NULL DEFAULT false,
  activated_at timestamptz,
  deactivated_at timestamptz,
  PRIMARY KEY (org_id, employee_key)
);
ALTER TABLE public.workforce_lifecycle_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workforce_lifecycle_state FROM PUBLIC;

CREATE FUNCTION public.project_workforce_lifecycle_event()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_org text := NEW.payload->>'orgId';
  v_employee text := NEW.payload->>'employeeKey';
BEGIN
  IF v_org IS NULL OR v_org = '' OR v_employee IS NULL OR v_employee = '' THEN
    RAISE EXCEPTION 'Invalid workforce lifecycle identity';
  END IF;
  IF NEW.org_id IS NOT NULL AND NEW.org_id::text <> v_org THEN
    RAISE EXCEPTION 'Workforce lifecycle tenant mismatch';
  END IF;
  INSERT INTO public.workforce_lifecycle_state AS s
    (org_id, employee_key, promoted, deprecated, activated_at, deactivated_at)
  VALUES (v_org, v_employee,
    NEW.type = 'ai_workforce.employee.promoted',
    NEW.type = 'ai_workforce.employee.deprecated',
    CASE WHEN NEW.type = 'ai_workforce.employee.activated' THEN NEW.occurred_at END,
    CASE WHEN NEW.type = 'ai_workforce.employee.deactivated' THEN NEW.occurred_at END)
  ON CONFLICT (org_id, employee_key) DO UPDATE SET
    promoted = s.promoted OR EXCLUDED.promoted,
    deprecated = s.deprecated OR EXCLUDED.deprecated,
    activated_at = greatest(s.activated_at, EXCLUDED.activated_at),
    deactivated_at = greatest(s.deactivated_at, EXCLUDED.deactivated_at);
  RETURN NEW;
END;
$$;
-- Serialize backfill with event inserts within the migration transaction.
LOCK TABLE public.event_log IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO public.workforce_lifecycle_state
  (org_id, employee_key, promoted, deprecated, activated_at, deactivated_at)
SELECT payload->>'orgId', payload->>'employeeKey',
  bool_or(type = 'ai_workforce.employee.promoted'),
  bool_or(type = 'ai_workforce.employee.deprecated'),
  max(occurred_at) FILTER (WHERE type = 'ai_workforce.employee.activated'),
  max(occurred_at) FILTER (WHERE type = 'ai_workforce.employee.deactivated')
FROM public.event_log
WHERE type IN ('ai_workforce.employee.activated','ai_workforce.employee.deactivated',
               'ai_workforce.employee.promoted','ai_workforce.employee.deprecated')
  AND coalesce(payload->>'orgId','') <> ''
  AND coalesce(payload->>'employeeKey','') <> ''
  AND (org_id IS NULL OR org_id::text = payload->>'orgId')
GROUP BY payload->>'orgId', payload->>'employeeKey';
CREATE TRIGGER workforce_lifecycle_projection
AFTER INSERT ON public.event_log
FOR EACH ROW WHEN (NEW.type IN ('ai_workforce.employee.activated','ai_workforce.employee.deactivated',
                                'ai_workforce.employee.promoted','ai_workforce.employee.deprecated'))
EXECUTE FUNCTION public.project_workforce_lifecycle_event();
-- Server role grants and live RLS verification are required before application cutover.
