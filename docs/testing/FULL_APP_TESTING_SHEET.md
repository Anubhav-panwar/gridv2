# Grid V101 Mobile App — Full Testing Sheet
**All 23 Modules · Role-wise · With Sample Data**
Date: 2026-12-28

---

## HOW TO USE THIS SHEET
1. Log in with the role being tested (ADMIN / MANAGER / MEMBER)
2. Use the exact sample data provided to avoid validation errors
3. Mark each test: **PASS** / **FAIL** / **SKIP** (if role cannot access)
4. Note any bugs in the Notes column

---

## TEST ACCOUNTS

| Role | Email | Access Level |
|------|-------|-------------|
| ADMIN | admin@clearenergy.ai | Full access — all modules, edit everything |
| MANAGER | manager@clearenergy.ai | Team view, approve leaves, field activity |
| MEMBER | member@clearenergy.ai | Own leads/tasks only, read-only on some |

---

## MODULE MAP (23 modules)

| # | Mockup Module | App Screen/Route | Tab |
|---|--------------|-----------------|-----|
| 0 | Overview | — (mockup index) | — |
| 1 | Leads grid | `/(app)/leads` | Leads |
| 2 | Lead form | `/(app)/leads/create` | Leads |
| 3 | Lead page | `/(app)/leads/[id]` | Leads |
| 4 | Vendors | `/(app)/vendors` | Vendors |
| 5 | Vendor form | `/(app)/vendors/new` | Vendors |
| 6 | Vendor page | `/(app)/vendors/[id]` | Vendors |
| 7 | Items | `/(app)/items` | More |
| 8 | Price comparison | `/(app)/vendors/compare` | Vendors |
| 9 | Priority parameters | `/(app)/priority` | More |
| 10 | Reports & analytics | `/(app)/reports` | More |
| 11 | Masters | `/(app)/masters` | More |
| 12 | Android · iOS (Login) | `/(auth)/login` | — |
| 13 | Proposal builder | `/(app)/proposal` | More |
| 14 | Field Activity | `/(app)/checkins` + `/(app)/activity` | More |
| 15 | Task filters | `/(app)/tasks` | Tasks |
| 16 | Reminders & comments | `/(app)/notifications` | Today |
| 17 | Lead follow-ups | `/(app)/followups` | More |
| 18 | Leave appeals | `/(app)/leaves` | More |
| 19 | Announcements | `/(app)/announcements` | More |
| 20 | Reporting timings | `/(app)/timings` | More |
| 21 | Dashboard | `/(app)/dashboard` | More |
| 22 | People | `/(app)/people` | More |
| 23 | Screen index / Inventory | `/(app)/inventory` | More |

---

---

# MODULE 1 — LEADS GRID

## Role: ALL ROLES

**Navigation:** Bottom tab → Leads

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| L-1 | Open Leads tab | List of leads loads, search bar visible | | | |
| L-2 | Pull to refresh | Spinner shows, list reloads | | | |
| L-3 | Tap search box | Keyboard opens, type "K2" → results filter | | | |
| L-4 | Search results tap | Tap a result → Lead page opens | | | |
| L-5 | Filter by Stage | Tap filter icon → select "Negotiation" → list filters | | | |
| L-6 | Filter by State | Tap State filter → select "Telangana" → list filters | | | |
| L-7 | Score badges | Each card shows score band (High/Mid/Low) | | | |
| L-8 | Saving display | Each card shows ₹ savings/year | | | |
| L-9 | Fab / New lead | "+" button → navigates to Lead form | | | SKIP (if no create perm) |

---

# MODULE 2 — LEAD FORM (Create)

**Navigation:** Leads tab → "+" button

## Sample Data to Fill

