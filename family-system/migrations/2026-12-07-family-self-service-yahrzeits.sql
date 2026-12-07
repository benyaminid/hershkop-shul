-- Apply only to the isolated Preview FAMILY_DB.
-- Family users may update their own family name, people, birth dates, deceased-parent records
-- and parent-child links. Approval state, permissions, source mappings and audit data remain protected.
DROP TRIGGER IF EXISTS trg_write_guard_require_family_manager;
CREATE TRIGGER trg_write_guard_require_family_manager
BEFORE INSERT ON write_guards
WHEN EXISTS (
 SELECT 1 FROM auth_sessions s
 WHERE s.session_id=NEW.session_id
   AND s.principal_type='FAMILY_USER'
   AND s.revoked_at IS NULL
   AND julianday(s.expires_at)>julianday(NEW.created_at)
   AND NEW.table_name NOT IN ('families','persons','person_birth_dates','deceased_parents','parent_child_links')
)
BEGIN
 SELECT RAISE(ABORT,'FAMILY_MANAGER_REQUIRED');
END;