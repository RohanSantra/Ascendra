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

## Reuse and private storage

Seeders reuse these local source bytes across records. Each Cloudinary upload gets a distinct authenticated asset in the owning user, evidence, application, or course folder. This preserves the API's tenant ownership checks while avoiding generated copies on disk. Support case fixtures are stored as MongoDB binary attachments, matching the support module's storage contract.

The complete asset directory is committed so normal seed runs do not need a generator. To regenerate the supplementary synthetic fixtures, run:

    python scripts/generate-demo-assets.py

The original course videos and source PDFs are retained in this library; the generator only refreshes its named supplementary fixtures.