```
Step 1 — Company & Contact
  Company name:   Test Steel Industries Pvt Ltd
  Short name:     Test Steel
  Contact name:   Mr. Ravi Kumar
  Designation:    General Manager
  Phone:          9876543210
  Email:          ravi@teststeel.com
  City:           Pune
  State:          Maharashtra
  Address:        Plot 45, MIDC Bhosari, Pune

Step 2 — Plant & Fuel
  Plant type:     Steel / Foundry
  Equipment:      Induction furnace
  Qty:            2
  Capacity:       500 kW each
  Current fuel:   Light diesel oil (LDO)
  Daily use:      5000 L/day
  Operating hrs:  10 hrs/day

Step 3 — Stage & Notes
  Stage:          New
  Follow-up date: (tomorrow's date)
  Assigned to:    (yourself)
  Notes:          Initial inquiry. LDO-only furnace. Interested in LPG conversion.
```

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| LF-1 | Open lead form | Step 1 opens, progress bar shows 1/3 | | | |
| LF-2 | Fill Step 1, tap Next | Validation passes, moves to Step 2 | | | |
| LF-3 | Leave Company blank, tap Next | Error: "Company name is required" | | | |
| LF-4 | Fill Step 2, tap Next | Moves to Step 3 with LPG estimate shown | | | |
| LF-5 | Fill Step 3, tap Submit | Success alert, navigates to lead page | | | |
| LF-6 | Edit lead | Open saved lead → Edit → change stage to "Contacted" → Save | | | |
| LF-7 | Assign to member | Assigned to dropdown shows team members (ADMIN/MGR only) | | | SKIP |

---

# MODULE 3 — LEAD PAGE

**Navigation:** Leads → tap any lead card

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| LP-1 | Open lead | Full page loads — company, contact, stage, KPIs | | | |
| LP-2 | Timeline | Activity timeline visible at bottom | | | |
| LP-3 | Add note | Tap "Add note" → type note → Save | | | |
| LP-4 | Log call | Tap "Log call" → filled with today's date | | | |
| LP-5 | Change stage | Tap stage chip → select "Site Survey" → saves | | | |
| LP-6 | Tasks tab | Switch to Tasks tab → shows linked tasks | | | |
| LP-7 | Documents tab | Switch to Documents tab | | | |
| LP-8 | Edit lead | Tap edit icon → form opens with pre-filled data | | | |
| LP-9 | Delete lead | ADMIN: trash icon → confirm → moved to trash | | SKIP | SKIP |
| LP-10 | Fuel savings card | ₹ savings/year and CO₂ cards visible | | | |

---

# MODULE 4 — VENDORS

**Navigation:** Bottom tab → Vendors

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| V-1 | Open Vendors tab | List loads, search bar visible | | | |
| V-2 | Search vendor | Type "Rawal" → results filter | | | |
| V-3 | Filter by category | Tap filter → select "Gas equipment" | | | |
| V-4 | Vendor card | Shows name, city, approval status badge | | | |
| V-5 | Tap vendor card | Opens vendor page | | | |
| V-6 | "+" new vendor | Opens vendor form | | SKIP | SKIP |

---

# MODULE 5 — VENDOR FORM

**Navigation:** Vendors tab → "+" button

## Sample Data to Fill

```
Step 1 — Identity
  Company name:   Rawal Gas Equipment Pvt Ltd
  Short name:     Rawal Gas
  GST:            27AABCR1234F1Z5
  PAN:            AABCR1234F
  Address:        MIDC Ambad, Nashik, Maharashtra
  Category:       Gas equipment

Step 2 — Contacts
  Contact name:   Mr. Suresh Rawal
  Designation:    Director
  Phone:          9823456789
  Email:          suresh@rawalgas.com

Step 3 — Items supplied
  Category:       Pressure regulators
  Sub-category:   High pressure
  Items:          (tick 2-3 items from the list)

Step 4 — Commercial terms
  Payment terms:  30 days net
  Currency:       INR
  Lead time:      7 days
```

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| VF-1 | Open vendor form | Step 1 opens | | SKIP | SKIP |
| VF-2 | Fill all 4 steps | Each step validates correctly | | SKIP | SKIP |
| VF-3 | Submit | Success → navigates to vendor page | | SKIP | SKIP |
| VF-4 | Add quotation | On vendor page → "Add quote" → item picker opens | | SKIP | SKIP |

---

# MODULE 6 — VENDOR PAGE

