# Demo asset library

Every file here is synthetic and intended for local development, seeded demo records, and interface testing. Names, qualifications, organizations, and sample content do not represent real people or credentials.

## Folders

- course-materials/documents: reusable PDF, DOC/DOCX, and PPT/PPTX course resources.
- course-materials/videos: reusable MP4 course videos.
- professional-documents: synthetic resumes, certificates, and portfolio/supporting samples.
- organization-applications: optional organization profile and registration evidence.
- profile-images: synthetic avatars in PNG, JPG, and WEBP.
- competency-evidence: sample PDF/JPEG qualifications used by trainer evidence records.
- support: sample PDF and PNG attachments stored with support cases.

## Canonical manifest

`manifest.json` is the source of truth for all reusable demo assets. It contains
100 versioned synthetic resources with deterministic public IDs, category,
MIME type, format, byte size, SHA-256 checksum, Cloudinary resource type,
storage classification and authenticated access classification.

Generate and validate the manifest from the permanent source library:

    npm run seed:demo:assets:manifest

Preview or reconcile the canonical Cloudinary resources:

    npm run seed:demo:assets:reconcile
    npm run seed:demo:assets:reconcile -- --apply --concurrency 2

Reconciliation loads the manifest once, uses the paginated Ascendra inventory,
reuses verified resources and uploads only missing assets. Repeating the apply
command should report 100 reusable assets and zero uploads. The canonical assets
are shared under `ascendra/shared-demo/<version>/<category>/`; application
authorization remains enforced before any signed URL or download is returned.
Course-material records retain the manifest public ID (including its file
extension), and access URLs must not append that extension a second time.

The canonical asset manifest is 100 resources. Database references may reuse
those resources across courses, chapters, users, applications and evidence
records. It is not a private-owner upload policy: real user uploads remain
owner-scoped and continue through their existing upload and authorization
flows.

## Reuse and private storage

Seeders reuse these local source bytes across records. Each Cloudinary upload gets a distinct authenticated asset in the owning user, evidence, application, or course folder. This preserves the API's tenant ownership checks while avoiding generated copies on disk. Support case fixtures are stored as MongoDB binary attachments, matching the support module's storage contract.

The complete asset directory is committed so normal seed runs do not need a generator. To regenerate the supplementary synthetic fixtures, run:

    python scripts/generate-demo-assets.py

The original course videos and source PDFs are retained in this library; the generator only refreshes its named supplementary fixtures.

