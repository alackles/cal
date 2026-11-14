# Family Calendar App — Technical Spec

_Written by Claude.ai (Claude Opus 4.6 High) on Nov 14, 2026._

## Overview

A custom-built, self-hosted family calendar app for a two-person household (Acacia + Katie) with one child (Charlie, born April 2025). The app replaces a fragile multi-Outlook setup that regularly desyncs and can't represent the household's actual scheduling needs: shared child-related events, urgency signaling between partners, and recurring community events that exist as options rather than commitments.

Acacia works as a professor and must keep her institutional Outlook calendar accurate for colleague and student scheduling. Katie manages the household calendar primarily from her iPhone. Both need to see each other's schedules, both need to add and edit events, and both need glanceable home screen widgets and push notification reminders.

The app is not a wrapper around an existing calendar service. It is a standalone system with its own data model, designed around this family's specific needs, with a sync bridge to Outlook as an external constraint rather than a foundation.

## Architecture

Three layers: a Python backend that owns all calendar data, a sync service that bridges to Outlook, and client apps that render the calendar and send user actions back to the backend.

**Backend (source of truth).** A FastAPI server running on a VPS, backed by PostgreSQL. Exposes a REST API for all calendar operations: creating, reading, updating, and deleting events; managing user accounts and permissions; serving widget data as a lightweight endpoint optimized for the home screen payload. Handles push notification dispatch.

**Sync service.** A background worker (can be a FastAPI background task or a separate process) that maintains the Outlook bridge. Subscribes to Microsoft Graph webhooks for Acacia's institutional calendar and runs delta queries on a short interval as a fallback. Translates Outlook events into the app's internal model (read-only mirror) and pushes family events back to Outlook as busy blocks. This is a one-user bridge — only Acacia's Outlook is synced.