**Navigation:** Vendors → tap any vendor

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| VP-1 | Open vendor | Identity, contacts, approval status visible | | | |
| VP-2 | Contacts section | Phone numbers shown with call/WhatsApp buttons | | | |
| VP-3 | Items supplied | Chips showing supplied item categories | | | |
| VP-4 | Approval status | Badge: Approved / Pending / Expired | | | |
| VP-5 | Add quote | Tap "Add quote" → item picker → quantity/price | | SKIP | SKIP |
| VP-6 | Edit vendor | Pencil icon → form opens pre-filled | | SKIP | SKIP |

---

# MODULE 7 — ITEMS MASTER

**Navigation:** More → Items master

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| I-1 | Open items list | 927 items catalogue loads | | | |
| I-2 | Search item | Type "regulator" → filters results | | | |
| I-3 | Category filter | Tap category chip → list filters | | | |
| I-4 | Item card | Shows name, code, unit, category | | | |
| I-5 | Tap item | Opens item page with vendor quotes | | | |
| I-6 | New item request | ADMIN/MGR: tap "Request new item" | | | |
| I-7 | Approve item | ADMIN: pending requests tab → Approve | | SKIP | SKIP |

---

# MODULE 8 — PRICE COMPARISON

**Navigation:** Vendors → tap item with multiple vendor quotes → Compare

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| PC-1 | Compare button | Appears when item has 2+ vendor quotes | | | |
| PC-2 | Compare view | Table showing each vendor's price, lead time | | | |
| PC-3 | Sort by price | Cheapest vendor highlighted | | | |

---

# MODULE 9 — PRIORITY PARAMETERS

**Navigation:** More → Priority parameters

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| PP-1 | Open screen | Weights, tiers, cadence table visible | | | |
| PP-2 | Read-only for MEMBER | No edit buttons visible | SKIP | SKIP | |
| PP-3 | ADMIN can edit | Edit buttons visible, tap to change weight | | SKIP | SKIP |
| PP-4 | Cadence table | "New: 2 days, Contacted: 3 days..." visible | | | |
| PP-5 | Estimate basis | LPG price, conversion rates shown | | | |

---

# MODULE 10 — REPORTS & ANALYTICS

**Navigation:** More → Reports & analytics

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| R-1 | Open reports | 4 segments: Pipeline, Field, Team, Export | | | SKIP (if no perm) |
| R-2 | Pipeline tab | Funnel chart, stage counts visible | | | |
| R-3 | Date filter | Tap date range → select "Last 30 days" → updates | | | |
| R-4 | State filter | Filter by Maharashtra → numbers update | | | |
| R-5 | Sales engineer filter | ADMIN: filter by person → updates | | | SKIP |
| R-6 | Table view | Toggle to table → numbers in rows | | | |
| R-7 | Export | Tap export → CSV/PDF option | | | SKIP |

---

# MODULE 11 — MASTERS

**Navigation:** More → Masters

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| M-1 | Open masters | Plant types list visible | | | |
| M-2 | Plant type → equipment | Tap "Steel / Foundry" → shows linked equipment | | | |
| M-3 | Equipment list | Each equipment shows capacity unit | | | |
| M-4 | Fuels list | LPG, LDO, HSD, PNG visible | | | |
| M-5 | ADMIN edit | Tap edit → inline edit field → save | | SKIP | SKIP |
| M-6 | Sync status | Last synced timestamp shown | | | |

---

# MODULE 12 — LOGIN SCREEN (Android · iOS)

**Navigation:** App launch → Login

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| LS-1 | App opens | Login screen shows Clear Energy logo | | | |
| LS-2 | Zoho button | "Sign in with Zoho" button visible | | | |
| LS-3 | Tap Zoho | System browser opens Zoho login page | | | |
| LS-4 | Zoho auth | Sign in with @clearenergy.ai account | | | |
| LS-5 | Redirect back | App opens, navigates to Today screen | | | |
| LS-6 | iOS redirect | Same flow works on iOS | | | |
| LS-7 | Android redirect | Same flow works on Android (deep link) | | | |
| LS-8 | Sign out | More → Sign out → returns to login | | | |

