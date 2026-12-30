# LuxeStay Implementation Checklist

Evidence-based status of the Hotel Booking & Management System (no separate specification document was present in the repository).

## Phase 1 — Foundation & Database
- [x] npm workspaces (`server`, `client`) with shared scripts for dev, build, typecheck, lint, and test
- [x] Express + TypeScript API, Prisma, PostgreSQL schema and migrations
- [x] Hotel settings, users, roles/permissions, room types, rooms, bookings, payments, reviews, notifications, contact messages, audit logs
- [x] Idempotent development seed with owner, staff, customer, rooms, bookings, payments, and reviews

## Phase 2 — Authentication & RBAC
- [x] Register, login, logout, refresh rotation, CSRF protection, password reset/change
- [x] Argon2 password hashing, JWT access tokens, hashed refresh tokens with reuse detection
- [x] Role and permission management, staff accounts, audit trail for staff actions
- [x] Rate limiting, validation, and consistent API error envelope

## Phase 3 — Rooms & Availability
- [x] Public room type listing, detail pages, filters, and room type image management
- [x] Admin room type and physical room CRUD with statuses
- [x] Availability and pricing calculation using hotel settings, seasons, and policies

## Phase 4 — Booking Lifecycle
- [x] Guest booking creation, confirmation, history, detail, and cancellation
- [x] Admin booking search, filters, detail, status transitions, check-in/check-out, and notes
- [x] Inventory conflict checks and booking reference generation

## Phase 5 — Payments
- [x] Sandbox payment initiation, guest payment page, and webhook verification
- [x] Admin payment listing, capture/refund actions, and payment audit records
- [x] Payment state synchronized with booking lifecycle

## Phase 6 — Guest Account
- [x] Profile update, password change, notifications, and review submission
- [x] Server-side notification creation for booking/payment events

## Phase 7 — Admin, Reports & Operations
- [x] Dashboard metrics, bookings, rooms, customers, payments, reports, staff, roles, settings, audit logs
- [x] Reviews moderation, contact messages, export/report endpoints

## Frontend Integration
- [x] React 19 + Vite + TypeScript application entry, router, guards, and layouts
- [x] Public, auth, guest account, and admin routes connected to the API
- [x] English and Myanmar translations (147 used keys, 0 missing in either locale)
- [x] Responsive UI, toast notifications, loading/empty/error states, socket notifications
- [x] SVG favicon added (`client/public/favicon.svg`)

## Verification
- [x] `npm run typecheck` — server + client pass
- [x] `npm run lint` — server + client pass
- [x] Server unit tests — 34 passed
- [x] Server integration tests — 43 passed
- [x] Client tests — 13 passed (formatting, API helpers, refresh cookie guard)
- [x] `npm run build -w server` and `npm run build -w client` pass
- [x] Playwright runtime smoke test covers public pages, guest login/account pages, owner admin pages, and booking detail
- [x] Unauthenticated page loads no longer send a doomed refresh request (skipped when no CSRF cookie)

## Follow-ups (not blockers)
- [ ] Code-split the client bundle to address Vite's >500 kB chunk warning
- [ ] Promote the temporary `.tmp-smoke.mjs` check into permanent Playwright E2E specs
- [ ] Configure production SMTP, Cloudinary, and payment provider credentials when deploying
