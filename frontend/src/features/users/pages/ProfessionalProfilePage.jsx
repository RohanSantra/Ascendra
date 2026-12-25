import { getSafeAuthDestination } from "@/features/auth/utils/authRedirect.js";
import { Link, Navigate, useLocation } from "react-router";
import { DirectUploadField } from "@/components/shared/DirectUploadField.jsx";
import { ProfilePictureSettings } from "@/components/shared/ProfilePicture.jsx";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";
import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";
import { getAccountJourney } from "@/features/onboarding/utils/workspaceJourney.js";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import {
  deleteProfessionalDocument,
  listProfessionalDocuments
} from "@/features/users/api/professionalDocuments.api.js";
const field =
  "border-input bg-background min-h-11 w-full rounded-xl border px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";
export function ProfessionalProfilePage() {
  const location = useLocation();
  const isPlatformAdmin = useAuthStore(
    (state) => state.user?.platformRole === "platform_admin"
  );
  const returnTo = getSafeAuthDestination(location.state?.returnTo);
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const [documentView, setDocumentView] = useCollectionViewMode(
    "professional-documents"
  );
  const query = useQuery({
    queryKey: ["professional-profile", viewer],
    queryFn: async () =>
      (await apiClient.get("/users/me/professional-profile")).data.data
  });
  const documentsQuery = useQuery({
    queryKey: ["professional-documents", viewer],
    queryFn: listProfessionalDocuments,
    enabled: Boolean(viewer)
  });
  if (isPlatformAdmin) {
    return <Navigate replace to="/workspace/account-settings" />;
  }
  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      {returnTo && (
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link to={returnTo}>Back to application</Link>
        </Button>
      )}
      <PageHeader
        eyebrow="My professional profile"
        title="Your professional profile"
        description="Upload your resume and qualification certificates for organization applications. Optional experience and skills help reviewers understand your background. Uploading documents does not verify qualifications or grant trainer eligibility."
      />
      {query.data && documentsQuery.data && (
        <ProfileReadiness
          profile={query.data}
          documents={documentsQuery.data}
        />
      )}
      <QueryState
        query={documentsQuery}
        label="Loading professional documents"
        variant="professionalDocumentRows"
        view={documentView}
        gridVariant="professionalDocumentCards"
        rows={3}
      >
        <ProfessionalDocuments
          documents={documentsQuery.data}
          viewer={viewer}
          documentView={documentView}
          setDocumentView={setDocumentView}
        />
      </QueryState>
      <QueryState
        query={query}
        label="Loading professional profile"
        variant="professionalProfileForm"
        rows={5}
      >
        <ProfileForm
          key={`${viewer}:${query.data?.revision}`}
          initial={query.data}
        />
      </QueryState>
    </div>
  );
}