---

# MODULE 13 — PROPOSAL BUILDER

**Navigation:** More → Proposal Builder

## Sample Data to Fill

```
Step 1 — Customer & contact
  Company:        Test Asphalt Industries Ltd
  Short name:     Test Asphalt
  Attention:      Mr. D K Raju, SVP
  Address:        Bhongir, Telangana

Step 2 — Plant & equipment
  Industry:       Asphalt / hot mix plants
  Equipment:      Dryer drum burner
  Qty:            1
  Capacity:       160 TPH

Step 3 — Fuel & consumption
  Current fuel:   Light diesel oil (LDO)
  Operating hrs:  10 hrs/day
  Daily use:      2700 L/day
  Monthly:        (tap auto-fill = 81,000 L)

Step 4 — Commercial terms
  Model:          Zero capex
  Install days:   45
  LPG discount:   12%
  Site note:      LDO-only burner to be replaced

Step 5 — Gas bank & cost
  (leave overrides blank — use suggestions)
  Area:           20 m x 5 m

Step 6 — Review
  Check KPIs, then Save
```

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| PB-1 | Open Proposal Builder | Form loads, Step 1 visible | | | |
| PB-2 | Fill all 6 steps | Each step validates, Next works | | | |
| PB-3 | Review KPIs | 4 KPI cards: Saving/month, Saving/year, CO2, BOQ | | | |
| PB-4 | Bar chart | 19-month trend chart visible on Step 6 | | | |
| PB-5 | Save to Grid | Alert: "Proposal saved — CE-XXXX" | | | |
| PB-6 | Export PDF | After saving, PDF generates and opens | | | |
| PB-7 | Saved proposals | ⋯ menu → "Saved proposals" → list shows | | | |
| PB-8 | Open saved | Tap "Open" → form loads with saved data | | | |
| PB-9 | Update | Change company name → tap "Update" → confirms | | | |
| PB-10 | Delete proposal | Tap "Delete" → confirm → removed from list | | | |
| PB-11 | Full package | "Full package" button → ZIP file | | | |
| PB-12 | Start blank | ⋯ menu → "Start blank" → form resets | | | |

---

# MODULE 14 — FIELD ACTIVITY

**Navigation:** More → Field activity

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| FA-1 | Open field activity | Check-ins screen loads | | | |
| FA-2 | Check-ins list | Shows today's check-ins with status | | | |
| FA-3 | Live map | ADMIN/MGR: tap Live map → map with pins | | | SKIP |
| FA-4 | Location setup | First time: permission prompts appear | | | |
| FA-5 | Start my day | MEMBER: "Start my day" button → tracking begins | SKIP | SKIP | |
| FA-6 | Check in at site | Member arrives → "Check in" → timer starts | SKIP | SKIP | |
| FA-7 | Check out | Tap "Check out" → saves time on site | SKIP | SKIP | |
| FA-8 | End my day | Tap "End my day" → confirms → stops tracking | SKIP | SKIP | |
| FA-9 | Day report | MGR/ADMIN: pick date → team totals, person cards | | | SKIP |
| FA-10 | Person's day | Tap person card → route map, timeline | | | SKIP |
| FA-11 | Performance | MGR: "Performance" tab → today's metrics | | | SKIP |
| FA-12 | Download Excel | Day report → "Download Excel" → CSV saves | | | SKIP |

---

# MODULE 15 — TASKS

**Navigation:** Bottom tab → Tasks

## Sample Data to Fill

