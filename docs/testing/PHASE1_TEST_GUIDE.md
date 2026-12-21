# Grid V2 Mobile App — Phase 1 Testing Guide

> **App:** Grid V2 (Android APK)
> **API:** https://gridv2api.clearenergy.ai/api/v1
> **Date:** December 2026

---

## Dummy Test Data (use this across all modules)

```
Login Email   : admin@clearenergy.ai   (or your real credentials)
Password      : Grid@1234

Test Company  : Sunrise Solar Industries
Test City     : Hyderabad
Test State    : Telangana
Test Phone    : 9000000001
Test Email    : test@sunrisesolar.com
Test Contact  : Ramesh Kumar

Task Title    : Follow up with Sunrise Solar
Note Text     : Client interested in 100kW rooftop solution
Comment Text  : Called client — interested, sending proposal
Reminder Note : Send proposal PDF to client
```

---

## M01 — Authentication & Login

### Test 1 — Login successfully
```
Navigate : Open app → Login screen appears automatically
Steps    :
  1. Enter email    → admin@clearenergy.ai
  2. Enter password → Grid@1234
  3. Tap "Sign in"
Expected : Loading spinner → Today screen opens → avatar "A" visible top-right
```

### Test 2 — Wrong password shows error
```
Navigate : Login screen
Steps    :
  1. Enter email    → admin@clearenergy.ai
  2. Enter password → wrongpassword
  3. Tap "Sign in"
Expected : Red error box → "Invalid email or password" — stays on login screen
```

### Test 3 — Empty fields — button disabled
```
Navigate : Login screen
Steps    :
  1. Leave email and password empty
  2. Try to tap "Sign in"
Expected : Button is disabled (grayed out) — cannot tap
```

### Test 4 — Forgot password
```
Navigate : Login screen → tap "Forgot password?"
Steps    :
  1. Tap "Forgot password?" link
  2. Enter email → admin@clearenergy.ai
  3. Tap "Send reset link"
Expected : Success message — "Check your email for reset instructions"
```

### Test 5 — Logout
```
Navigate : Any screen → bottom tabs → More → tap "A" avatar (top-right) → Logout
Steps    :
  1. Tap "More" tab (bottom right)
  2. Tap avatar "A" icon (top-right)
  3. Scroll down → tap "Logout"
  4. Confirm if prompted
Expected : Returned to Login screen — session cleared
```

### Test 6 — Session stays after restart
```
Navigate : Close app completely → reopen
Steps    :
  1. Login successfully
  2. Swipe app away from recents (close it)
  3. Reopen Grid V2
Expected : Opens directly to Today screen — does NOT ask to login again
```

---

## M02 — Today Screen

### Test 7 — Today screen loads
```
Navigate : Bottom tabs → Today (house icon, leftmost tab)
Steps    :
  1. Tap "Today" tab
  2. Wait 2-3 seconds for data to load
  3. Check greeting at top (Good morning / afternoon / evening)
  4. Check date shown matches today
Expected : Today screen loads with greeting, date, week strip, inbox section
```

### Test 8 — Pull to refresh
```
Navigate : Today screen
Steps    :
  1. On Today screen
  2. Put finger on screen and pull DOWN slowly
  3. Release
Expected : Spinner shows → screen refreshes with fresh data from server
```

### Test 9 — Inbox item navigation
```
Navigate : Today screen → "Needs You" section
Steps    :
  1. If Needs You section shows items — tap any item
Expected : Navigates to that lead or task detail screen
  (If empty — no action needed, just confirm it shows "nothing pending")
```

---

## M03 — Dashboard

### Test 10 — Dashboard opens
```
Navigate : Bottom tabs → More → Dashboard
Steps    :
  1. Tap "More" (bottom-right tab)
  2. Tap "Dashboard"
  3. Wait for KPI tiles to load
Expected : 4 KPI tiles visible:
           - Leads Created
           - Proposals
           - Won
           - Saving / Yr
           Period chips row: Today · Yesterday · Last week · 3 mo · 6 mo · 12 m
```

### Test 11 — Period filter changes data
```
Navigate : Dashboard → period chip row (top)
Steps    :
  1. Tap "Last week" chip — note the KPI numbers
  2. Tap "3 mo" chip — numbers should change
  3. Tap "Today" chip — back to today's data
Expected : Each chip tap triggers reload — numbers update accordingly
```

### Test 12 — TODAY section tiles navigate
```
Navigate : Dashboard → scroll down to "TODAY" section
Steps    :
  1. Tap "Tasks Overdue" tile → should open Tasks screen
  2. Press back
  3. Tap "Follow-ups Overdue" tile → should open Follow-ups screen
  4. Press back
  5. Tap "Checked In" tile → should open Field Activity screen
  6. Press back
  7. Tap "Approvals" tile → should open Leaves screen
Expected : Each tile opens correct screen — NOT a blank "not connected" page
```

