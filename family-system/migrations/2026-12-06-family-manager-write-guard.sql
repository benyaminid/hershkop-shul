-- Apply only to the isolated Preview FAMILY_DB.
-- Enforce can_manage_family inside the same D1 transaction as every guarded family-user write.
CREATE TRIGGER IF NOT EXISTS trg_write_guard_require_family_manager
BEFORE INSERT ON write_guards
WHEN EXISTS (
  SELECT 1 FROM auth_sessions s
  WHERE s.session_id = NEW.session_id AND s.principal_type = 'FAMILY_USER'
)
AND NOT EXISTS (
  SELECT 1
  FROM auth_sessions s
  JOIN user_permissions p
    ON p.family_id = s.family_id
   AND lower(p.google_account_email) = lower(s.google_account_email)
  WHERE s.session_id = NEW.session_id
    AND s.principal_type = 'FAMILY_USER'
    AND s.family_id = NEW.family_id
    AND s.revoked_at IS NULL
    AND julianday(s.expires_at) > julianday(NEW.created_at)
    AND p.is_active = 1
    AND p.approval_status = 'APPROVED'
    AND p.can_manage_family = 1
)
BEGIN
  SELECT RAISE(ABORT, 'FAMILY_MANAGER_REQUIRED');
END;
