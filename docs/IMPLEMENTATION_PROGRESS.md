# Integration progress

Work continues from the existing local environment. Counts below refer to connected screens, not service functions. Native-device verification is pending throughout.

- [ ] Batch 1 — core, master data, search and notifications. Authenticated five-tab navigation restored with guards for unfinished screens; 401 expiry clears session/cache. The existing More, profile, master lists, search and notification screens now use server data; notification read uses a server mutation. Backend HTTP checks and native/device testing are still incomplete. The backend does not apply `unreadOnly` and Admin can receive other users' notifications; the client filters recipients before display.
- [ ] Batch 2 — leads. Lead tab now loads form options, segmented paginated lists and summary from the server. Detail, create and edit routes remain guarded pending conversion of their existing forms. Remaining filters, mutations and the three segment-specific forms are unfinished.
- [ ] Batch 3 — tasks and follow-ups.
- [ ] Batch 4 — vendors and procurement.
- [ ] Batch 5 — items and inventory.
- [ ] Batch 6 — attendance and field activity.
- [ ] Batch 7 — leave and employee management.
- [ ] Batch 8 — announcements and notifications.
- [ ] Batch 9 — dashboard and reports.
- [ ] Batch 10 — proposals and remaining features.

Previously wired: login, current user, logout and Today. Their backend HTTP calls passed; native cookie persistence and app restart remain unverified. Backend source changes are out of scope. Missing backend refresh-token endpoint: sessions expire and require login.

Files changed so far: `app/(app)/_layout.tsx`, `more.tsx`, `profile.tsx`, `search.tsx`, `masters.tsx`, `notifications.tsx`, `leads/_layout.tsx`, `leads/index.tsx`; `src/auth/store.ts`, `src/lib/api.ts`, `src/components/v101/V101Header.tsx`, `src/components/UnavailableScreen.tsx`, `src/services/{directory,masters,notifications,leads}.ts`, and `src/hooks/useNotifications.ts`. Testing includes auth and notification service unit tests; actual browser flows and phone restart remain pending.
