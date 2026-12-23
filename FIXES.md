# Lab Final - Fixes

## Bug 1: Application fails to start
- File: src/models/ServiceRequest.js
- Why it happened: A comma was missing after the priority field in the schema.
- Fix: Added the comma so JavaScript can parse the schema.

## Bug 2: Students can access admin endpoints
- File: src/middleware/auth.js
- Why it happened: The role check used assignment (=) instead of comparison, changing every user's role to admin.
- Fix: Used strict equality (===) to allow only administrators.

## Bug 3: Password hashes exposed in responses
- File: src/models/User.js
- Why it happened: The user document was returned as JSON with its password hash.
- Fix: Added a JSON transform that removes the password without affecting login.

## Bug 4: Students can view other students' requests
- File: src/routes/requests.js
- Why it happened: The GET-by-ID route looked up a request without checking its owner.
- Fix: Used the existing owner-or-admin check and returned 403 for unauthorized students.

## Bug 5: Request status can skip steps
- File: src/utils/workflow.js
- Why it happened: The transition check allowed any later status.
- Fix: Allowed only the next status in the lifecycle.

## Bug 6: Closed requests are included in unresolved statistics
- File: src/routes/requests.js
- Why it happened: The aggregation excluded Resolved requests but still counted Closed requests.
- Fix: Counted only Submitted, Assigned and In Progress requests.

## Bug 7: Error responses expose internal details
- File: src/middleware/errorHandler.js
- Why it happened: The error handler returned stack traces and treated invalid database input as an unexpected server error.
- Fix: Removed stack traces, used a safe message for server errors and returned 400 for invalid input (409 for duplicate email).

## Warning: Duplicate email index
- File: src/models/User.js
- Why it happened: The unique email index was declared on the email field and again with schema.index().
- Fix: Removed the redundant explicit index while keeping email uniqueness.
