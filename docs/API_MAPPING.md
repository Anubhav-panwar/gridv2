# Grid V2 Mobile – Phase 1 API Mapping

**Live API base:** `https://gridv2api.clearenergy.ai/api/v1`
**Configured in:** `Mobile/.env` → `EXPO_PUBLIC_API_URL`
**Client:** `src/lib/api.ts` → `request()` with CSRF + cookie-session auth
**Audit date:** 2026-12-17

---

## Module 1 — Authentication & Current User

| Endpoint | Method | Mobile Service | Screen(s) | Status |
|---|---|---|---|---|
| `/auth/login` | POST | `src/services/auth.ts → loginWithPassword()` | `app/(auth)/login.tsx` | ✅ Live |
| `/auth/logout` | POST | `src/services/auth.ts → logoutSession()` | `src/auth/store.ts → signOut()` | ✅ Live |
| `/auth/me` | GET | `src/services/auth.ts → fetchCurrentUser()` | `src/auth/store.ts → restoreSession()` | ✅ Live |
| `/auth/sessions` | GET | `src/services/auth.ts → listAuthSessions()` | Profile screen | ✅ Live |
| `/auth/sessions/:id` | DELETE | `src/services/auth.ts → revokeAuthSession()` | Profile screen | ✅ Live |
| `/auth/password/forgot` | POST | `src/services/auth.ts → requestPasswordForgot()` | `app/(auth)/forgot-password.tsx` | ✅ Live |
| `/auth/password/reset` | POST | `src/services/auth.ts → confirmPasswordReset()` | `app/(auth)/forgot-password.tsx` | ✅ Live |
| `/auth/password/change` | POST | `src/services/auth.ts → changeCurrentPassword()` | Profile screen | ✅ Live |
| `/auth/config` | GET | — | — | ⚪ Not needed (mobile uses password auth) |
| `/auth/zoho/start` | GET | — | — | ⚪ Not needed (web-only OAuth flow) |
| `/auth/zoho/callback` | GET | — | — | ⚪ Not needed (web-only OAuth flow) |
| `/auth/app/exchange` | POST | — | — | ⚪ Not needed (Zoho app ticket only) |

**CSRF / session management:** Fully implemented in `src/lib/api.ts` via `setCsrfToken()`, `restoreCsrfToken()`, and `expo-secure-store` for native persistence.

---

## Module 2 — Today Dashboard (Launchpad)

| Endpoint | Method | Mobile Service | Screen(s) | Status |
|---|---|---|---|---|
| `/today` | GET | `src/services/dashboard.ts → getToday()` | `app/(app)/today.tsx → ServerTodayScreen` | ✅ Live |
| `/tasks?page&pageSize&sortBy&sortOrder` | GET | `src/services/dashboard.ts → listTodayTasksWindow()` | `app/(app)/today.tsx` (By-the-hour tab) | ✅ Live |
| `/visits?fromDate&toDate` | GET | `src/services/dashboard.ts → listVisitsByDate()` | `app/(app)/today.tsx` (By-the-hour tab) | ✅ Live |

**Helper utilities built on top of `TodayPayload`:**
- `buildHeroSubtitle()` — attendance subtitle line
- `buildTodayInbox()` — Needs You list (leaves, attendance, announcements, notifications)
- `buildWeekStrip()` — week strip with dot markers
- `groupTeamToday()` — team attendance breakdown
- `findOwnAttendance()` — own check-in row
- `greetingForHour()` — Good morning / afternoon / evening (IST)

---

## Module 3 — Sales Dashboard & KPI

| Endpoint | Method | Mobile Service | Screen(s) | Status |
|---|---|---|---|---|
| `/dashboard?range=` | GET | `src/services/dashboard.ts → getDashboard()` | `app/(app)/dashboard.tsx → ServerDashboardScreen` | ✅ Live |
| `/search?q&page&pageSize` | GET | `src/services/directory.ts → searchRecords()` | `app/(app)/search.tsx` | ✅ Live |
| `/reports` | GET | — | `app/(app)/reports.tsx` | ⚪ Reports screen (Phase 2 scope) |
| `/reports/:id/run` | POST | — | — | ⚪ Phase 2 scope |
| `/reports/:id/drill-down` | POST | — | — | ⚪ Phase 2 scope |

**KPI computations implemented in `src/services/leads.ts`:**
- `computeSegmentKpis()` — Open leads, High priority, Follow-ups due, pipeline value tiles
- `sortTeamEngineers()` — leaderboard sort
- `formatSavingCrore()` — ₹ Cr / L formatting

---

## Module 4 — Leads Module

### Core CRUD

