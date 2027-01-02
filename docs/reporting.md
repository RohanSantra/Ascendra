# Reporting and exports

## Access and reporting windows

Organization reports are scoped to the authenticated organization and are
available to organization administrators. Learning insights are available to
organization administrators and trainers, with trainers restricted to courses
they can access. The API derives organization scope from the authenticated
membership; clients cannot select another tenant.

Organization report periods are UTC calendar months. The start is inclusive,
the end is exclusive, and the current partial month is included. Learning
insights use a user-selected UTC date range of at most 366 days. Counts that
represent actual records remain zero when no records exist. A rate or average
whose denominator is empty is `null` and is presented/exported as unavailable,
not as a zero-percent outcome.

## Organization report inventory

All 11 organization reports are aggregates; they do not export feedback text or
individual learner identity records. Current-state snapshots and date-scoped
trends are intentionally distinguished.

| Report                 | Snapshot and period rules                                                                                                                                                                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity               | Monthly counts of organization-scoped memberships, trainer profiles, evidence, requirements, matching runs, assignments, courses, enrollments, attempts, and progress records, grouped by record creation time. The current partial month is included. These are event/record counts, not unique people. |
| Assessment performance | Evaluated attempts with valid scores, grouped by course and assessment version. Pass thresholds come from each attempt snapshot; aggregate score is weighted by evaluated attempts.                                                                                                                      |
| Announcements          | Current status and audience counts, plus monthly publication counts by creation time.                                                                                                                                                                                                                    |
| Feedback               | Current submitted/hidden counts and rating distribution, plus submissions by creation time. Feedback text is deliberately excluded.                                                                                                                                                                      |
| Course performance     | Enrollment cohorts created in the period. Withdrawn and cancelled enrollments are excluded from the completion denominator.                                                                                                                                                                              |
| Matching               | Matching runs grouped by creation time and assignments by assignment time. Assignment completion includes every assignment status, including cancelled.                                                                                                                                                  |
| Competency evidence    | Current active evidence snapshot; deleted and superseded records are excluded. Submission trends use creation time. Verification rate is verified / (verified + rejected).                                                                                                                               |
| Training requirements  | Current status counts; creation trends use creation time. Actionable means ready + matched + assigned.                                                                                                                                                                                                   |
| Trainer performance    | Assignments are period-scoped, while course enrollment statistics for matching courses are all-time. Combined trainer measures therefore mix periods.                                                                                                                                                    |
| Learning progress      | Progress counts and distributions are current state. Monthly activity groups progress records by last-access time. Learner counts sum across courses, so the same learner may be counted in multiple courses.                                                                                            |
| Memberships            | Membership and trainer-approval counts are current snapshots. Registration trends count membership creation time, not invitation acceptance or unique people.                                                                                                                                            |

The page displays the report-specific metrics, available trends, distributions,
and detail rows from explicit report definitions. It does not infer sections by
recursively walking arbitrary API properties. Each CSV includes a flat,
rectangular schema with UTC period metadata and the report methodology. Numeric
values remain numeric; unavailable values are blank. Text cells are protected
against spreadsheet formula injection. Only datasets actually supplied by a
report are offered as summary, trend, or detail downloads.

The PDF is generated in the browser as a paginated landscape report with
organization metadata, summary cards, chart axes and legends, series tables,
and report-specific detail tables. It embeds the repository's licensed Noto
Sans fonts. If a glyph is outside those fonts' supported character sets, PDF
generation fails explicitly instead of replacing the character; CSV remains
available.

## Learner-level insights

`GET /learning-analytics` and `GET /learning-analytics/export` accept the same
date and course filters and apply the same organization/course authorization.
The export route streams the complete matching learner set from a MongoDB
cursor, so browser memory usage does not grow with the number of records.
Exports contain learner and course display names but omit email addresses and
internal identifiers.

Learner rows are enrollment records created within the selected date range.
Their progress and evaluated-assessment details include records updated in
that range. `watched_seconds` is the accumulated playback duration stored on
those progress records; it is not a time delta for the selected dates. The
overview's current enrollment and certificate status counts are current stored
states, not period-created cohorts. The on-page CSV and PDF actions are
explicitly labeled as current-page exports; the complete filtered CSV is a
separate server-streamed action.

## Platform administration

The platform dashboard is separate from organization reporting. It exposes
platform-wide organization, user, membership, and registration aggregates, not
organization-specific course or learner records. Platform operations analytics
returns support-case status/priority counts only; confidential cases are
included only for active platform administrators with the required permission
and authorized case-handler relationship. There is no individual-case export.
