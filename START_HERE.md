# Wedding Vibes V8 — Reference-matched Home design

## Install the update without removing your .env or database

1. Keep the existing project folder, .env, uploaded photos and Docker data.
2. Extract this ZIP over E:\marriage vibes website (not inside the wedding-vibes
   folder itself). The archive contains the top-level wedding-vibes folder.
3. Open PowerShell and run:

       cd "E:\marriage vibes website\wedding-vibes"
       docker compose up -d --build backend frontend
       docker compose ps

4. Open http://localhost:3000/ and press Ctrl+F5.

Do not run docker compose down -v. No database reset is necessary.
If .env is missing, copy .env.example to .env and restore your original
PostgreSQL password and chosen administrator login.

## Admin login

Open http://localhost:3000/admin. Your email and configured password are
ADMIN_EMAIL and ADMIN_PASSWORD in your existing .env file. Do not share
or commit .env. The ZIP deliberately excludes all actual credentials.
An existing database account may have a different password than the
environment because changing .env alone does not reset a saved password.

After building V8, check the configured credentials without printing the password:

       docker compose exec backend python -m app.reset_admin_password --check

If the saved account has a different password, reset it interactively:

       docker compose exec backend python -m app.reset_admin_password

Confirm only if you want to reset your current administrator. Choose a
strong new password (12+ characters) and record it privately. Existing
sessions for that account will be signed out. Update ADMIN_PASSWORD in
.env to the new value so environment and database agree. This will not
change PostgreSQL, photos, contact information, or booking data.

## V8 reference refinements

- Original floral camera logo with no visible surrounding cream rectangle:
  light paper is visually neutralized, the outer margins feathered, and
  artwork blended into the existing ivory header and actual hero photo.
- Large header logo, clear horizontal navigation, original color palette.
- Left heading, content width and line spacing adjusted to the screenshot.
- Original sharp artwork on the right, three gold curves, soft ivory glow,
  muted 3D accent and a small glint above the wedding image background.
- Responsive mobile layout retained.
- Existing photographer contacts, albums, service pages, booking calendar,
  forms, admin and uploaded photographs retained.

## Verification

The V7 live site was inspected at the reference desktop size and the mobile
layout; a visible paper rectangle was confirmed. The V8 patch specifically
addresses that compositing issue, while preserving the actual original image.
Structural tests verify 40 sections across all 8 bilingual pages; all 26 model
tests passed. The admin utility is local-only and does not expose credentials.
The browser prevented opening the workspace's local preview; verify the final
V8 appearance in the running Docker application after rebuilding.