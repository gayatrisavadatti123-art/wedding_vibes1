# Wedding Vibes Photography

## Section gallery update (v2)

The public site now includes full-width blurred photography environments, sharp aspect-preserving responsive galleries, 3D tilt/entrance/parallax, per-section photo selection and admin-only publication. See UPDATE_README.md and SECTION_GALLERY_TEST_REPORT.md. An existing installation should use the separate non-destructive update package rather than overwrite its configuration or database.

German-first, bilingual photography studio website and management application. This is a source-code deliverable, not a deployed or legally certified website.

## Architecture

- Next.js App Router + React, JavaScript/JSX, CSS responsive editorial design.
- Three.js photo-print installation in the cinematic hero; pointer motion, modest camera parallax, metal rings, intersection-aware rendering and reduced-motion fallback.
- FastAPI REST API, SQLAlchemy 2, SQLite for local development, PostgreSQL for deployment.
- Same-origin API and media reverse proxy; hashed passwords, hashed expiring sessions, HttpOnly/SameSite cookies, origin checks, validation, rate limits, private admin data, image re-encoding.
- Database tables: settings (content/rules), admins, auth_sessions, photos, bookings, reviews, enquiries. A unique photographer/date/slot constraint plus transactional calendar locking guards against overlapping requests for the same capacity slot.
- Native media upload with WebP conversion (JPEG/PNG/WebP/AVIF input if supported by Pillow), order, feature and visibility controls; profile/background/logo/favicon uploads and replacement.
- 18 AI-generated gallery placeholders and independent hero image. These are not real clients or samples of the studio's actual work. Real profiles, contact and legal information are intentionally not fabricated.

## Local startup (Windows PowerShell)

Unzip the project. Open two terminals.

Terminal 1:
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:DATABASE_URL="sqlite:///./wedding.db"
$env:ADMIN_EMAIL="your-real-admin-email@example.com"
$env:ADMIN_PASSWORD="replace-with-a-strong-unique-password"
$env:FRONTEND_ORIGIN="http://localhost:3000"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2:
```powershell
cd frontend
npm install
npm run dev
```

Public site: http://localhost:3000

Admin: http://localhost:3000/admin (use the email/password you set before starting the API).

API docs: http://127.0.0.1:8000/docs

The first startup creates the database tables and seed content. The password must contain at least 12 characters. Existing admin accounts are not overwritten when environment variables change; create a new distinct admin account by restarting with a different email, or use a reviewed administrative password reset procedure. Do not commit credentials.

## PostgreSQL / Docker Compose

Copy root `.env.example` to `.env`. Use strong unique values for both passwords; for the Compose database URL choose a long alphanumeric password or URL-encode reserved characters. Set the real admin email and deployment origin.

```powershell
docker compose up --build -d
docker compose ps
```

Ports: public frontend 3000; backend + DB internal only. PostgreSQL and uploaded photo volumes persist across container restarts. Use `docker compose logs -f backend` for API diagnostics.

## Configure the website

1. Sign in to /admin.
2. Change the studio name, logo, favicon, hero, two photographer names/profile images/description and contact destinations.
3. Edit the German and English copy, SEO title and description, category headings and background images.
4. Replace AI placeholder photos with rights-cleared studio work. Upload multiple photos, use drag-and-drop or position numbers to reorder, select up to the first four featured photos per category and publish/hide them. Changes are read by public pages when they reload.
5. Enter working weekdays, capacity per photographer and blocked dates. Pending requests reserve capacity until rejected/cancelled. A website visit alone never reserves anything.
6. Review and approve enquiries, manual bookings and testimonials. Customer review email addresses are not public.
7. Fill the legal notice and privacy policy, provide complete real contact details, and verify rights/consent for every photo. Do not publish before these are reviewed.

## SMTP notification

Supply SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM and NOTIFY_EMAIL in the API environment. SMTP uses STARTTLS. Booking/enquiry records are saved before notification; notification failure is logged and does not discard a request. Configure a monitored SMTP service and test deliverability. No credentials are sent to the frontend. No analytics provider is loaded by default.

## Production checklist

- Run `npm install`, `npm run build` and full browser end-to-end tests. The build environment used to create this delivery could not reach npm. Pin the generated lockfile, audit dependencies and test in staging.
- Use the Docker Compose deployment or host the frontend and FastAPI behind HTTPS on the same public domain. Configure TLS reverse proxy, set `FRONTEND_ORIGIN` to the exact HTTPS origin, `COOKIE_SECURE=true`, and set `NEXT_PUBLIC_SITE_URL` and admin website URL. Keep API docs and database inaccessible externally.
- Configure SMTP, backup/restore jobs for database and uploads, logging, uptime alerting, upload storage quota, and rate limiting at the reverse proxy (the application rate limiter is process-local).
- Replace all placeholder photos, verify accessibility, input validation and photo permissions, and test calendar concurrency on PostgreSQL. Pending request capacity release is manual; define the studio's retention/cancellation policy.
- Review German legal requirements with a qualified professional; the legal pages are editable empty-state placeholders, not legal advice or a compliance certification. No tracking is enabled. Add consent-gated analytics only after selecting a provider and reviewing legal requirements.
- Add real service locations and submit the sitemap to Google Search Console. No SEO ranking is guaranteed. German is default; English is a visitor language switch, not separately indexed locale URLs.
- Set database and upload retention policies and a process for customer data access/deletion. Photo deletion removes the gallery record, not shared physical files; implement a controlled orphaned-file cleanup so references remain intact.
- Use a supported PostgreSQL release and managed backups. Initial schema is in migrations/001_initial.sql; subsequent schema changes require versioned migrations and staging verification.

## Test

```powershell
cd backend
python -m pytest -q
```

For a direct database/business-logic smoke run independent of the HTTP test transport:
```powershell
python -u -m tests.smoke_direct
```

Tests cover API content, authentication, origin protection, booking lifecycle, concurrent same-slot submissions, blocked availability, review moderation, image validation/upload/hide/delete and enquiry persistence.

See TEST_REPORT.md for actual verification results and outstanding checks.