| Endpoint | Method | Mobile Service | Status |
|---|---|---|---|
| `GET /leads` | GET | `listLeads()` | ✅ Live |
| `POST /leads` | POST | `createLead()` | ✅ Live |
| `GET /leads/summary` | GET | `getLeadSummary()` | ✅ Live |
| `GET /leads/form-options` | GET | `getLeadOptions()` | ✅ Live |
| `GET /leads/check-duplicate` | GET | `checkDuplicateLead()` | ✅ Live |
| `POST /leads/estimate-preview` | POST | `previewLeadEstimate()` | ✅ Live |
| `GET /leads/:id` | GET | `getLead()` | ✅ Live |
| `PATCH /leads/:id` | PATCH | `updateLead()` | ✅ Live |
| `DELETE /leads/:id` | DELETE | `deleteLead()` | ✅ Live |

### Sub-resources & Actions

| Endpoint | Method | Mobile Service | Status |
|---|---|---|---|
| `PATCH /leads/:id/stage` | PATCH | `updateLeadStage()` | ✅ Live |
| `PATCH /leads/:id/owner` | PATCH | `updateLeadOwner()` | ✅ Live |
| `PATCH /leads/:id/follow-up` | PATCH | `updateLeadFollowUp()` | ✅ Live |
| `GET /leads/:id/follow-ups` | GET | `listLeadFollowUps()` | ✅ Live |
| `POST /leads/:id/follow-ups` | POST | `createLeadFollowUp()` | ✅ Live |
| `GET /leads/:id/contact-logs` | GET | `listLeadContactLogs()` | ✅ Live |
| `POST /leads/:id/contact-logs` | POST | `createLeadContactLog()` | ✅ Live |
| `GET /leads/:id/tasks` | GET | `listLeadTasks()` | ✅ Live |
| `GET /leads/:id/timeline` | GET | `getLeadTimeline()` | ✅ Live |
| `GET /leads/:id/estimate` | GET | `getLeadEstimate()` | ✅ Live |
| `GET /leads/:id/score` | GET | `getLeadScore()` | ✅ Live |
| `PUT /leads/:id/site-location` | PUT | `updateLeadSiteLocation()` | ✅ Live |
| `GET /comments?entityType=leads&entityId=` | GET | `listLeadComments()` | ✅ Live |
| `POST /comments` | POST | `createLeadComment()` | ✅ Live |
| `POST /comments/:id/reactions` | POST | `addCommentReaction()` | ✅ Live |
| `DELETE /comments/:id/reactions/:code` | DELETE | `removeCommentReaction()` | ✅ Live |
| `GET /reminders?entityType=leads&entityId=` | GET | `listLeadReminders()` | ✅ Live |
| `POST /reminders` | POST | `createLeadReminder()` | ✅ Live |
| `GET /visits?leadId=` | GET | `listLeadVisits()` | ✅ Live |

### Import / Export (not implemented — Phase 2 / web-only)
- `GET /leads/import/template` — ⚪ web-only
- `POST /leads/import/preview` — ⚪ web-only
- `POST /leads/import/commit` — ⚪ web-only
- `POST /leads/export` — ⚪ web-only

### Screens that consume Leads APIs

| Screen | Segment | Status |
|---|---|---|
| `app/(app)/leads/index.tsx` | All segments | ✅ |
| `app/(app)/leads/industrial/index.tsx` | Industrial | ✅ |
| `app/(app)/leads/retail/index.tsx` | Retail | ✅ |
| `app/(app)/leads/teaas/index.tsx` | TEaaS | ✅ |
| `app/(app)/leads/industrial/[id].tsx` | Industrial detail | ✅ |
| `app/(app)/leads/retail/[id].tsx` | Retail detail | ✅ |
| `app/(app)/leads/teaas/[id].tsx` | TEaaS detail | ✅ |
| `app/(app)/leads/industrial/new.tsx` | Create industrial | ✅ |
| `app/(app)/leads/retail/new.tsx` | Create retail | ✅ |
| `app/(app)/leads/teaas/new.tsx` | Create TEaaS | ✅ |
| `app/(app)/leads/estimate.tsx` | Estimate preview | ✅ |

---

## Summary

| Module | Endpoints | Live | Not Needed | Phase 2 |
|---|---|---|---|---|
| Auth | 12 | 8 | 4 | 0 |
| Today / Launchpad | 3 | 3 | 0 | 0 |
| Sales Dashboard & KPIs | 5 | 2 | 0 | 3 |
| Leads Core | 9 | 9 | 0 | 4 |
| Leads Sub-resources | 19 | 19 | 0 | 0 |
| **Total** | **48** | **41** | **4** | **7** |

**TypeScript:** `npx tsc --noEmit` → 0 errors
**Live API URL:** `https://gridv2api.clearenergy.ai/api/v1` (set in `.env` and hardcoded fallback in `api.ts`)
**Session storage:** expo-secure-store (native) / sessionStorage (web)
**Auth mechanism:** HTTP-only cookie (`grid_session`) + CSRF token header (`X-CSRF-Token`)
