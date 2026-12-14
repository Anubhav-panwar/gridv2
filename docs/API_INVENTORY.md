# Backend API inventory

Generated from the checked-in backend catalog and cross-checked against 300 controller route decorators. Registration is not proof that a handler is complete. Catalog request/response and access descriptions are summaries, not a full field-level contract; inspect the controller, `common/input.ts`, dispatcher, workflow engine and access checks before integration.

Authentication is a cookie plus CSRF token except public login, password reset, health and provider webhooks. Lists normally return `{data, meta: {page, pageSize, total}}`; other JSON results normally return `{data}`. Errors are `{error, requestId}`. Individual download handlers may return files. See source for validation and permission details.

| Module | Method | Path | Request / parameters | Catalog response | Catalog access |
|---|---|---|---|---|---|
| Authentication and current user | POST | /api/v1/auth/login | email*, password* | User + permissions; secure session cookie | Public for login/reset; otherwise signed-in user |
| Authentication and current user | POST | /api/v1/auth/logout | CSRF token header | Logged out (204) | Public for login/reset; otherwise signed-in user |
| Authentication and current user | GET | /api/v1/auth/me | — | Current user, permissions, preferences | Public for login/reset; otherwise signed-in user |
| Authentication and current user | GET | /api/v1/auth/sessions | — | Current user sessions | Public for login/reset; otherwise signed-in user |
| Authentication and current user | DELETE | /api/v1/auth/sessions/{id} | Path: id | Session revoked (204) | Public for login/reset; otherwise signed-in user |
| Authentication and current user | POST | /api/v1/auth/password/forgot | email* | Generic accepted response | Public for login/reset; otherwise signed-in user |
| Authentication and current user | POST | /api/v1/auth/password/reset | resetToken*, newPassword* | Password reset confirmation | Public for login/reset; otherwise signed-in user |
| Authentication and current user | POST | /api/v1/auth/password/change | currentPassword*, newPassword* | Password change confirmation | Public for login/reset; otherwise signed-in user |
| Masters | GET | /api/v1/masters/types | — | Allowed master types, field schemas, permissions | Signed-in user |
| Masters | GET | /api/v1/masters/{masterType} | Path: masterType; Query: PageQuery, parentId | Paginated master records | Read permission |
| Masters | POST | /api/v1/masters/{masterType} | Path: masterType; Body: fields from master type table | Master record (201) | Admin |
| Masters | GET | /api/v1/masters/{masterType}/{id} | Path: masterType, id | Master record | Read permission |
| Masters | PATCH | /api/v1/masters/{masterType}/{id} | Path: masterType, id; Body: editable master fields + version* | Updated master record | Admin |
| Masters | PATCH | /api/v1/masters/{masterType}/{id}/status | active*, version* | Updated master record | Admin |
| Masters | PUT | /api/v1/masters/{masterType}/order | orderedIds[]* | Updated order | Admin |
| Masters | GET | /api/v1/masters/{masterType}/{id}/usage | Path: masterType, id | Reference counts by module | Admin |
| Masters | GET | /api/v1/masters/{masterType}/{id}/history | Query: page, pageSize | Master change history | Admin |
| Leads | GET | /api/v1/leads | Query: PageQuery + module filters | Paginated Lead list | Module permission |
| Leads | POST | /api/v1/leads | Body: Lead | Lead (201) | Module permission |
| Leads | GET | /api/v1/leads/{id} | Path: id | Lead | Module permission |
| Leads | PATCH | /api/v1/leads/{id} | Path: id; Body: editable Lead fields + version* | Lead | Module permission |
| Leads | DELETE | /api/v1/leads/{id} | Path: id; Query: version*; no body | Trash entry | Module permission |
| Leads | GET | /api/v1/leads/summary | Query: search, leadTypeId, sourceId, stageId, ownerId, stateId, priorityBand, dueFrom, dueTo, openOnly | Filtered lead KPIs | Module permission |
| Leads | GET | /api/v1/leads/check-duplicate | Query: companyName*, excludeLeadId | Match result and permitted existing lead reference | Module permission |
| Leads | GET | /api/v1/leads/form-options | Query: leadTypeId, plantTypeId, asOfDate | Active master options, mapped equipment, permitted defaults | Module permission |
| Leads | PATCH | /api/v1/leads/{id}/stage | stageId*, reason, version* | Lead + changed follow-up task references | Module permission |
| Leads | PATCH | /api/v1/leads/{id}/owner | ownerId (nullable)*, version* | Lead + reassigned task references | Module permission |
| Leads | PATCH | /api/v1/leads/{id}/follow-up | followUpDate*, nextStepTypeId, notes, version* | Lead + linked follow-up task | Module permission |
| Leads | POST | /api/v1/leads/estimate-preview | Lead + asOfDate | Calculated savings, emissions, consumption; permitted score breakdown | Module permission |
| Leads | GET | /api/v1/leads/{id}/estimate | Query: asOfDate | Current/as-of calculated estimate | Module permission |
| Leads | GET | /api/v1/leads/{id}/score | Query: asOfDate | Score, priority band, permitted breakdown | Module permission |
| Leads | GET | /api/v1/leads/{id}/timeline | Query: page, pageSize, eventType | Lead timeline | Module permission |
| Leads | GET | /api/v1/leads/{id}/tasks | Query: page, pageSize, statusId | Linked tasks | Module permission |
| Leads | GET | /api/v1/leads/{id}/follow-ups | Query: page, pageSize, status | Follow-up history | Module permission |
| Leads | POST | /api/v1/leads/{id}/follow-ups | outcomeId*, nextStepTypeId, notes, followUpDate, attachmentIds[] | Logged follow-up + next task | Module permission |
| Leads | POST | /api/v1/leads/{id}/contact-logs | channel*, outcome, notes, contactedAt, durationSeconds | Contact log | Module permission |
| Leads | GET | /api/v1/leads/{id}/contact-logs | Query: page, pageSize, channel | Contact history | Module permission |
| Leads | POST | /api/v1/leads/export | Export | Export job | Module permission |
| Leads | POST | /api/v1/leads/import/preview | fileId*, columnMappings, defaultLeadTypeId | Validation report and previewId | Module permission |
| Leads | POST | /api/v1/leads/import/commit | previewId*, duplicateStrategy* | Import job | Module permission |
| Leads | GET | /api/v1/leads/import/template | Query: format, leadTypeId | Template download | Module permission |
| Tasks and follow-ups | GET | /api/v1/tasks | Query: PageQuery + module filters | Paginated Task list | Module permission |
| Tasks and follow-ups | POST | /api/v1/tasks | Body: Task | Task (201) | Module permission |
| Tasks and follow-ups | GET | /api/v1/tasks/{id} | Path: id | Task | Module permission |
| Tasks and follow-ups | PATCH | /api/v1/tasks/{id} | Path: id; Body: editable Task fields + version* | Task | Module permission |
| Tasks and follow-ups | DELETE | /api/v1/tasks/{id} | Path: id; Query: version*; no body | Trash entry | Module permission |
| Tasks and follow-ups | GET | /api/v1/tasks/summary | Query: assigneeId, priorityId, statusId, leadId, dueFrom, dueTo | Filtered task counts | Module permission |
| Tasks and follow-ups | GET | /api/v1/tasks/calendar | Query: fromDate*, toDate*, assigneeId | Tasks grouped by due date | Module permission |
| Tasks and follow-ups | GET | /api/v1/tasks/timeline | Query: fromDate*, toDate*, assigneeId | Timeline task records | Module permission |
| Tasks and follow-ups | PATCH | /api/v1/tasks/{id}/status | statusId*, note, version* | Task + related lead updates | Module permission |
| Tasks and follow-ups | PUT | /api/v1/tasks/{id}/assignees | assigneeIds[]*, version* | Task assignments | Module permission |
| Tasks and follow-ups | PATCH | /api/v1/tasks/{id}/due-date | dueDate*, reason, version* | Task + linked lead follow-up | Module permission |
| Tasks and follow-ups | POST | /api/v1/tasks/{id}/complete | note, version* | Completed task + next automatic follow-up, if applicable | Module permission |
| Tasks and follow-ups | POST | /api/v1/tasks/export | Export | Export job | Module permission |
| Tasks and follow-ups | GET | /api/v1/follow-ups | Query: PageQuery, ownerId, leadId, dueFrom, dueTo, overdueOnly | Cross-lead follow-up listing | Module permission |
| Visits and Field Activity | PUT | /api/v1/leads/{id}/site-location | latitude*, longitude*, address, accuracyMetres, version* | Lead site pin | Module permission |
| Visits and Field Activity | POST | /api/v1/visits/check-in | leadId*, latitude*, longitude*, accuracyMetres, outsideRadiusReason, objective | Visit with server check-in time and measured distance | Module permission |
| Visits and Field Activity | PATCH | /api/v1/visits/{id}/outcome | outcomeId*, objectiveResult*, nextStepTypeId, nextStepText, followUpDate, notes, attachmentIds[], version* | Visit outcome | Module permission |
| Visits and Field Activity | POST | /api/v1/visits/{id}/check-out | latitude, longitude, accuracyMetres, locationUnavailableReason, version* | Closed visit + linked lead/task changes | Module permission |
| Visits and Field Activity | GET | /api/v1/visits | Query: PageQuery, employeeId, leadId, fromDate, toDate | Visits | Module permission |
| Visits and Field Activity | GET | /api/v1/visits/{id} | Path: id | Visit with outcome, attachments and timeline | Module permission |
| Visits and Field Activity | POST | /api/v1/field/location-batches | points[]* each timestamp*, latitude*, longitude*, accuracyMetres, speedMetresPerSecond, visitId, deviceId | Accepted/rejected point counts | Module permission |
| Visits and Field Activity | GET | /api/v1/field/live | Query: employeeId, officeId, stateId | Latest permitted staff locations and signal ages | Module permission |
| Visits and Field Activity | GET | /api/v1/field/routes/{employeeId} | Query: fromDate*, toDate* | Location points, visits, travel and stops | Module permission |
| Visits and Field Activity | GET | /api/v1/field/day-report | Query: date*, employeeId, officeId | Daily field summary | Module permission |
| Visits and Field Activity | GET | /api/v1/field/performance | Query: fromDate*, toDate*, employeeId, officeId | Field performance aggregates | Module permission |
| Visits and Field Activity | POST | /api/v1/field/export | Export + date or fromDate/toDate | Export job | Module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/vendors | Query: PageQuery + module filters | Paginated Vendor list | Module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/vendors | Body: Vendor | Vendor (201) | Module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/vendors/{id} | Path: id | Vendor | Module permission |
| Vendors, quotes and purchase orders | PATCH | /api/v1/vendors/{id} | Path: id; Body: editable Vendor fields + version* | Vendor | Module permission |
| Vendors, quotes and purchase orders | DELETE | /api/v1/vendors/{id} | Path: id; Query: version*; no body | Trash entry | Module permission |
| Vendors, quotes and purchase orders | PATCH | /api/v1/vendors/{id}/status | statusId*, reason, version* | Vendor status | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | PUT | /api/v1/vendors/{id}/bank-details | accountHolderName*, bankName*, accountNumber*, ifsc*, branch, version* | Masked bank details | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/vendors/{id}/bank-details | Path: id | Masked bank details; full values only with explicit bank-data permission | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/vendors/{id}/contacts | name*, designation, phone, email, primary | Contact | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | PATCH | /api/v1/vendors/{id}/contacts/{contactId} | Editable contact fields + version* | Contact | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | DELETE | /api/v1/vendors/{id}/contacts/{contactId} | Path: id, contactId; Query: version* | Contact soft-deleted | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/vendors/{id}/quotes | Quote | Quote | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/vendors/{id}/quotes | Query: PageQuery, itemId, status, validOn | Vendor quotes | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/quotes/{id} | Path: id | Quote | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | PATCH | /api/v1/quotes/{id} | Editable Quote fields + version* | Quote | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | DELETE | /api/v1/quotes/{id} | Query: version* | Quote trash entry | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/vendors/{id}/documents | fileId*, documentTypeId*, issuedOn, expiresOn | Vendor document | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | PATCH | /api/v1/vendors/{id}/documents/{documentId} | documentTypeId, issuedOn, expiresOn, version* | Vendor document | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | DELETE | /api/v1/vendors/{id}/documents/{documentId} | Query: version* | Document unlinked | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/vendors/{id}/documents | Query: documentTypeId, expired | Vendor document metadata | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/vendors/{id}/performance | Query: fromDate, toDate | Vendor performance from available PO and quote events | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/vendors/export | Export | Export job | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/vendors/import/preview | fileId*, columnMappings | Validation report and previewId | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/vendors/import/commit | previewId*, duplicateStrategy* | Import job | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/quote-comparisons | itemIds[]*, vendorIds[], quantities, asOfDate | Comparable quote rows and L1 basis | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/quote-comparisons/export | itemIds[]*, vendorIds[], quantities, asOfDate, format* | Export job | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/purchase-orders | vendorId*, leadId, lines[]*, paymentTermId, expectedDeliveryDate, notes | Purchase order + linked delivery task | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/purchase-orders | Query: PageQuery, vendorId, leadId, status | Purchase orders | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | GET | /api/v1/purchase-orders/{id} | Path: id | PO header, lines, status and history | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/purchase-orders/{id}/documents | format* | PO document job | Bank endpoints Admin/bank-data permission; others module permission |
| Vendors, quotes and purchase orders | POST | /api/v1/purchase-orders/{id}/ratings | rating*, notes | PO vendor rating | Bank endpoints Admin/bank-data permission; others module permission |
| Items and item approvals | GET | /api/v1/items | Query: PageQuery + module filters | Paginated Item list | Module permission |
| Items and item approvals | POST | /api/v1/items | Body: Item | Item (201) | Module permission |
| Items and item approvals | GET | /api/v1/items/{id} | Path: id | Item | Module permission |
| Items and item approvals | PATCH | /api/v1/items/{id} | Path: id; Body: editable Item fields + version* | Item | Module permission |
| Items and item approvals | DELETE | /api/v1/items/{id} | Path: id; Query: version*; no body | Trash entry | Module permission |
| Items and item approvals | GET | /api/v1/items/{id}/quotes | Query: validOn, vendorId | Item quotations | Approval decisions Admin; otherwise module permission |
| Items and item approvals | GET | /api/v1/items/{id}/stock | Query: warehouseId | Item stock, reservations, available and transit | Approval decisions Admin; otherwise module permission |
| Items and item approvals | GET | /api/v1/items/{id}/requests | Query: status | New-item request links | Approval decisions Admin; otherwise module permission |
| Items and item approvals | POST | /api/v1/item-requests | Item + proposedQuote | Item request; approved immediately only when authorised as in source | Approval decisions Admin; otherwise module permission |
| Items and item approvals | GET | /api/v1/item-requests | Query: PageQuery, status, submittedBy | Permitted item requests | Approval decisions Admin; otherwise module permission |
| Items and item approvals | GET | /api/v1/item-requests/{id} | Path: id | Request with decision trail | Approval decisions Admin; otherwise module permission |
| Items and item approvals | POST | /api/v1/item-requests/{id}/approve | edits, notes, version* | Approved item and request | Approval decisions Admin; otherwise module permission |
| Items and item approvals | POST | /api/v1/item-requests/{id}/reject | reason*, version* | Rejected request | Approval decisions Admin; otherwise module permission |
| Items and item approvals | POST | /api/v1/items/export | Export | Export job | Approval decisions Admin; otherwise module permission |
| Inventory | GET | /api/v1/inventory/summary | Query: warehouseId, categoryId | Stock KPIs | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/inventory/stock | Query: PageQuery, warehouseId, itemId, lowStockOnly | On-hand, reserved, available, transit, cost | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/inventory/ledger | Query: PageQuery, itemId, warehouseId, movementType, status, fromDate, toDate | Movement ledger | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/inventory/movements/{id} | Path: id | Movement, lines, approval and delivery evidence | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/inventory/serials | Query: itemId, warehouseId, serialNumber, locationType | Serial locations | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/inventory/serials/{serialId}/history | Path: serialId | Serial movement history | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/opening-balances | warehouseId*, lines[]* (InventoryLine), effectiveDate*, reason* | Opening movement | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/receipts | warehouseId*, vendorId*, supplierReference, receivedDate*, lines[]*, attachmentIds[], notes | Goods receipt | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/material-requests | warehouseId*, leadId*, purpose, lines[]*, notes | Issue request | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/transfers | sourceWarehouseId*, destinationWarehouseId*, lines[]*, reason | Transfer | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/adjustments | warehouseId*, lines[]*, reason* | Adjustment | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/returns | issueId*, warehouseId*, lines[]*, reason, attachmentIds[] | Return | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/movements/{id}/approve | note, version* | Approved/posted movement | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/movements/{id}/reject | reason*, version* | Rejected movement | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/movements/{id}/cancel | reason, version* | Cancelled movement | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/movements/{id}/dispatch | vehicleNumber*, driverName*, driverPhone, ewayBillNumber, serialSelections, version* | Dispatched issue + delivery challan | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/movements/{id}/deliver | receiverName*, receiverPhone, photoFileId, signatureFileId, latitude, longitude, version* | Delivered issue + proof of delivery | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/inventory/movements/{id}/challan | Path: id | Delivery challan download | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/inventory/customer-stock/{leadId} | Query: itemId | Items held by customer | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | PUT | /api/v1/inventory/reorder-levels | warehouseId*, itemId*, minimumQuantity*, version | Reorder setting | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/inventory/reorder-levels | Query: warehouseId, itemId | Reorder settings | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | POST | /api/v1/inventory/export | Export | Export job | Inventory permission; approvals/dispatch follow source Manager/Admin rules |
| Inventory | GET | /api/v1/warehouses | Query: PageQuery + module filters | Paginated Warehouse list | Admin |
| Inventory | POST | /api/v1/warehouses | Body: name*, code*, officeId, address, active | Warehouse (201) | Admin |
| Inventory | GET | /api/v1/warehouses/{id} | Path: id | Warehouse | Admin |
| Inventory | PATCH | /api/v1/warehouses/{id} | Path: id; Body: editable name*, code*, officeId, address, active fields + version* | Warehouse | Admin |
| People and attendance | GET | /api/v1/employees | Query: PageQuery + module filters | Paginated Employee list | People permission |
| People and attendance | POST | /api/v1/employees | Body: Employee | Employee (201) | People permission |
| People and attendance | GET | /api/v1/employees/{id} | Path: id | Employee | People permission |
| People and attendance | PATCH | /api/v1/employees/{id} | Path: id; Body: editable Employee fields + version* | Employee | People permission |
| People and attendance | PATCH | /api/v1/employees/{id}/status | active*, reason, version* | Employee status | Own/team scope; regularisation decisions require approval permission |
| People and attendance | GET | /api/v1/employees/{id}/profile | Path: id | Profile, permitted contact data and module summaries | Own/team scope; regularisation decisions require approval permission |
| People and attendance | GET | /api/v1/organisation/chart | Query: rootEmployeeId, officeId | Reporting hierarchy | Own/team scope; regularisation decisions require approval permission |
| People and attendance | GET | /api/v1/employees/{id}/attendance | Query: fromDate*, toDate* | Attendance events and daily status | Own/team scope; regularisation decisions require approval permission |
| People and attendance | GET | /api/v1/employees/{id}/leave-balances | Query: asOfDate | Leave balances by type | Own/team scope; regularisation decisions require approval permission |
| People and attendance | POST | /api/v1/attendance/check-in | officeId*, latitude, longitude, accuracyMetres, outsideRadiusReason, locationUnavailableReason | Server-timestamped check-in | Own/team scope; regularisation decisions require approval permission |
| People and attendance | POST | /api/v1/attendance/check-out | latitude, longitude, accuracyMetres, locationUnavailableReason | Server-timestamped check-out | Own/team scope; regularisation decisions require approval permission |
| People and attendance | GET | /api/v1/attendance | Query: date or fromDate/toDate, officeId, employeeId, status | Permitted attendance listing | Own/team scope; regularisation decisions require approval permission |
| People and attendance | GET | /api/v1/attendance/summary | Query: date*, officeId | Present, late, leave, absent, week-off and holiday counts | Own/team scope; regularisation decisions require approval permission |
| People and attendance | POST | /api/v1/attendance/regularisations | employeeId*, date*, checkInAt, checkOutAt, reason* | Regularisation request | Own/team scope; regularisation decisions require approval permission |
| People and attendance | POST | /api/v1/attendance/regularisations/{id}/approve | note, version* | Approved regularisation | Own/team scope; regularisation decisions require approval permission |
| People and attendance | POST | /api/v1/attendance/regularisations/{id}/reject | reason*, version* | Rejected regularisation | Own/team scope; regularisation decisions require approval permission |
| People and attendance | POST | /api/v1/attendance/export | Export + fromDate*, toDate* | Export job | Own/team scope; regularisation decisions require approval permission |
| Leave and compensatory off | GET | /api/v1/leave/requests | Query: PageQuery, employeeId, typeId, status, fromDate, toDate | Leave requests | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/leave/requests | LeaveRequest | Leave request | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | GET | /api/v1/leave/requests/{id} | Path: id | Leave with balance, approval journey and comments | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/leave/requests/{id}/approve | note, version* | Approved request and affected balance | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/leave/requests/{id}/reject | reason*, version* | Rejected request | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/leave/requests/{id}/appeal | reason*, attachmentIds[], version* | Appealed request | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/leave/requests/{id}/reapprove | note, version* | Re-approved request | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/leave/requests/{id}/keep-rejection | reason, version* | Appeal rejected | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | GET | /api/v1/leave/balances | Query: employeeId, year, officeId | Balances | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | GET | /api/v1/leave/calendar | Query: fromDate*, toDate*, officeId | Leave/holiday calendar | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | GET | /api/v1/leave/monthly-report | Query: year*, month*, officeId | Monthly leave report | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/leave/export | Export | Export job | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/comp-off/claims | workedDate*, reason*, attendanceId, attachmentIds[] | Comp-off claim | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | GET | /api/v1/comp-off/claims | Query: PageQuery, employeeId, status | Comp-off claims | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/comp-off/claims/{id}/approve | creditDays*, notes, version* | Approved claim + balance credit | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | POST | /api/v1/comp-off/claims/{id}/reject | reason*, version* | Rejected claim | Own/team scope; decisions by permitted approver |
| Leave and compensatory off | GET | /api/v1/holidays | Query: PageQuery + module filters | Paginated Holiday list | Admin |
| Leave and compensatory off | POST | /api/v1/holidays | Body: date*, name*, officeIds[]*, optional | Holiday (201) | Admin |
| Leave and compensatory off | GET | /api/v1/holidays/{id} | Path: id | Holiday | Admin |
| Leave and compensatory off | PATCH | /api/v1/holidays/{id} | Path: id; Body: editable date*, name*, officeIds[]*, optional fields + version* | Holiday | Admin |
| Announcements | GET | /api/v1/announcements | Query: PageQuery + module filters | Paginated Announcement list | Module permission |
| Announcements | POST | /api/v1/announcements | Body: Announcement | Announcement (201) | Module permission |
| Announcements | GET | /api/v1/announcements/{id} | Path: id | Announcement | Module permission |
| Announcements | PATCH | /api/v1/announcements/{id} | Path: id; Body: editable Announcement fields + version* | Announcement | Module permission |
| Announcements | DELETE | /api/v1/announcements/{id} | Path: id; Query: version*; no body | Trash entry | Module permission |
| Announcements | POST | /api/v1/announcements/{id}/publish | version* | Published announcement + delivery jobs | Admin publishing; audience members can read/acknowledge |
| Announcements | POST | /api/v1/announcements/{id}/schedule | scheduledAt*, version* | Scheduled announcement | Admin publishing; audience members can read/acknowledge |
| Announcements | POST | /api/v1/announcements/{id}/cancel-schedule | version* | Draft announcement | Admin publishing; audience members can read/acknowledge |
| Announcements | POST | /api/v1/announcements/{id}/read | — | Read acknowledgement | Admin publishing; audience members can read/acknowledge |
| Announcements | GET | /api/v1/announcements/{id}/read-status | Query: PageQuery, read | Recipient read statuses | Admin publishing; audience members can read/acknowledge |
| Announcements | GET | /api/v1/announcements/{id}/deliveries | Query: channel, status | Channel delivery statuses | Admin publishing; audience members can read/acknowledge |
| Announcements | POST | /api/v1/announcements/{id}/remind-unread | channels[]*, message | Reminder jobs | Admin publishing; audience members can read/acknowledge |
| Comments, notes, files and reminders | GET | /api/v1/comments | Query: PageQuery + module filters | Paginated Comment list | Module permission |
| Comments, notes, files and reminders | POST | /api/v1/comments | Body: Comment | Comment (201) | Module permission |
| Comments, notes, files and reminders | GET | /api/v1/comments/{id} | Path: id | Comment | Module permission |
| Comments, notes, files and reminders | PATCH | /api/v1/comments/{id} | Path: id; Body: editable Comment fields + version* | Comment | Module permission |
| Comments, notes, files and reminders | DELETE | /api/v1/comments/{id} | Path: id; Query: version*; no body | Trash entry | Module permission |
| Comments, notes, files and reminders | POST | /api/v1/comments/{id}/reactions | reactionCode* | Reaction state | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | DELETE | /api/v1/comments/{id}/reactions/{reactionCode} | Path: id, reactionCode | Own reaction removed | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | PATCH | /api/v1/comments/{id}/pin | pinned*, version* | Pinned comment state | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | POST | /api/v1/notes | entityType*, entityId*, text*, attachmentIds[], internal | Note | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | PATCH | /api/v1/notes/{id} | text, attachmentIds[], version* | Note | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | DELETE | /api/v1/notes/{id} | Query: version* | Note trash entry | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | GET | /api/v1/notes | Query: entityType*, entityId*, page, pageSize | Permitted notes | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | POST | /api/v1/files | Multipart: file*, purpose*, entityType, entityId | FileMetadata (201) | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | GET | /api/v1/files/{id} | Path: id | FileMetadata | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | GET | /api/v1/files/{id}/download | Path: id | Authorised stream or short-lived download URL | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | DELETE | /api/v1/files/{id} | Path: id | File marked deleted, subject to references | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | POST | /api/v1/reminders | Reminder | Reminder + schedule/delivery job references | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | GET | /api/v1/reminders | Query: PageQuery, entityType, entityId, status, scheduledFrom, scheduledTo | Reminders | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | GET | /api/v1/reminders/{id} | Path: id | Reminder with schedule and delivery history | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | PATCH | /api/v1/reminders/{id} | message, channels[], recipientIds[], scheduledAt, repeatTime, repeatUntil, version* | Updated pending schedule | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | POST | /api/v1/reminders/{id}/cancel | reason, version* | Cancelled future schedule | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | GET | /api/v1/notifications | Query: PageQuery, unreadOnly | Current user notifications | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | POST | /api/v1/notifications/{id}/read | — | Read acknowledgement | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | GET | /api/v1/notification-deliveries/{id} | Path: id | Permitted delivery status | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | POST | /api/v1/webhooks/email | Provider-specific signed payload | Acknowledgement | Parent-record access; private notes limited; webhooks verify provider signature |
| Comments, notes, files and reminders | POST | /api/v1/webhooks/whatsapp | Provider-specific signed payload | Acknowledgement | Parent-record access; private notes limited; webhooks verify provider signature |
| Proposals | GET | /api/v1/proposals | Query: PageQuery + module filters | Paginated Proposal list | Module permission |
| Proposals | POST | /api/v1/proposals | Body: Proposal | Proposal (201) | Module permission |
| Proposals | GET | /api/v1/proposals/{id} | Path: id | Proposal | Module permission |
| Proposals | PATCH | /api/v1/proposals/{id} | Path: id; Body: editable Proposal fields + version* | Proposal | Module permission |
| Proposals | DELETE | /api/v1/proposals/{id} | Path: id; Query: version*; no body | Trash entry | Module permission |
| Proposals | POST | /api/v1/proposals/from-lead/{leadId} | templateId*, asOfDate | Draft prefilled from lead | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | POST | /api/v1/proposals/calculation-preview | Proposal | Savings, emissions, BOQ, payback and sizing results | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | POST | /api/v1/proposals/sizing-preview | plantTypeId*, equipment[], plantCapacity, capacityUnitId, fuelId, dailyConsumption, monthlyConsumption, operatingHoursPerDay, workingDaysPerMonth, priceBasisId | Equipment sizing and assumptions | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | POST | /api/v1/proposals/{id}/recalculate | priceBasisId, asOfDate, version* | Updated draft calculation snapshot | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | POST | /api/v1/proposals/{id}/versions | changeNote, version* | Immutable saved version | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | GET | /api/v1/proposals/{id}/versions | Path: id | Proposal versions | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | GET | /api/v1/proposals/{id}/versions/{versionId} | Path: id, versionId | Saved inputs, rules and calculation snapshot | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | POST | /api/v1/proposals/{id}/documents | format*, versionId, documentType | Document job | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | GET | /api/v1/proposal-templates | Query: active, leadTypeId | Templates | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | POST | /api/v1/proposal-templates | name*, leadTypeId, sections[]*, terms, branding | Template | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Proposals | PATCH | /api/v1/proposal-templates/{id} | Editable template fields + version* | Template | Proposal permission; template writes Admin; internal margin excluded from customer outputs |
| Reports, Today, Dashboard and search | GET | /api/v1/today | Query: date, officeId | Personal/team launchpad aggregates | Module permission |
| Reports, Today, Dashboard and search | GET | /api/v1/dashboard | Query: fromDate, toDate, officeId, ownerId, stateId, leadTypeId | Permitted dashboard KPIs and chart series | Module permission |
| Reports, Today, Dashboard and search | GET | /api/v1/reports | Query: moduleCode, search | Report definitions | Module permission |
| Reports, Today, Dashboard and search | GET | /api/v1/reports/{reportId}/definition | Path: reportId | Columns, filter definitions, period date and metrics | Module permission |
| Reports, Today, Dashboard and search | POST | /api/v1/reports/{reportId}/run | ReportRun | Rows, totals, KPIs and chart series | Module permission |
| Reports, Today, Dashboard and search | POST | /api/v1/reports/{reportId}/drill-down | ReportRun + criterion* | Underlying permitted rows | Module permission |
| Reports, Today, Dashboard and search | POST | /api/v1/reports/{reportId}/export | ReportRun + format* | Export job | Module permission |
| Reports, Today, Dashboard and search | GET | /api/v1/search | Query: q*, moduleCodes[], page, pageSize | Permitted results grouped by module | Module permission |
| Reports, Today, Dashboard and search | GET | /api/v1/jobs/{jobId} | Path: jobId | Job status, progress, error report or authorised resultFileId | Module permission |
| Priority, pricing and follow-up rules | GET | /api/v1/price-bases | Query: PageQuery, fromDate, toDate | Price history | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | POST | /api/v1/price-bases | PriceBasis | Versioned price basis | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | GET | /api/v1/price-bases/{id} | Path: id | Price record and permitted private fields | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | PATCH | /api/v1/price-bases/{id} | PriceBasis editable fields + version* | Amended record with audit history | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | GET | /api/v1/price-bases/effective | Query: asOfDate* | Price record effective on date | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | POST | /api/v1/price-bases/{id}/recalculate | leadIds[], scope | Recalculation job | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | GET | /api/v1/priority-rules | Query: leadTypeId, asOfDate | Effective score rules | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | POST | /api/v1/priority-rules | ScoreRule | Versioned score rules | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | PATCH | /api/v1/priority-rules/{id} | Editable ScoreRule + version* | Rule version/update history | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | GET | /api/v1/follow-up-rules | Query: stageId, asOfDate | Cadence rules | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | PUT | /api/v1/follow-up-rules/{stageId} | intervalDays*, effectiveFrom*, unassignedFallbackRoleId, version | Stage cadence | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Priority, pricing and follow-up rules | POST | /api/v1/priority-rules/recalculate | leadTypeId, leadIds[], asOfDate | Recalculation job | Read by field permission; writes Admin; internal net-off/margins Admin only |
| Roles, offices, timing and organisation settings | GET | /api/v1/roles | Query: PageQuery + module filters | Paginated Role list | Admin |
| Roles, offices, timing and organisation settings | POST | /api/v1/roles | Body: name*, description, baseRoleId | Role (201) | Admin |
| Roles, offices, timing and organisation settings | GET | /api/v1/roles/{id} | Path: id | Role | Admin |
| Roles, offices, timing and organisation settings | PATCH | /api/v1/roles/{id} | Path: id; Body: editable name*, description, baseRoleId fields + version* | Role | Admin |
| Roles, offices, timing and organisation settings | GET | /api/v1/offices | Query: PageQuery + module filters | Paginated Office list | Admin |
| Roles, offices, timing and organisation settings | POST | /api/v1/offices | Body: Office | Office (201) | Admin |
| Roles, offices, timing and organisation settings | GET | /api/v1/offices/{id} | Path: id | Office | Admin |
| Roles, offices, timing and organisation settings | PATCH | /api/v1/offices/{id} | Path: id; Body: editable Office fields + version* | Office | Admin |
| Roles, offices, timing and organisation settings | GET | /api/v1/permissions/catalog | — | Module/action/scope definitions | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/roles/{id}/permissions | Path: id | Permission matrix | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PUT | /api/v1/roles/{id}/permissions | permissions[]* (Permission), version* | Updated permission matrix | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PATCH | /api/v1/employees/{id}/access | roleId*, reportingManagerId, active, version* | User access settings | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | POST | /api/v1/employees/{id}/invite | — | Invitation delivery job | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | POST | /api/v1/employees/{id}/revoke-sessions | reason | Revoked session count | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/reporting-timings | Query: employeeId, officeId, effectiveOn | Employee timing rules | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PUT | /api/v1/reporting-timings/{employeeId} | Timing except employeeId from path | Effective timing version | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/settings/organisation | — | Organisation settings | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PATCH | /api/v1/settings/organisation | name, legalName, website, address, timezone, currencyId, dateFormat, timeFormat, logoFileId, version* | Updated organisation | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/settings/leave-policy | Query: leaveTypeId, effectiveOn | Leave policies | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PUT | /api/v1/settings/leave-policy/{leaveTypeId} | annualEntitlement*, accrualMethod*, carryForwardLimit, allowHalfDay, noticeDays, maxConsecutiveDays, approvalRoleId, escalationDays, appealEnabled, appealDays, maxAppeals, effectiveFrom*, version | Leave policy version | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/settings/notifications | — | Notification events, channels and quiet-hour settings | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PUT | /api/v1/settings/notifications | events[]*, quietHoursEnabled, quietFrom, quietUntil, urgentBypass, digestEnabled, digestTime, version* | Updated notification settings | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/settings/channels | — | Channel settings and credential-configured flags; no secrets | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PATCH | /api/v1/settings/channels | senderName, fromEmail, replyToEmail, footer, whatsappEnabled, whatsappBusinessId, sendingWindow, language, templateMappings, version* | Non-secret settings | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PUT | /api/v1/settings/channels/{channel}/credentials | provider*, credentialValues* | Credential configured acknowledgement; never echoes secret | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | POST | /api/v1/settings/channels/{channel}/test | recipient*, templateCode, testVariables | Delivery test job | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/settings/field-policy | — | Geofence, signal-gap and stop thresholds | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PUT | /api/v1/settings/field-policy | siteRadiusMetres, unplannedStopMinutes, stopNotificationMinutes, missingSignalMinutes, locationRetentionDays, version* | Updated field policy | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/settings/numbering | — | Document numbering rules | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | PUT | /api/v1/settings/numbering/{documentType} | prefix*, padding*, nextSequence, version* | Updated numbering rule | Admin; timing reads and office lookup scoped as required |
| Roles, offices, timing and organisation settings | GET | /api/v1/settings/history | Query: page, pageSize, section, fromDate, toDate | Configuration change history | Admin; timing reads and office lookup scoped as required |
| Notification and document templates | GET | /api/v1/notification-templates | Query: PageQuery + module filters | Paginated Notification template list | Admin |
| Notification and document templates | POST | /api/v1/notification-templates | Body: code*, name*, channel*, subject, content*, variableDefinitions, providerTemplateId, language, active | Notification template (201) | Admin |
| Notification and document templates | GET | /api/v1/notification-templates/{id} | Path: id | Notification template | Admin |
| Notification and document templates | PATCH | /api/v1/notification-templates/{id} | Path: id; Body: editable code*, name*, channel*, subject, content*, variableDefinitions, providerTemplateId, language, active fields + version* | Notification template | Admin |
| Notification and document templates | GET | /api/v1/document-templates | Query: PageQuery + module filters | Paginated Document template list | Admin |
| Notification and document templates | POST | /api/v1/document-templates | Body: code*, name*, documentType*, sections[]*, branding, header, footer, active | Document template (201) | Admin |
| Notification and document templates | GET | /api/v1/document-templates/{id} | Path: id | Document template | Admin |
| Notification and document templates | PATCH | /api/v1/document-templates/{id} | Path: id; Body: editable code*, name*, documentType*, sections[]*, branding, header, footer, active fields + version* | Document template | Admin |
| Audit and Trash | GET | /api/v1/activity | Query: PageQuery, actorId, moduleCode, actionCode, entityType, entityId, fromDate, toDate | Audit events | Admin or explicitly authorised audit/trash scope |
| Audit and Trash | GET | /api/v1/activity/{id} | Path: id | Audit event and redacted changes | Admin or explicitly authorised audit/trash scope |
| Audit and Trash | GET | /api/v1/activity/person/{employeeId} | Query: fromDate*, toDate* | Person activity history | Admin or explicitly authorised audit/trash scope |
| Audit and Trash | POST | /api/v1/activity/export | Export | Export job | Admin or explicitly authorised audit/trash scope |
| Audit and Trash | GET | /api/v1/trash | Query: PageQuery, entityType, deletedBy, deletedFrom, deletedTo | Trash entries and remaining retention | Admin or explicitly authorised audit/trash scope |
| Audit and Trash | GET | /api/v1/trash/{id} | Path: id | Deletion metadata and restorable related records | Admin or explicitly authorised audit/trash scope |
| Audit and Trash | POST | /api/v1/trash/{id}/restore | version* | Restored record and related-record results | Admin or explicitly authorised audit/trash scope |
| Audit and Trash | DELETE | /api/v1/trash/{id}/permanent | Query: version* | Permanent deletion job or confirmation | Admin or explicitly authorised audit/trash scope |
| Service health | GET | /api/v1/health/live | — | Liveness status | No sensitive details |
| Service health | GET | /api/v1/health/ready | — | Readiness status | Restricted operational access |
| Reports, Today, Dashboard and search | POST | /api/v1/jobs/{jobId}/retry | version*, reason | Job requeued | Admin |