```
New Task:
  Title:        Site survey — Test Steel
  Type:         Site visit
  Lead:         Test Steel Industries Pvt Ltd
  Due date:     (tomorrow)
  Priority:     High
  Assigned to:  (yourself)
  Notes:        Confirm gas bank location and burner specs
```

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| T-1 | Open Tasks tab | List loads — today, overdue, upcoming sections | | | |
| T-2 | Filter: All | "All" chip selected → all tasks show | | | |
| T-3 | Filter: Mine | "Mine" chip → only my tasks | | | |
| T-4 | Filter: Overdue | "Overdue" chip → only overdue | | | |
| T-5 | Filter: By lead | Tap lead name chip → tasks for that lead | | | |
| T-6 | Create task | Tap "+" → modal opens | | | |
| T-7 | Fill task form | Use sample data above → Save | | | |
| T-8 | Lead picker | In task form: tap "Link lead" → search "Test Steel" → select | | | |
| T-9 | Complete task | Tap checkmark → task moves to Done | | | |
| T-10 | Reopen task | Tap completed task → "Reopen" | | | |
| T-11 | Delete task | Swipe left → delete → confirm | | | |
| T-12 | ADMIN sees all | Tasks tab shows full team's tasks | | SKIP | SKIP |

---

# MODULE 16 — REMINDERS & COMMENTS / NOTIFICATIONS

**Navigation:** Bell icon (top right on any screen) OR More → Notifications

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| N-1 | Open notifications | List of notifications loads | | | |
| N-2 | Unread count | Bell icon shows badge count | | | |
| N-3 | Tap notification | Navigates to relevant screen (lead/task/etc) | | | |
| N-4 | Mark read | Tap → notification marked as read, badge decrements | | | |
| N-5 | Mark all read | "Mark all read" button clears all | | | |
| N-6 | Lead comment | Go to lead → "Add note" → saves as activity | | | |
| N-7 | Task reminder | Overdue task creates notification | | | |

---

# MODULE 17 — LEAD FOLLOW-UPS

**Navigation:** More → Follow-ups

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| FU-1 | Open follow-ups | List loads — Overdue, Today, This week sections | | | |
| FU-2 | Overdue section | Red badge on overdue items | | | |
| FU-3 | Tap lead | Opens lead page | | | |
| FU-4 | Reschedule | Tap reschedule → date picker → new date saves | | | |
| FU-5 | Mark done | Tap checkmark → moved to Done | | | |
| FU-6 | ADMIN sees all | All team's follow-ups visible | | SKIP | SKIP |
| FU-7 | MEMBER sees own | Only own follow-ups | SKIP | SKIP | |

---

# MODULE 18 — LEAVE / LEAVE APPEALS

**Navigation:** More → Leave

## Sample Data to Fill

```
New Leave Request:
  Type:       Casual leave
  From date:  (3 days from today)
  To date:    (4 days from today)
  Reason:     Personal work
  Days:       2
```

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| LE-1 | Open leaves | Leave balance card + request list visible | | | |
| LE-2 | Balance card | Shows CL, SL, PL balances | | | |
| LE-3 | New request | Tap "Apply leave" → fill form above → Submit | | | |
| LE-4 | Leave in calendar | Applied leave shows in calendar view | | | |
| LE-5 | MANAGER approve | MGR: Pending tab → "Approve" on request | | | SKIP |
| LE-6 | MANAGER reject | MGR: Pending tab → "Reject" with reason | | | SKIP |
| LE-7 | Appeal | MEMBER: Rejected leave → "Appeal" → type reason | SKIP | SKIP | |
| LE-8 | Appeal review | MGR: Appeals tab → approve or reject appeal | | | SKIP |
| LE-9 | ADMIN sees all | All team's requests visible | | SKIP | SKIP |

---

# MODULE 19 — ANNOUNCEMENTS

**Navigation:** More → Announcements

## Sample Data to Fill

```
New Announcement (ADMIN only):
  Title:      Year-end office closure
  Body:       Office will be closed from 31 Dec to 2 Jan. Report on 3 Jan.
  Audience:   All
  Channels:   App + Email
  Urgency:    Normal
```

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| AN-1 | Open announcements | List of active announcements | | | |
| AN-2 | Read announcement | Tap → full text, date, who sent | | | |
| AN-3 | Acknowledge | Tap "Acknowledge" → marked read | | | |
| AN-4 | Compose (ADMIN) | "+" button visible → form opens | | SKIP | SKIP |
| AN-5 | Fill & send | Use sample data → Send → appears in list | | SKIP | SKIP |
| AN-6 | Audience filter | "Roles" mode: only relevant roles see it | | | |
| AN-7 | Edit draft | ADMIN: edit unsent → update | | SKIP | SKIP |