### Test 13 — Pipeline by Stage
```
Navigate : Dashboard → scroll down to "PIPELINE BY STAGE"
Steps    :
  1. See pipeline stages listed with bars and counts
  2. Tap the section header to collapse/expand
Expected : Pipeline section shows stages (New, Site Survey, etc.) with counts
```

### Test 14 — Sales Engineers sort
```
Navigate : Dashboard → scroll to "SALES ENGINEERS" section
Steps    :
  1. See team member list
  2. Tap "Won" sort chip
  3. Tap "Name" sort chip
  4. Tap "State" sort chip
Expected : List reorders based on selected sort — "Leads" is default active chip
```

---

## M04 — Tasks

### Test 15 — Tasks list loads
```
Navigate : Bottom tabs → Tasks (checkbox icon, 2nd tab)
Steps    :
  1. Tap "Tasks" tab
  2. Wait for list to load
  3. Check "Showing X of Y tasks" text
Expected : Tasks load with status columns: To-Do · This Week · In Progress · Done
           Count shown must match actual task cards visible
```

### Test 16 — Create a new task
```
Navigate : Tasks screen → tap green + button (bottom-right)
Steps    :
  1. Tap the green + FAB button
  2. Task Title  → "Follow up with Sunrise Solar"
  3. Due Date    → tap "Today" chip (auto-fills today's date)
  4. Customer    → tap field → select any lead OR tap "None (general task)"
  5. Priority    → tap "Medium"
  6. Assign To   → Administrator (already selected)
  7. Tap "Create task"
Expected : Modal closes → new task appears in "To-Do" column → count increases
```

### Test 17 — Open task detail
```
Navigate : Tasks screen → tap any task card
Steps    :
  1. Tap "Follow up with Sunrise Solar" (or any task)
  2. Task detail screen opens
Expected : Shows task title, due date, priority, assignee, notes area, comments
```

### Test 18 — Mark task complete
```
Navigate : Task detail → change status to Done
Steps    :
  1. Open any incomplete task
  2. Find status selector
  3. Change to "Done"
  4. Save / confirm
Expected : Task moves to "Done" column → Done count increases by 1
```

### Test 19 — Sort tasks
```
Navigate : Tasks screen → sort chips row (Due, Priority, Age, Task, Assignee)
Steps    :
  1. Tap "Priority" chip
  2. Tap "Due" chip
  3. Tap "Age" chip
Expected : Task list reorders each time — active chip turns green
```

---

## M05 — Lead Management

### Test 20 — Industrial leads list
```
Navigate : Bottom tabs → Leads (chart icon, 3rd tab) → Industrial tab
Steps    :
  1. Tap "Leads" tab
  2. Industrial is default tab
  3. Wait for list to load
  4. Scroll through leads
Expected : List shows leads with company name, stage badge (New/In Progress etc.), assignee
```

### Test 21 — Create new Industrial lead
```
Navigate : Leads → Industrial → tap + FAB button
Steps    :
  1. Open Leads → Industrial
  2. Tap green + button
  3. Fill form:
     - Company Name : Sunrise Solar Industries
     - City         : Hyderabad
     - State        : Telangana
     - Contact Name : Ramesh Kumar
     - Phone        : 9000000001
     - Email        : test@sunrisesolar.com
  4. Tap "Create Lead" (or Save)
Expected : Lead created → navigates to lead detail → "Sunrise Solar Industries" in header
```

### Test 22 — Open lead detail
```
Navigate : Leads list → tap "Sunrise Solar Industries"
Steps    :
  1. Open Leads → Industrial
  2. Tap "Sunrise Solar Industries"
  3. Lead detail screen opens
  4. Scroll through tabs
Expected : Tabs visible: Overview · Timeline · Follow-ups · Tasks · Comments · Estimate
```

### Test 23 — Update lead stage
```
Navigate : Lead detail (Sunrise Solar) → Overview tab → Stage field
Steps    :
  1. Open Sunrise Solar lead
  2. Find Stage field
  3. Tap to change → select "Site Survey"
  4. Save
Expected : Stage badge updates to "Site Survey" on detail and in list
```

### Test 24 — Retail leads list
```
Navigate : Leads → Retail tab
Steps    :
  1. Open Leads
  2. Tap "Retail" tab
  3. Wait for load
Expected : Retail leads list loads — different from industrial list
```

### Test 25 — TEaaS leads list
```
Navigate : Leads → TEaaS tab
Steps    :
  1. Open Leads
  2. Tap "TEaaS" tab
  3. Wait for load
Expected : TEaaS leads list loads
```

### Test 26 — Search for lead
```
Navigate : Leads screen → search bar at top
Steps    :
  1. Tap search bar
  2. Type "Sunrise"
  3. Wait for filter
Expected : Only leads with "Sunrise" in name appear — others hidden
```

---

## M06 — Lead Follow-ups

### Test 27 — Create follow-up on a lead
```
Navigate : Leads → Sunrise Solar Industries → Follow-ups tab → + button
Steps    :
  1. Open Sunrise Solar lead
  2. Tap "Follow-ups" tab
  3. Tap + or "Add Follow-up"
  4. Set date : tomorrow's date
  5. Add note : "Call Ramesh regarding proposal"
  6. Save
Expected : Follow-up appears in list with tomorrow's date and note
```

