-- Preserve the system permissions previously granted to administrators by identity.
INSERT OR IGNORE INTO role_menus (role_id, menu_id)
SELECT 'admin', id FROM menus WHERE substr(permission, 1, 7) = 'system:';
