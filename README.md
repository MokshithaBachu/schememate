# SchemeMate (MVP)
Government financial scheme discovery and lending-partner matching for Indian entrepreneurs and students.
Stack: React + Vite + Tailwind (frontend), Flask (backend), MongoDB (database).

## Demonstration data (read this first)
- `backend/data.py` holds short summaries of 5 real schemes (Mudra, Stand-Up India, PMEGP, CSIS, PM-Vidyalaxmi) with official links. They are **demonstration data, not verified**: `last_verified` is empty. Check every rule and figure on the official portal before real use.
- **No real partners are bundled.** The two seeded partners are labelled SAMPLE and are placeholders. Add verified partners via the API (below).
- No fund-utilization or NPA data exists in this project.
- Eligibility results are indicative; the lender decides.

## Demo mode (quick tools only)
If the backend or MongoDB is unreachable, the website automatically switches to **demo mode** (yellow banner): eligibility, search, EMI, documents, partners and the assistant keep working from built-in demonstration data in `frontend/src/schemes.json` / `partners.json` (generated from `backend/data.py`; re-generate if you edit that file). Nothing is saved in demo mode.

## Prerequisites (macOS)
- Python 3.10+ (`python3 --version`), Node 18+ (`node --version`)
- MongoDB, either:
  - Local: `brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community`
  - Or MongoDB Atlas free tier: copy its connection string into `MONGO_URI`.

## Run
Terminal 1 (backend):
```
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then edit SECRET_KEY, ADMIN_EMAIL, ADMIN_PASSWORD
python app.py               # http://localhost:5000, seeds the DB and creates the admin on start
```
Terminal 2 (frontend):
```
cd frontend
npm install
npm run dev                 # http://localhost:5173 (proxies /api to port 5000)
```
Open http://localhost:5173. Backend/DB status: http://localhost:5000/api/health.

macOS note: if port 5000 is taken by AirPlay Receiver, set `PORT=5001` in `.env` and change the proxy target in `frontend/vite.config.js`.

## Try the full journey (about 5 minutes)
1. **Admin**: log in with `ADMIN_EMAIL`/`ADMIN_PASSWORD` (from `.env`). Keep this browser tab for later or use a private window.
2. **Partner**: Log out, register as "I represent a lender", fill the Institution profile (state/district, supported schemes, at least one verification reference), submit. Status shows *pending*.
3. **Admin**: log in, Partner approvals, review and Approve.
4. **Applicant**: register as an applicant, fill the Scheme Passport (entrepreneur, same state/district as the partner), press **Check My Eligibility**, open **Gap analysis** (tick documents), then **Find Suitable Partners**, preview what will be shared, tick the consent box and send the request.
5. **Partner**: log in, Requests tab: only the fields the applicant chose are visible; reply (e.g. "Need more information").
6. **Applicant**: Dashboard shows the reply, the application stage (marked "partner reported") and notifications; update the stage yourself, or withdraw the request/consent (the partner loses access).
7. **Admin**: Scheme updates, edit a scheme with a source note and tick "verified": a before/after entry appears in the Updates tab and applicants who saved the scheme are notified.

## Roles
| Role | Can do |
|---|---|
| Applicant | Passport, eligibility, gap analysis, save schemes, partner match, consent-based sharing, application tracking, notifications, assistant |
| Partner | Register institution (pending until admin approval), see only consented applicant data, respond to requests |
| Admin | Approve/reject partners, edit scheme info (logged with before/after), mark verification, view overview |
| Anonymous | Quick Check, scheme directory/search, partner locator (approved + sample only), EMI, updates, assistant |

Admin accounts cannot be self-registered; they are created from `ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env`.

