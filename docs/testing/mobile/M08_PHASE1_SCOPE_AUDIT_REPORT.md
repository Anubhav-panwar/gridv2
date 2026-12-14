# M08 — Phase 1 Scope Audit Report

**Date:** 2026-12-12
**Project:** Grid V2 Mobile
**Platform:** Expo SDK 58 · React Native 0.88.2 · expo-router ~58.0.35
**Sources:** `docs/CONTRACT_SCOPE_EXTRACTED.md`, `docs/PHASE_1_TASKS.md`, `docs/DEVELOPMENT_PROGRESS.md`, `references/Grid V101 - Mobile App.html`

---

## 1. Build health

| Check | Result |
|---|---|
| `tsc --noEmit` | **CLEAN** — 0 errors |
| Jest | **616 / 616 PASS** — 10 suites |

---

## 2. Fully implemented modules

| Module | Key screens / files |
|---|---|
| **M01 Auth** | `app/(auth)/login.tsx` · `src/auth/store.ts` — login, SecureStore, refresh, /me |
| **M02 Shell** | `app/(app)/_layout.tsx` · `app/(app)/more.tsx` — tab bar, role-aware More screen, protected routes |
| **M03 Today** | `app/(app)/today.tsx` — personal feed, IST day bounds, task/follow-up timeline |
| **M04 Tasks** | `app/(app)/tasks.tsx` — list, create, detail, status change, comments |
| **M05 Follow-ups** | `app/(app)/followups.tsx` — list (all filters), mark done |

All five pass tsc and have automated jest + manual XLSX coverage.

---

## 3. Partial modules

### M06 Field Activity
- ✅ Member working day start/end, office check-in (GPS), site visit check-in/out, planned visit check-in
- ⚠ Background GPS tracking: `src/field-activity/tracking.ts` exists as a stub but Expo `TaskManager` background task is not registered
- ⚠ Manager live map on phone: V101 Mobile shows the manager's live map; current implementation is web-only

### M07A Industrial Leads
- ✅ List (search, stage filter, pagination), detail (all sections), Add Note, Change Stage
- ❌ **Create lead** — 3-step form not implemented on mobile
- ❌ **Edit lead** — no edit screen on mobile

### M07B Retail Leads
- ✅ List, detail, Add Note, Change Stage, margin Admin-only enforced (API + mobile display)
- ❌ Create lead, Edit lead

### M07C TEaaS Leads
- ✅ List, detail, Add Note, Change Stage, WON displays as "Active"
- ❌ Create lead, Edit lead

---

## 4. Missing Phase 1 mobile features

| Gap | Description | Priority |
|---|---|---|
| **G01** | Lead Create — no new lead form for any type | HIGH |
| **G02** | Lead Edit — no edit screen for any type | HIGH |
| **G03** | Dashboard on mobile — not implemented | HIGH |
| **G04** | Priority Parameters (read-only screen) | MEDIUM |
| **G05** | Masters (read-only screen) | MEDIUM |
| **G06** | My Reporting Time screen | MEDIUM |
| **G07** | My Profile detail screen | MEDIUM |
| **G08** | Manager live map (phone) — Field Activity | MEDIUM |
| **G09** | Offline queue / SQLite retry | LOW |
| **G10** | Background GPS via Expo TaskManager | LOW |
| **G11** | Custom role editor — BLOCKED (6-level semantics undefined) | BLOCKED |

The More screen already has menu items for G04–G07 (Priority Parameters, Masters, My Reporting Time, My Profile) and "Offline drafts & sync" — none have `onPress` navigation wired yet.

---

## 5. Phase 2 exclusions (confirmed)

The following prototype screens are intentionally excluded from Phase 1 per signed contract and `PHASE_1_TASKS.md`:

- Vendors / Items / Price comparison / BOQ
- Proposal Builder
- Reports & Analytics
- Leave management
- People / Directory
- Announcements + Push Notifications (FCM/APNs)

Admin setup (Settings, role editor, Offices, System Activity) stays web-only by contract.

---

## 6. Test coverage reconciliation

| Module | Jest tests | XLSX auto rows | Manual rows | Status |
|---|---|---|---|---|
| M01 | 15 | 15 | 22 | ✅ |
| M02 | 26 | 26 | 12 | ✅ |
| M03 | 37 | 37 | 29 | ✅ |
| M04 | 62 | 62 | 27 | ✅ |
| M05 | 74 | 74 | 41 | ✅ |
| M06 | 78 | 78 | 41 | ✅ |
| M07A | 139 | 139 | 41 | ✅ |
| M07B | 86 | 86 | 56 | ✅ |
| M07C | 99 | 100 | 42 | ⚠ 1 extra row |
| **Total** | **616** | **617** | **321** | |

**M07C discrepancy (+1 XLSX auto row):** The XLSX has one combined DV-scenario summary row that describes two related `it()` calls as a single acceptance criterion. No test logic is missing; all 99 `it()` calls pass. This is a documentation artefact in the script, not a coverage gap.

---

## 7. Permission summary

| Role | Leads view | Leads create/edit | Retail margin | Field Activity | Dashboard |
|---|---|---|---|---|---|
| ADMIN | All org | Yes | Visible | Web admin | Web + (web) |
| MANAGER | Own + team | Yes | Hidden | Web admin | Web + (web) |
| MEMBER | Own leads | Yes | Hidden | Check-in/out | Web + (web) |

Retail margin `marginAmount` / `retailMarginAmount` is stripped from non-Admin in both the API response and the mobile detail screen. ✅

Custom role 6-level permission semantics remain undefined by client — no guessed implementation added. Existing Admin / Manager / Member behavior is preserved.

---

## 8. Outstanding client clarifications

1. **Six access levels** — the signed contract specifies six levels per page but provides no names or definitions. Required before any custom role editor can be built.
2. **Manager live map on phone** — V101 Mobile shows the live map on the manager's phone. The current contract brief conflicts on whether Manager gets the team web monitor vs phone map.
3. **Lead Create on mobile** — V101 Mobile shows a 3-step new lead form. Confirm Phase 1 scope includes create on mobile (most likely yes given the contract states "same features as web").
4. **Proposal Builder action on lead page** — V101 Mobile shows "Generate Proposal" in the lead page action row. Proposal Builder is Phase 2; confirm whether this button should be shown-but-disabled in Phase 1.

---

## 9. Deliverables

| File | Description |
|---|---|
| `mobile/docs/testing/mobile/M08_Phase1_Scope_Audit.xlsx` | 6-sheet audit workbook |
| `mobile/docs/testing/mobile/M08_PHASE1_SCOPE_AUDIT_REPORT.md` | This report |
| `mobile/scripts/gen-m08-audit-sheet.cjs` | Generator script |

---

## 10. Recommended next steps (in order)

1. **M09A** — Lead Create screens (all 3 types: Industrial, Retail, TEaaS) — highest Phase 1 gap
2. **M09B** — Lead Edit screens (all 3 types)
3. **M10** — Dashboard mobile screen
4. **M11** — Priority Parameters, Masters, My Reporting Time, My Profile (small screens)
5. **M12** — Wire More menu items to their screens
6. **M13** — Background GPS + Offline queue (larger infrastructure work)
7. **Clarification** — Get client response on 6-level permissions, Manager map, Proposal button

---

*Audit completed: 2026-12-12 · tsc clean · 616/616 jest PASS · Phase 1 mobile is partially complete*