### Test 28 — View all follow-ups (overdue)
```
Navigate : More → Follow-ups  OR  Dashboard → Follow-ups Overdue tile
Steps    :
  1. Open More → Follow-ups
  2. See follow-ups grouped: Overdue · Today · Upcoming
Expected : Follow-ups from all leads shown — Sunrise Solar follow-up visible
```

### Test 29 — Create contact log
```
Navigate : Lead detail → Timeline/Contact Logs section → + Add
Steps    :
  1. Open Sunrise Solar lead
  2. Find Contact Logs or Timeline section
  3. Tap "Add Contact Log"
  4. Type  : Phone Call
  5. Notes : "Discussed site survey date with Ramesh"
  6. Save
Expected : Contact log saved → shows in timeline with time, type, and your name
```

### Test 30 — Add a reminder on lead
```
Navigate : Lead detail → Reminders → + Add Reminder
Steps    :
  1. Open Sunrise Solar lead
  2. Find Reminders section
  3. Tap + Add Reminder
  4. Date : tomorrow
  5. Time : 10:00 AM
  6. Note : "Send proposal PDF to client"
  7. Save
Expected : Reminder created → shows in lead reminders list
```

### Test 31 — Add comment on lead
```
Navigate : Lead detail → Comments tab → comment input box
Steps    :
  1. Open Sunrise Solar lead
  2. Tap "Comments" tab
  3. Tap the comment input at bottom
  4. Type : "Called client — interested, sending proposal"
  5. Tap Send (arrow icon)
Expected : Comment posted → your name + timestamp shows above comment
```

---

## M07 — Field Activity (Attendance)

### Test 32 — Grant location permission
```
Navigate : More → Field Activity → Setup tab (3rd tab)
Steps    :
  1. Open More → Field Activity
  2. Tap "Setup" tab
  3. Enable location permission toggle
  4. Allow on device settings prompt
Expected : Location permission granted — toggle shows ON (green)
```

### Test 33 — Check in (Start my day)
```
Navigate : More → Field Activity → Duty tab (1st tab, default)
Steps    :
  1. Open More → Field Activity
  2. Duty tab shows "Not checked in yet"
  3. Tap office picker → select "Head Office" (or any office shown)
  4. Tap "Start my day" button
Expected : Status badge → "On duty" (green)
           Card shows "On duty since HH:MM"
           3 metrics appear: Distance · Visits · At sites
```

### Test 34 — Check out (End my day)
```
Navigate : Field Activity → Duty tab → End my day button
Steps    :
  1. Open Field Activity (while checked in)
  2. Tap "End my day" button
  3. Confirmation prompt: "End working day now?"
  4. Tap "Confirm end day"
Expected : Status → "Done" (blue)
           Card shows "Day finished · HH:MM -> HH:MM"
```

### Test 35 — Manager: view team live status
```
Navigate : More → Field Activity  (login as Admin/Manager)
Steps    :
  1. Open Field Activity as Admin
  2. Manager view shows team tabs: Live · Check-ins · Day Report · Performance
  3. Live tab: see team map or list
  4. Tap "Check-ins" tab: see who is checked in
Expected : Team members listed with check-in time and status
```

---

## Navigation Checklist (run at the end)

| # | Action | Expected | Done? |
|---|--------|----------|-------|
| 1 | Tap Today tab | Today screen | ☐ |
| 2 | Tap Tasks tab | Tasks list | ☐ |
| 3 | Tap Leads tab | Leads screen | ☐ |
| 4 | Tap Vendors tab | Vendors screen | ☐ |
| 5 | Tap More tab | More menu | ☐ |
| 6 | More → Dashboard | Dashboard KPIs | ☐ |
| 7 | More → Follow-ups | Follow-ups list | ☐ |
| 8 | More → Field Activity | Duty tab | ☐ |
| 9 | More → People | Team directory | ☐ |
| 10 | More → Notifications | Notifications list | ☐ |
| 11 | Back arrow on any detail | Returns to list | ☐ |
| 12 | Pull-to-refresh any screen | Refreshes data | ☐ |
| 13 | Dashboard tile taps | Opens correct screen | ☐ |

---

## Quick Test Flow (30 minutes)

1. **Login** → (Test 1) ✓
2. **Today** → pull refresh → (Test 7, 8) ✓
3. **Dashboard** → switch periods → tap tiles → (Test 10, 11, 12) ✓
4. **Create Lead** → Sunrise Solar Industries → (Test 21) ✓
5. **Lead detail** → update stage → add follow-up → add comment → (Test 22–24, 27, 31) ✓
6. **Tasks** → create task linked to Sunrise Solar → mark done → (Test 16, 18) ✓
7. **Field Activity** → check in → check out → (Test 33, 34) ✓
8. **Logout** → (Test 5) ✓

---

*If any screen shows blank or "not yet connected" — note the navigation path and report as a bug.*
