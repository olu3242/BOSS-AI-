-- Preserve the existing projection and event transaction. Retirement is terminal.
CREATE OR REPLACE FUNCTION public.project_workforce_lifecycle_event()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_org text := NEW.payload->>'orgId';
  v_employee text := NEW.payload->>'employeeKey';
  v_changed integer;
BEGIN
  IF coalesce(v_org,'') = '' OR coalesce(v_employee,'') = '' THEN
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
    deactivated_at = greatest(s.deactivated_at, EXCLUDED.deactivated_at)
  WHERE NOT (s.deprecated AND NEW.type IN
    ('ai_workforce.employee.activated','ai_workforce.employee.promoted'));
  GET DIAGNOSTICS v_changed = ROW_COUNT;
  IF v_changed = 0 THEN
    RAISE EXCEPTION 'Deprecated workforce employee cannot be activated or promoted' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
