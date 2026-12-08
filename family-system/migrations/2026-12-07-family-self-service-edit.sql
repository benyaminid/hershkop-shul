-- Allow approved family users to edit only their own family-member records and birth dates.
-- Family permissions, family records, deceased-parent data and all other guarded tables
-- remain restricted to users with explicit family-management permission or ADMIN.

DROP TRIGGER IF EXISTS trg_write_guard_require_family_manager;

CREATE TRIGGER trg_write_guard_require_family_manager
BEFORE INSERT ON write_guards
WHEN EXISTS (
  SELECT 1
  FROM auth_sessions s
  WHERE s.session_id = NEW.session_id
    AND s.principal_type = 'FAMILY_USER'
    AND s.revoked_at IS NULL
    AND julianday(s.expires_at) > julianday(NEW.created_at)
    AND NEW.table_name NOT IN ('persons', 'person_birth_dates')
)
BEGIN
  SELECT RAISE(ABORT, 'FAMILY_MANAGER_REQUIRED');
END;