---

# MODULE 20 — REPORTING TIMINGS

**Navigation:** More → Reporting timings

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| RT-1 | Open timings | List of people + their reporting times | | | SKIP (shows own only) |
| RT-2 | MEMBER: own time | Shows "My reporting time" — single row | SKIP | SKIP | |
| RT-3 | ADMIN: all people | Full list, each row editable | | SKIP | SKIP |
| RT-4 | Edit timing | ADMIN: tap edit → change start time to 09:00 | | SKIP | SKIP |
| RT-5 | Grace period | Grace field (minutes) editable | | SKIP | SKIP |
| RT-6 | Save timing | Tap save → confirms | | SKIP | SKIP |

---

# MODULE 21 — DASHBOARD

**Navigation:** More → Dashboard

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| D-1 | Open dashboard | KPI tiles load: Pipeline, Won this month, etc | | | SKIP (if no perm) |
| D-2 | KPI tiles tap | Tap tile → navigates to relevant screen | | | |
| D-3 | Pipeline chart | Funnel chart visible | | | |
| D-4 | Today's summary | Check-ins today, tasks due today | | | |
| D-5 | Pull to refresh | Data refreshes | | | |
| D-6 | ADMIN: team KPIs | Sees all team's data | | SKIP | SKIP |

---

# MODULE 22 — PEOPLE

**Navigation:** More → People

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| PE-1 | Open people | Directory list loads | | | |
| PE-2 | Who is in today | "In today" section — check-in status badges | | | |
| PE-3 | Tap person | Opens profile — name, role, contact, today's status | | | |
| PE-4 | Search | Type name → filters | | | |
| PE-5 | Filter by role | Tap role chip → filters | | | |
| PE-6 | ADMIN: edit user | Tap edit icon → can change role/timing | | SKIP | SKIP |
| PE-7 | Contact buttons | Phone / WhatsApp buttons on profile | | | |

---

# MODULE 23 — INVENTORY (Stock & Deliveries)

**Navigation:** More → Stock & deliveries

## Sample Data to Fill

```
Material Request:
  Item:          Pressure regulator 1/2" HP
  Qty:           5
  For site:      Test Steel Industries — Pune
  Notes:         Required for commissioning next week

Delivery confirmation:
  PO number:     PO-2026-0045
  Items:         (tick items received)
  Condition:     Good
  Photo proof:   (take photo)
```

| Test | Action | Expected | ADMIN | MANAGER | MEMBER |
|------|--------|----------|-------|---------|--------|
| IN-1 | Open inventory | Warehouses list with stock counts | | | |
| IN-2 | Stock view | Items, qty, serial numbers per warehouse | | | |
| IN-3 | Material request | MEMBER: "New request" → fill form above | | | |
| IN-4 | Request pending | Submitted request shows "Pending" badge | | | |
| IN-5 | MGR approve | Pending requests tab → Approve | | | SKIP |
| IN-6 | Dispatch | MGR: Approved → "Dispatch" → enter dispatch details | | | SKIP |
| IN-7 | Proof of delivery | MEMBER: Dispatched tab → "Confirm receipt" → photo | | | |
| IN-8 | Stock by serial | ADMIN: tap item → serial number list | | | SKIP |
| IN-9 | Deliveries log | All dispatches and PODs visible | | | |
| IN-10 | Stock badge | More screen badge shows pending approvals count | | | |

---

---

# BOTTOM TAB ICONS — VERIFICATION

| Tab | Current Icon | Expected | Match? |
|-----|-------------|----------|--------|
| Today | `home` | House/home | YES |
| Tasks | `check-square` | Checkbox | YES |
| Leads | `trending-up` | Trending arrow | YES |
| Vendors | `truck` | Truck | YES |
| More | `grid` | Grid/dots | YES |

---

# MORE SCREEN ICONS — VERIFICATION

