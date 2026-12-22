# Wedding Vibes V9 — Administrator availability calendar

This is a frontend-only upgrade to the existing V8 project.
**Do not delete the existing project, .env, PostgreSQL volumes, or upload volumes.**
No backend or database migration is required.

## Install the calendar update
Extract the V9 ZIP over E:\marriage vibes website. The top-level directory
is wedding-vibes. Replace the files the ZIP contains, but keep all other files
and your existing .env intact.

From PowerShell:

    cd "E:\marriage vibes website\wedding-vibes"
    docker compose up -d --build --no-deps frontend
    docker compose ps

Open http://localhost:3000/admin, sign in using your current administrator login,
then choose Availability. Use Ctrl+F5 if the old interface remains cached.

## New calendar
- Select Allwin or Marc independently.
- Browse previous and next months or use Today.
- Red: approved / booked appointment, including the customer name,
  photographer, and photography type.
- Amber: pending request. Green: available. Grey: closed or past.
- Click any date to see its complete active booking list.
- Multiple sessions per date are displayed individually. Remaining slots
  are shown when the existing studio capacity allows them.
- Older booked dates remain visible for reference. Cancelled and rejected
  entries no longer reserve dates; their records remain in Bookings.
- Refresh reloads actual booking data. Saved shared capacity, working days,
  and blocked dates remain configurable below the calendar.
- Mobile shows a compact month calendar and full booked-day agenda.
- Booking details are visible only in the signed-in Admin interface.
  Public booking availability does not disclose customer names.

## Verification
34 model tests and the actual JSX render-contract tests passed. Fixture
rendering checked both photographer filters, status colors, customer and
photoshoot information, date selection, and bilingual admin rendering.
The existing public pages and gallery controls also passed. Docker rebuild
and live visual verification must be performed on the installed application.

## Credentials and data
Do not copy .env.example over your existing .env. No new password is needed.
The full project archive deliberately excludes .env, and the patch only changes
specific frontend source files and tests. Never use docker compose down -v.