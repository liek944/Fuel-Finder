-- Align owner_notifications.owner_id foreign key with owners(id)
DELETE FROM owner_notifications
WHERE owner_id NOT IN (SELECT id FROM owners);

ALTER TABLE owner_notifications
  DROP CONSTRAINT IF EXISTS fk_notification_owner;

ALTER TABLE owner_notifications
  ADD CONSTRAINT fk_notification_owner
  FOREIGN KEY (owner_id)
  REFERENCES owners(id)
  ON DELETE CASCADE;