## Configuration (`backend/.env`)
`MONGO_URI`, `MONGO_DB`, `PORT`, `SECRET_KEY` (signs login tokens, set your own), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_TOKEN` (legacy partner-add endpoint), `ANTHROPIC_API_KEY` (optional, enables AI answers), `AI_MODEL`, `FLASK_DEBUG`. Never commit `.env`.

## Database (MongoDB collections)
Existing, kept: `schemes` (now also `application_period`, `last_verified`; seeded only if missing so admin edits survive restarts), `partners` (migrated automatically: each gets `pid`, `status`, `verified`), `searches`.
New: `users` (email unique, hashed password, role), `profiles` (Scheme Passport), `saved` (saved schemes + documents marked ready), `applications` (stage, notes, date, history with source), `consents` (applicant to partner, fields, active/withdrawn), `requests` (request, consent id, snapshot of shared fields, partner responses), `scheme_updates` (before/after history), `notifications`.
Nothing is deleted from existing collections.

## API
Public: `GET /api/health, /api/schemes, /api/partners, /api/locations, /api/documents, /api/updates, /api/share/fields`; `POST /api/eligibility, /api/emi, /api/chat` (accepts `language` en/hi/kn/te and `use_profile`).
Auth: `POST /api/auth/register, /api/auth/login`; `GET /api/auth/me`. Send `Authorization: Bearer <token>`.
Applicant: `GET/PUT /api/me/profile`; `POST /api/me/eligibility` (`?all=1` for all categories); `GET /api/me/gap/<scheme>`; `GET /api/me/saved`; `PUT/DELETE /api/me/saved/<scheme>`; `PUT /api/me/saved/<scheme>/docs`; `GET /api/me/applications`; `PUT /api/me/applications/<scheme>`; `POST /api/me/partners/match`; `POST /api/me/share-preview`; `POST/GET /api/me/requests`; `POST /api/me/requests/<id>/withdraw`; `POST /api/me/consents/<id>/withdraw`; `GET /api/me/updates, /api/me/dashboard`.
Any logged-in user: `GET /api/me/notifications`; `POST /api/me/notifications/read`.
Partner: `GET/PUT /api/partner/profile`; `GET /api/partner/requests`; `POST /api/partner/requests/<id>/respond`.
Admin: `GET /api/admin/overview, /api/admin/partners`; `POST /api/admin/partners/<pid>/decision`; `PUT /api/admin/schemes/<id>`.
Legacy kept: `POST /api/partners` with `X-Admin-Token`.

## Security and privacy design
Passwords hashed (Werkzeug), signed 7-day tokens, role checks on every protected route, applicants only read their own records, partners only see requests addressed to their *approved* institution whose consent is active, and only the fields snapshotted at consent time. Withdrawing a request/consent wipes the snapshot. Server-side validation on all inputs.

## Tests
```
cd backend && python3 -m unittest discover -s tests -v
```
27 tests: eligibility engine, EMI, all original routes, plus auth/role checks, profile validation, gap analyzer, saved schemes, application tracking, partner registration to admin approval, matching, consent preview/sharing/withdrawal, privacy (other users and pending partners see nothing), scheme change history with notifications, multilingual assistant fallback. API tests use an in-memory stand-in for MongoDB (`tests/fake_db.py`), so they check application logic, not real MongoDB behavior. There are no automated frontend tests.

## Status: working vs prototype
- Implemented in backend and UI, logic covered by automated tests against the stand-in DB: accounts and roles, Passport, eligibility with reasons, gap analyzer, saved schemes, partner registration/approval, matching, consent sharing and withdrawal, change tracker (admin-managed), application journey, notifications, role dashboards.
- Prototype-only: partner "verification" is a manual admin review of text references (no file upload, no regulator/RBI lookup); application statuses are self-reported, with no bank or government integration; notifications are in-app only (no email/SMS); scheme change tracking is admin-entered, not automated; AI replies need your API key and are untested against the live API; non-English answers without an API key are limited to translated interface phrases (scheme text stays in English).
- Not done: password reset, email verification, admin UI to create/delete schemes or manage users, partner file uploads, rate limiting, automated frontend tests, deployment config.
- Not verified here: the React build (`npm run build`) and the app against a real MongoDB were not run in the build sandbox (no network). Run them locally and report any errors.