| Menu Item | Current Icon | Should Be | Fix? |
|-----------|-------------|-----------|------|
| Leave | `calendar` | calendar | OK |
| Announcements | `volume-2` | volume/megaphone | OK |
| Reporting timings | `clock` | clock | OK |
| Stock & deliveries | `menu` (hamburger!) | `package` | FIX |
| New item requests | `plus` | `file-plus` | FIX |
| Notifications | `bell` | bell | OK |
| Field activity | `map-pin` | map-pin | OK |
| Dashboard | `grid` | grid | OK (but duplicates More tab icon) |
| People | `users` | users | OK |
| My profile | `user` | user | OK |
| Offline drafts | `refresh-cw` | refresh-cw | OK |
| Sync | `activity` | refresh/sync | OK |
| Priority parameters | `check` | `sliders` | FIX |
| Masters | `file-text` | `database` | FIX |
| Permissions | `lock` | lock | OK |
| Offices | `map` | map | OK |
| Settings | `settings` | settings | OK |
| System activity | `list` | `activity` | FIX |
| Trash | `trash-2` | trash-2 | OK |
| Global search | `search` | search | OK |
| Reports & analytics | `pie-chart` | pie-chart | OK |
| Proposal Builder | `file-text` | `edit-2` | FIX (duplicates Masters) |
| Items master | `box` | box | OK |
| Follow-ups | `repeat` | `arrow-right-circle` | FIX |
| Help & shortcuts | `search` (WRONG!) | `help-circle` | FIX (duplicates search) |
| Sign out | `log-out` | log-out | OK |

**Icons to fix: 7 items** (stock, item requests, priority, masters, proposal, system activity, follow-ups, help)

---

# COMMON VALIDATION ERRORS — PREVENTION GUIDE

| Field | Common Error | Prevention |
|-------|-------------|------------|
| Phone | "Invalid phone" | Use 10-digit number starting with 6-9 |
| Email | "Invalid email" | Use format: name@domain.com |
| GST | "Invalid GST" | 15-char format: 27AABCR1234F1Z5 |
| PAN | "Invalid PAN" | 10-char format: AABCR1234F |
| Date | "Invalid date" | Use date picker, never type manually |
| Fuel qty | "Must be > 0" | Enter at least 100 L/day |
| Equipment qty | "Must be > 0" | Enter at least 1 |
| Leave dates | "End before start" | Always pick end date after start date |
| Leave days | Exceeds balance | Check balance card first |
| Announcement | "No audience" | Select at least one audience group |
| Task due date | Past date warning | Pick future date if creating new |
| Company name | "Name too short" | Minimum 3 characters |

---

# SIGN-IN DATA FOR TESTING

**Use Zoho sign-in for all roles.** Each account must be a @clearenergy.ai Zoho email.

If testing Proposal Builder PDF export, make sure:
- Backend is running: `gridv2api.clearenergy.ai`
- Proposal has been SAVED first (Save to Grid button clicked)

---

# TESTING CHECKLIST SUMMARY

| Module | ADMIN tested | MANAGER tested | MEMBER tested | Bugs found |
|--------|------------|---------------|--------------|-----------|
| 1. Leads grid | | | | |
| 2. Lead form | | | | |
| 3. Lead page | | | | |
| 4. Vendors | | | | |
| 5. Vendor form | | | | |
| 6. Vendor page | | | | |
| 7. Items | | | | |
| 8. Price comparison | | | | |
| 9. Priority parameters | | | | |
| 10. Reports | | | | |
| 11. Masters | | | | |
| 12. Login | | | | |
| 13. Proposal builder | | | | |
| 14. Field activity | | | | |
| 15. Tasks | | | | |
| 16. Notifications | | | | |
| 17. Follow-ups | | | | |
| 18. Leave | | | | |
| 19. Announcements | | | | |
| 20. Reporting timings | | | | |
| 21. Dashboard | | | | |
| 22. People | | | | |
| 23. Inventory | | | | |

---
*Grid V101 Mobile · Testing Sheet v1.0 · 2026-12-28*
