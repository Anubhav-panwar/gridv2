# Missing or incompatible backend APIs

- No `/auth/refresh` route: sessions expire after eight hours and require a new login.
- Existing mobile background tracking calls `/field-activity/gps/batch` and expects per-event acknowledgements; the backend provides `/field/location-batches` with different input and an accepted count. Do not enable that mobile synchronization until its data-loss and retry semantics are reconciled.
- `/auth/me` does not return a permission list, despite broader catalog wording. Role membership alone must not be treated as a complete permissions contract.
- Further missing or incompatible endpoints have not been exhaustively assessed. A registered route may still return 501; the matrix is a discovery baseline, not a guarantee.
