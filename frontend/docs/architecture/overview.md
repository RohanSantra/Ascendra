# Frontend architecture

## Layers

- `app/`: composition root, routing, providers, layouts and access boundaries.
- `features/`: business capabilities grouped by domain.
- `components/`: reusable presentation components without business ownership.
- `lib/`: infrastructure such as HTTP, query configuration, sanitisation and
  media adapters.
- `config/`: validated public runtime configuration and shared constants.
- `stores/`: small client-owned state only.
- `styles/`: global CSS and theme tokens.
- `tests/`: shared test setup and test utilities.

## State ownership

| State                             | Owner                                 |
| --------------------------------- | ------------------------------------- |
| API response data and cache       | TanStack Query                        |
| Access token and current session  | In-memory Zustand store               |
| Selected organisation             | Zustand store                         |
| Theme preference                  | Zustand store                         |
| Form values                       | React Hook Form                       |
| Form validation                   | Zod                                   |
| Search, sort and pagination state | URL search parameters where shareable |

Do not mirror query-cache data into Zustand.

## Feature boundaries

Feature API modules own feature endpoint calls. Shared HTTP code owns transport,
headers, request IDs and error normalisation. Page components compose hooks and
components; they do not construct Axios requests directly.

## Performance

- Lazy-load route pages and heavy visualisations.
- Lazy-load PDF rendering and other large media tooling.
- Paginate server collections.
- Virtualise only lists whose size justifies it.
- Keep media outside the JavaScript bundle.
- Measure production builds rather than assuming performance.

## Security

- Never store refresh tokens in JavaScript-accessible storage.
- Keep access tokens in memory.
- Attach organisation context only to requests whose confirmed backend contract
  requires it.
- Treat backend authorization as authoritative.
- Sanitise untrusted rich text before rendering HTML.

## Workspace and learning navigation

All organisation roles use the workspace shell. The learner entry point is
`/workspace/learning-console` (Learning overview); enrolled courses live at
`/workspace/my-learning`, course study at `/workspace/study/:courseId`, and
progress reporting at `/workspace/learning-progress`. Historical `/learn` URLs
redirect to their equivalent workspace routes and retain search parameters and
hashes, including lesson/resource resume links.

The shared calendar lives at `/workspace/calendar`. Learning overview includes
an upcoming-activities summary that links to this calendar. Learners can view
activities only. Trainers can schedule and manage events for courses they own;
organisation admins can manage organisation events. Calendar feed entries expose
`canManage`; generated deadlines are read-only. The API enforces these rules
independently of button visibility.

Learning progress separates assigned-curriculum completion, active-resource
activity, and recorded activity history. Completion follows the learner's pinned
curriculum version; resource counts can differ when the active resource library
changes. Reporting pages do not create or update progress records. Study actions
link to the actual course player, where learning progress is saved.

The learning overview retains the expanded workspace menu and uses consistent
supporting panels for the schedule, recent certificates and course suggestions.
These panels sit to the right on wide screens and stack below courses on smaller
screens. Course study keeps the same workspace navigation as an expandable icon
rail by default, alongside a dedicated desktop lesson sidebar. Below the desktop
breakpoint, Course contents opens the lesson list in ResponsivePanel; the header
menu separately opens workspace navigation. Selecting a lesson closes its drawer
and retains the existing progress-save navigation guard.

## Video playback

The shared VideoPlayer uses the pinned Video.js 10 React package. The dedicated
video-viewer route is lazy-loaded; course study shares the same player. Playback,
volume, timeline, speed menus, picture-in-picture, fullscreen, touch gestures,
looping, theatre mode and keyboard help stay inside the player. Native media refs
and events remain connected to StudyResource's server-backed checkpoint and
navigation guard. Signed-source refreshes retain the latest local position, playback speed and
playing/paused state;
private URLs are not persisted by the player.

MP4 playback uses the browser's native video element. An HLS adapter loads only
for a manifest URL or HLS MIME type. Optional native tracks provide captions and
chapters; menus expose only available media options. A single MP4 does not acquire
invented quality choices. Adding subtitle uploads or generating adaptive streaming
renditions is a separate media-publishing task; this change adds no provider calls
or backend schema/API changes. No analytics extension or media-hosting account is
configured by installing the player.

## Account entry and review journey

Landing-page primary actions open Get started, which explains the individual and organisation-representative paths. Registration follows account creation with normal sign-in; a failed automatic sign-in falls back to a prefilled sign-in without repeating registration. Returning accounts keep their saved protected or invitation destination.

The workspace resolves actual memberships before routing: personal dashboard while waiting, learning overview for approved learners, and role dashboards for approved staff. Apply is available before approval; My journey keeps separate organisation, membership and trainer-verification timelines. Organisation discovery and application hubs no longer duplicate sidebar navigation. Legacy account links redirect with their parameters intact. See [account and membership architecture](onboarding-and-memberships.md) for document-upload handoffs, draft handling and access rules.