**Client apps.** A single Expo React Native codebase that compiles to three targets: an iOS app (Katie's iPhone), an Android app (Acacia's phone), and a web app (Acacia's Linux desktop, accessed via browser). The mobile apps include native home screen widgets via expo-widgets and push notification support. The web app provides the full calendar interface for desktop use.

**Data flow.** Clients talk to the backend API over HTTPS. The backend talks to Microsoft Graph for Outlook sync. Push notifications route through APNs (iOS) and FCM (Android) with the backend as the originating server. All family calendar data lives in PostgreSQL on the VPS; Outlook is a mirror, not a source.

## Tech Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Backend framework | FastAPI (Python) | Async, lightweight, good OpenAPI docs |
| Database | PostgreSQL | Event storage, user accounts, sync state |
| ORM / migrations | SQLAlchemy + Alembic | Standard Python DB tooling |
| Outlook sync | Microsoft Graph API (v1.0) | Webhooks + delta queries; `microsoft-graph-sdk` or raw HTTP |
| Auth | JWT tokens | Simple two-user system; no OAuth needed for app login |
| Mobile framework | Expo (React Native, SDK 58+) | Single codebase: iOS, Android, web |
| Home screen widgets | expo-widgets | Stable as of SDK 56 (iOS) and SDK 58 (Android); no native code required |
| Push notifications | expo-notifications + APNs/FCM | Backend sends via APNs (iOS) and FCM (Android) |
| Web app | React (via Expo web export or standalone) | Shares components with mobile; runs in browser on Linux desktop |
| Hosting | VPS (Linux) | Dockerized deployment; nginx reverse proxy; Let's Encrypt TLS |
| Container | Docker + docker-compose | Backend, PostgreSQL, and sync worker as services |
| Version control | Git (GitHub) | Open source repository |

## Data Model

### Users

Two users: Acacia and Katie. Each has a display name, email, device push tokens (one per device), and a color assignment for how their events appear on the other person's calendar.

### Calendars

Three logical calendars, all stored in the same database:

- **Acacia's calendar** — events she owns. Includes a read-only mirror of her Outlook events (synced via Graph API) and any personal events she creates in the app.
- **Katie's calendar** — events she owns.
- **Charlie's calendar** — events related to Charlie (therapy appointments, pediatrician visits, playgroups). Both users have full edit access.

### Events

The core entity. Fields:

| Field | Type | Description |
| --- | --- | --- |
| id | UUID | Primary key |
| calendar\_id | enum | Which calendar this belongs to (acacia, katie, charlie) |
| created\_by | user\_id | Who created this event |
| title | string | Event title |
| description | string (optional) | Notes, details |
| start\_time | datetime (TZ-aware) | When it starts |
| end\_time | datetime (TZ-aware) | When it ends |
| all\_day | boolean | Whether this is an all-day event |
| location | string (optional) | Where |
| recurrence\_rule | RRULE string (optional) | iCal RRULE for recurring events |
| attendance\_mode | enum | `committed` or `background` (see Custom Concepts) |
| salience | enum | `fyi`, `aware`, `important` (see Custom Concepts) |
| reminder\_minutes | integer\[\] | List of reminder offsets (e.g., \[15, 60\]) |
| outlook\_event\_id | string (optional) | If mirrored from/to Outlook, the Graph API event ID |
| sync\_direction | enum (optional) | `from_outlook`, `to_outlook`, or null |
| created\_at | datetime | Record creation timestamp |
| updated\_at | datetime | Last modification timestamp |

### Recurrence Exceptions

For recurring events, individual occurrences can be modified or cancelled. Stored as a separate table keyed by (event\_id, original\_start\_time) with override fields for any property that differs from the series master.

## Custom Concepts

These are the features that don't exist in standard calendar apps and are the reason this app is being built.

### Salience tiers ("how much does the other person need to care?")

Every event has a salience level that controls how it appears on the *other* person's calendar. This is not priority (which is about you); it's relational salience (which is about your partner).

| Tier | Meaning | Visual treatment on partner's calendar |
| --- | --- | --- |
| `fyi` | I'm busy, that's all you need to know | Muted/dimmed block, minimal detail. Example: Acacia's regular class sessions. |
| `aware` | You should know this is happening | Normal-weight block with title visible. Example: Acacia's office hours, Katie's grocery run. |
| `important` | This affects you — pay attention | Bold/accented block, prominent on widget. Example: Acacia has a late meeting (Katie needs to plan dinner solo), Charlie's therapy appointment. |

On your *own* calendar, all your events display at full detail regardless of salience. Salience only governs the cross-calendar view. Default salience is `aware`.

### Attendance mode ("are we going or is this just a thing that happens?")

Events can be `committed` (the default) or `background`.

- **Committed** events are things you are doing. They block time, show as busy, and generate reminders.
- **Background** events are things that exist as options. They appear on the calendar in a visually distinct way (dotted border, lighter color, or similar) and do *not* block time or generate reminders by default. Examples: musical storytime at the library every Tuesday, a neighbor's open house, a farmer's market schedule.

A background event can be "promoted" to committed for a specific occurrence (e.g., "we're actually going to storytime this week") without changing the recurring series. This creates a recurrence exception with `attendance_mode = committed` for that date.

### Shared editing (Charlie's calendar)

Charlie's calendar is a first-class shared space. Both users can create, edit, and delete events on it. There is no ownership gating — if Katie adds a pediatrician appointment, Acacia can move it. If Acacia adds a therapy session, Katie can add notes to it.

Conflict resolution: last-write-wins with a short sync window. For a two-user household with low event volume, this is sufficient. If both users edit the same event within the sync window, the later write takes precedence and the earlier user sees the updated version on next refresh. No merge UI is needed.

## Outlook Sync

### Direction and scope

Sync is bidirectional but asymmetric:

- **Outlook → App:** Acacia's institutional Outlook events are pulled into the app as read-only mirrors. They appear on Acacia's calendar view and are visible to Katie (governed by salience, defaulting to `fyi` for routine items like class sessions). These events cannot be edited in the app — changes flow from Outlook only.
- **App → Outlook:** Family calendar events (from any of the three calendars) that involve Acacia are pushed to her Outlook as simple busy blocks. Outlook sees the time range and a title; it does not see salience, attendance mode, or other custom properties. This keeps Acacia's Outlook free/busy accurate for colleagues who book meetings.

### Microsoft Graph API integration

The app registers as an Azure AD application with the following permissions: `Calendars.ReadWrite` (delegated). Acacia authenticates once via OAuth2 and the app stores a refresh token for ongoing access.

**Inbound sync (Outlook → App):**

1. On first run, perform a full bootstrap sync using the `/me/events` endpoint, paging through all events.
2. Store the delta token returned by the initial delta query.
3. Register a webhook subscription on `/me/events` with `changeType: "created,updated,deleted"`. Microsoft Graph posts a notification to the app's webhook endpoint within seconds of a change.
4. On webhook notification, run a delta query using the stored token to fetch only changed events. Update the local mirror accordingly.
5. Webhook subscriptions expire (max 3 days for calendar resources). The sync worker renews subscriptions on a schedule before expiry.
6. As a fallback, run a delta query on a 5-minute polling interval in case a webhook is missed.

**Outbound sync (App → Outlook):**

1. When a family event is created or modified that includes Acacia, immediately POST/PATCH to Outlook via the Graph API.
2. Mark the Outlook event with an extended property (`singleValueExtendedProperties`) containing the app's internal event ID, so the sync service can identify its own events and avoid feedback loops.
3. When a family event is deleted, delete the corresponding Outlook event.

### Known gotchas (from current Graph API behavior)

- Recurring event expansion: Graph returns a series master, not individual occurrences. The app must expand occurrences locally using the RRULE and handle exceptions via `$expand=exceptionOccurrences`.
- Webhook notifications contain the resource ID but not the full event payload. The app must make a follow-up GET to hydrate the event.
- Time zone handling: Graph returns times in the time zone specified by the user's mailbox settings. The app normalizes everything to UTC internally and converts for display.
- Concurrency: only one sync operation should run at a time per calendar to avoid race conditions. Use a simple lock (database row lock or async semaphore).

## Push Notifications

### How reminders work

Each event can have one or more reminder offsets (e.g., 15 minutes before, 1 hour before). The backend runs a scheduler that checks for upcoming reminders on a one-minute polling interval. When a reminder fires, the backend sends a push notification to the appropriate user's device(s).

Both users receive reminders for:

- Events on their own calendar
- Events on Charlie's calendar
- Events on their partner's calendar that are marked `important` salience

Background events do not generate reminders unless explicitly promoted to committed for a specific occurrence.

### Delivery infrastructure

**iOS (Katie's iPhone):** Push notifications must route through Apple Push Notification Service (APNs). There is no alternative for iOS. The backend holds an APNs authentication key (p8 file from Apple Developer account) and sends notifications directly to APNs — no third-party service needed. The Expo push notification service can also be used as a convenience layer that handles APNs on your behalf.

**Android (Acacia's phone):** Firebase Cloud Messaging (FCM) is the standard delivery channel. The backend sends to FCM, which delivers to the device. Alternatively, Appwrite Push (open source, self-hosted, released November 2026) can deliver push to Android devices without FCM, routing directly from your server — worth evaluating if the goal is to minimize external dependencies.

**Pragmatic recommendation:** Use `expo-notifications` with the Expo push service for both platforms. This abstracts away APNs and FCM behind a single API. The backend sends a push token and payload to Expo's push endpoint, and Expo handles delivery. The notification content and scheduling logic remain entirely on your server; only the final-mile delivery goes through Expo (and from there, APNs/FCM). This is the path of least resistance for an Expo app and keeps the native notification plumbing minimal.

### Notification content

Notifications should include the event title, time, and calendar (whose event it is). On tap, the notification deep-links into the event detail view in the app.

## Design Language

### Principles

- **Smooth.** Transitions are animated (150–300ms easing), not snappy. Swiping between days/weeks feels fluid. Loading states are graceful, not jarring.
- **Minimalistic.** Generous whitespace. No visual clutter. The calendar grid is the hero; chrome is minimal. Controls appear when needed and recede when not.
- **Tastefully colorful.** Color is used with intention: to distinguish calendars, to signal salience tiers, and to differentiate committed from background events. The palette is warm and muted, not saturated. No neon, no primary-color blocks.
- **Glanceable.** The most common interaction is a 2-second glance at the widget or the day view. Typography is sized for arm's-length phone reading. Event titles are the largest text element; times are secondary; metadata is tertiary.

### Accessibility

Accessibility is designed for low-vision readability at a glance, not as a contrast-maximizing override:

- All text meets WCAG AA contrast ratios (4.5:1 for body text, 3:1 for large text) against its background.
- Event types are distinguishable by icon *and* color, never color alone. Salience tiers use weight and size differences in addition to hue.
- Background events use a dotted or dashed border pattern, not just reduced opacity.
- Touch targets are minimum 44x44pt on mobile.
- The app supports the system dark mode on both iOS and Android. The color palette adapts, maintaining contrast and readability.

### Calendar-specific visual treatments

| Element | Visual treatment |
| --- | --- |
| Acacia's events (on her own view) | Full detail, Acacia's assigned color |
| Katie's events (on her own view) | Full detail, Katie's assigned color |
| Charlie's events | Distinct color (shared), full detail for both users |
| Partner's event, `fyi` salience | Dimmed block, title only, partner's color at reduced opacity |
| Partner's event, `aware` salience | Normal block, title and time visible |
| Partner's event, `important` salience | Bold border or accent bar, full detail, prominent on widget |
| Background event | Dotted/dashed border, lighter fill, no time-blocking visual |
| Outlook-mirrored event | Subtle icon or badge indicating external source |

### Widget design

The home screen widget shows today's events as a vertical list, sorted by time. Each entry shows time and title. Salience tiers from the partner's calendar control which events appear: `important` always shows, `aware` shows if space permits, `fyi` is omitted from the widget. Background events do not appear on the widget unless promoted. The widget updates on a system-defined schedule (WidgetKit/Glance timeline) and refreshes when the app syncs new data.

## Build Order

Phased so that each phase produces something usable. Earlier phases are dependencies for later ones.

### Phase 1: Backend + Web app (core loop)

Get the data model and API working, and build a basic web calendar interface.

- Set up FastAPI project with PostgreSQL, Docker, docker-compose
- Implement the event data model (all fields from the schema above, including salience, attendance mode, recurrence)
- Build REST API endpoints: CRUD for events, list events by date range, list by calendar
- Build a React web app with day and week views, event creation/editing forms
- Implement the three-calendar model with shared editing for Charlie's calendar
- Deploy to VPS with nginx and TLS

**Milestone:** Acacia can open the web app on her laptop, create events, see them on a calendar. Both users can add and edit Charlie's events.

### Phase 2: Outlook sync

Connect Acacia's institutional calendar.

- Register Azure AD application, implement OAuth2 flow for Microsoft Graph
- Build the inbound sync: bootstrap pull, delta queries, webhook subscription and renewal
- Build the outbound sync: push family events to Outlook as busy blocks
- Handle recurring event expansion, timezone normalization, and the feedback-loop guard (extended properties)
- Add sync status indicators to the web UI

**Milestone:** Acacia's Outlook events appear in the app. Family events appear as busy blocks in her Outlook. Sync is near-real-time.

### Phase 3: Mobile app (Expo)

Bring the calendar to phones.

- Initialize Expo project, configure for iOS and Android builds
- Port the calendar views (day, week) and event forms to React Native components, sharing logic with the web app where possible
- Implement the salience-tier visual treatments and background event styling
- Build the event creation flow optimized for mobile (quick-add, sensible defaults)
- Set up Expo build pipeline (EAS Build) for both platforms
- Test on Katie's iPhone and Acacia's Android

**Milestone:** Both users can use the app on their phones to view and manage the calendar. Full feature parity with the web app.

### Phase 4: Widgets

Glanceable home screen presence.

- Implement expo-widgets for iOS (today's events list widget)
- Implement expo-widgets for Android (today's events list widget)
- Widget data endpoint on the backend: a lightweight JSON payload of today's events, filtered by salience rules for the requesting user
- Widget refresh strategy: timeline-based updates (WidgetKit/Glance) plus app-triggered refresh on sync

**Milestone:** Both users can glance at their home screen and see today's events.

### Phase 5: Push notifications

Reminders and real-time updates.

- Integrate expo-notifications; configure APNs and FCM credentials
- Backend reminder scheduler: poll for upcoming reminders on a one-minute interval, dispatch push notifications
- Implement reminder preferences per event and per user
- Push on partner's important events
- Deep-link from notification tap to event detail

**Milestone:** Both users receive push reminders for their events and important partner events.

### Phase 6: Polish

Make it feel finished.

- Refine animations and transitions (smooth day/week swiping, event expansion)
- Finalize the color palette and typography for light and dark modes
- Performance optimization: API response times, app startup, widget refresh latency
- Error handling and offline resilience (queue actions when offline, sync when reconnected)
- Onboarding flow for Katie's first setup (install, sign in, add widget)

**Milestone:** The app is something you'd choose to use every day over the Outlook setup.

### Future possibilities (not in initial build)

- CalDAV server compatibility (expose the app's calendars as CalDAV for use with third-party clients)
- Natural language event creation ("Charlie has therapy Thursday at 2")