function ProfileReadiness({ profile, documents }) {
  const files = Array.isArray(documents) ? documents : [];
  const checks = [
    { label: "Professional headline", done: Boolean(profile.headline?.trim()) },
    { label: "About you", done: Boolean(profile.bio?.trim()) },
    { label: "Resume", done: files.some((file) => file.type === "resume") },
    {
      label: "Qualification certificate",
      done: files.some((file) => file.type === "certificate")
    }
  ];
  const completed = checks.filter((item) => item.done).length;
  const percent = Math.round((completed / checks.length) * 100);

  return (
    <Card className="border-border/80 grid min-w-0 gap-5 rounded-2xl p-4 shadow-sm sm:grid-cols-[minmax(0,1fr)_minmax(16rem,0.7fr)] sm:items-center sm:p-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Application profile readiness</h2>
          <Badge tone={percent === 100 ? "success" : "warning"}>
            {percent}% ready
          </Badge>
        </div>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-6">
          A clear profile and the required documents help organization reviewers
          assess your application. Uploaded files are supporting evidence and do
          not replace qualification verification.
        </p>
        <a
          href="#professional-details"
          className="text-primary focus-visible:ring-ring mt-3 inline-flex min-h-9 items-center rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Review profile details
        </a>
      </div>
      <div className="space-y-3">
        <div
          className="bg-muted h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Application profile readiness"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div
            className="bg-primary h-full rounded-full transition-[width]"
            style={{ width: `${percent}%` }}
          />
        </div>
        <ul className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
          {checks.map((item) => (
            <li
              key={item.label}
              className={`flex items-center gap-2 ${item.done ? "text-foreground" : "text-muted-foreground"}`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${item.done ? "bg-primary" : "bg-muted-foreground/50"}`}
              />
              {item.label}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function ProfessionalDocuments({
  documents = [],
  viewer,
  documentView,
  setDocumentView
}) {
  const memberships = useMyMemberships();
  const journey = getAccountJourney(memberships.data);
  const nextApplication =
    memberships.isSuccess && journey.canApply && !journey.pending.length;
  const client = useQueryClient();
  const [documentType, setDocumentType] = useState("other");
  const [title, setTitle] = useState("");
  const complete = () =>
    client.invalidateQueries({ queryKey: ["professional-documents", viewer] });
  const remove = useMutation({
    mutationFn: deleteProfessionalDocument,
    onSuccess: complete
  });
  const types = new Set(documents.map((document) => document.type));
  const task = (type) => (file) =>
    createDirectUploadTask({
      file,
      metadata: { type, title: (title.trim() || file.name).slice(0, 120) },
      initiatePath: "/users/me/professional-profile/documents/upload/initiate",
      confirmPath: "/users/me/professional-profile/documents/upload/confirm"
    });
  return (
    <>
      <Card>
        <ProfilePictureSettings />
      </Card>
      <Card className="min-w-0 space-y-5 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Application documents</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            A resume and at least one qualification certificate are required for
            trainers and trainees before applying or accepting an invitation.
            PDFs, Word documents, JPGs and PNGs up to 20 MB upload directly to
            secure storage.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            ["resume", "Resume"],
            ["certificate", "Qualification certificate"]
          ].map(([type, label]) => (
            <div
              key={type}
              className="border-border min-w-0 space-y-3 rounded-xl border p-4 sm:p-5"
            >
              <div>
                <h3 className="text-sm font-semibold">{label}</h3>
                <p className="text-muted-foreground text-xs">
                  {types.has(type) ? "Uploaded" : "Required before applying"}
                </p>
              </div>
              <DirectUploadField
                label={`Upload ${label.toLowerCase()}`}
                createTask={task(type)}
                onComplete={complete}
              />
            </div>
          ))}
        </div>
        {types.has("resume") && types.has("certificate") && (
          <p role="status" className="text-primary text-sm">
            Required documents are ready.{" "}
            <Link
              to={
                nextApplication
                  ? "/workspace/apply?path=individual"
                  : "/workspace/journey"
              }
              className="focus-visible:ring-ring rounded-sm font-medium underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              {nextApplication
                ? "Continue to an application"
                : "View My journey"}
            </Link>
          </p>
        )}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">
            Optional supporting documents
          </h3>
          <p className="text-muted-foreground text-xs">
            Add references, a portfolio, experience letters, or additional
            certificates. Identity documents are optional; upload them only if
            an organization requests one.
          </p>
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <label className="min-w-0 text-sm">
              Document title
              <input
                className={field}
                maxLength={120}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="For example, experience letter"
              />
            </label>
            <label className="min-w-0 text-sm">
              Document type
              <select
                className={field}
                value={documentType}
                onChange={(event) => setDocumentType(event.target.value)}
              >
                <option value="other">Supporting document</option>
                <option value="certificate">Certificate</option>
                <option value="identity">Identity (optional)</option>
              </select>
            </label>
          </div>
          <DirectUploadField
            label="Upload supporting documents"
            createTask={task(documentType)}
            onComplete={complete}
          />
        </div>
        {remove.isError && (
          <p role="alert" className="text-destructive text-sm">
            {remove.error.message}
          </p>
        )}
        <p className="text-muted-foreground text-xs">
          Documents attached to an active application remain available to its
          reviewer. Existing organization records and verified competencies are
          managed separately.
        </p>
      </Card>
      {documents.length > 0 && (
        <div className="min-w-0 space-y-3">
          <DataToolbar
            resultCount={documents.length}
            resultLabel="documents"
            view={documentView}
            onViewChange={setDocumentView}
            viewLabel="Professional documents layout"
          />
          <DataTable
            caption="Professional documents"
            minWidth="54rem"
            view={documentView}
            rows={documents}
            getRowKey={(document) => document.id}
            columns={[
              {
                key: "title",
                label: "Document",
                rowHeader: true,
                render: (document) => document.title || "Untitled document"
              },
              {
                key: "type",
                label: "Type",
                render: (document) => (
                  <Badge tone="neutral">{document.type}</Badge>
                )
              },
              {
                key: "originalName",
                label: "File name",
                cellClassName: "min-w-48 max-w-72 break-all",
                render: (document) => document.originalName
              },
              {
                key: "size",
                label: "File size",
                numeric: true,
                render: (document) => `${(document.size / 1024).toFixed(0)} KB`
              },
              {
                key: "actions",
                label: "Actions",
                actionMenu: true,
                cellClassName: "min-w-40",
                render: (document) => (
                  <div className="grid gap-2 sm:flex sm:flex-wrap">
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="w-full sm:w-auto"
                    >
                      <Link to={`/workspace/documents/${document.id}`}>
                        View
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="w-full sm:w-auto"
                      onClick={() => remove.mutate(document.id)}
                      disabled={remove.isPending}
                    >
                      Remove
                    </Button>
                  </div>
                )
              }
            ]}
          />
        </div>
      )}
    </>
  );
}
function ProfileForm({ initial }) {
  const [data, setData] = useState(() => ({
    headline: "",
    bio: "",
    skills: [],
    interests: [],
    qualifications: [],
    experience: [],
    ...initial
  }));
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => {
      const { revision, ...profile } = data;
      return apiClient.put("/users/me/professional-profile", {
        ...profile,
        skills: profile.skills.map((value) => value.trim()).filter(Boolean),
        interests: profile.interests
          .map((value) => value.trim())
          .filter(Boolean),
        expectedRevision: revision
      });
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["professional-profile"] });
      toast.success("Professional profile saved.");
    }
  });
  const changeRow = (key, index, name, value) =>
    setData({
      ...data,
      [key]: data[key].map((item, i) =>
        i === index ? { ...item, [name]: value } : item
      )
    });
  return (
    <form
      id="professional-details"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
    >
      <Card className="min-w-0 space-y-5 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Profile details</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Add a concise introduction and the skills relevant to your work.
          </p>
        </div>
        <label className="block space-y-1 text-sm">
          <span>Professional headline</span>
          <input
            className={field}
            value={data.headline}
            maxLength={200}
            onChange={(event) =>
              setData({ ...data, headline: event.target.value })
            }
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>About you</span>
          <textarea
            className={field}
            rows={4}
            value={data.bio}
            maxLength={3000}
            onChange={(event) => setData({ ...data, bio: event.target.value })}
          />
        </label>
        {["skills", "interests"].map((key) => (
          <label key={key} className="block space-y-1 text-sm">
            <span>
              {key === "skills" ? "Skills" : "Learning interests"} (one per
              line)
            </span>
            <textarea
              className={field}
              rows={3}
              value={data[key].join("\n")}
              onChange={(event) =>
                setData({ ...data, [key]: event.target.value.split("\n") })
              }
            />
          </label>
        ))}
      </Card>
      {["qualifications", "experience"].map((key) => (
        <Card key={key} className="space-y-4">
          <h2 className="font-semibold">
            {key === "qualifications" ? "Qualifications" : "Work experience"}
          </h2>
          {data[key].map((item, index) => (
            <fieldset
              key={index}
              className="border-border space-y-3 rounded-lg border p-4"
            >
              <legend className="px-2 text-xs font-medium">
                {key === "qualifications" ? "Qualification" : "Experience"}{" "}
                {index + 1}
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(key === "qualifications"
                  ? ["title", "institution", "year"]
                  : ["title", "organization", "startDate", "endDate"]
                ).map((name) => (
                  <label key={name} className="block space-y-1 text-sm">
                    <span>
                      {
                        {
                          title: "Title",
                          institution: "Institution",
                          year: "Year",
                          organization: "Organization",
                          startDate: "Start date",
                          endDate: "End date (leave blank if current)"
                        }[name]
                      }
                    </span>
                    <input
                      className={field}
                      required={name !== "endDate"}
                      type={
                        name.endsWith("Date")
                          ? "date"
                          : name === "year"
                            ? "number"
                            : "text"
                      }
                      maxLength={200}
                      value={item[name] ?? ""}
                      onChange={(event) =>
                        changeRow(
                          key,
                          index,
                          name,
                          name === "year"
                            ? Number(event.target.value)
                            : name === "endDate" && !event.target.value
                              ? null
                              : event.target.value
                        )
                      }
                    />
                  </label>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                onClick={() =>
                  setData({
                    ...data,
                    [key]: data[key].filter((_, i) => i !== index)
                  })
                }
              >
                Remove entry
              </Button>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            disabled={data[key].length >= 30}
            onClick={() =>
              setData({
                ...data,
                [key]: [
                  ...data[key],
                  key === "qualifications"
                    ? {
                        title: "",
                        institution: "",
                        year: new Date().getFullYear()
                      }
                    : {
                        title: "",
                        organization: "",
                        startDate: "",
                        endDate: null
                      }
                ]
              })
            }
          >
            Add {key === "qualifications" ? "qualification" : "experience"}
          </Button>
        </Card>
      ))}
      {mutation.isError && (
        <p role="alert" className="text-destructive text-sm">
          {mutation.error.message}
        </p>
      )}
      <Button
        type="submit"
        loading={mutation.isPending}
        className="w-full sm:w-auto"
      >
        Save professional profile
      </Button>
    </form>
  );
}
