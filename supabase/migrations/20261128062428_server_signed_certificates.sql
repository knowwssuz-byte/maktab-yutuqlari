-- The application verifies the live certificate row and issues a 45-second link.
-- A user token alone cannot request a longer Storage signature.
drop policy if exists maktab_portal_file_read on storage.objects;
