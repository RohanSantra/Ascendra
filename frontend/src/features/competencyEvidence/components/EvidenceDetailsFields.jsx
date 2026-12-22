/**
 * Renders only the detail fields relevant to the selected evidence type.
 * This keeps the submitted payload compatible with the backend's strict
 * evidence-type validation.
 */

function TextField({
  label,
  name,
  value,
  onChange,
  required = false,
  maxLength,
  type = "text",
  error
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={name} className="text-foreground text-sm font-medium">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </label>

      <input
        id={name}
        name={name}
        type={type}
        value={value ?? ""}
        onChange={(event) => onChange(name, event.target.value)}
        maxLength={maxLength}
        required={required}
        className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 w-full rounded-xl border px-3.5 py-2.5 text-sm transition outline-none focus-visible:ring-2"
      />

      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function NumberField({
  label,
  name,
  value,
  onChange,
  required = false,
  min = 0,
  error
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={name} className="text-foreground text-sm font-medium">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </label>

      <input
        id={name}
        name={name}
        type="number"
        value={value ?? ""}
        min={min}
        step="any"
        required={required}
        onChange={(event) =>
          onChange(
            name,
            event.target.value === "" ? "" : Number(event.target.value)
          )
        }
        className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 w-full rounded-xl border px-3.5 py-2.5 text-sm transition outline-none focus-visible:ring-2"
      />

      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function OngoingField({ name, label, checked, onChange }) {
  return (
    <label className="border-border hover:bg-muted/30 has-[:focus-visible]:ring-ring/40 text-foreground flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-sm transition-colors has-[:focus-visible]:ring-2">
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(event) => onChange(name, event.target.checked)}
        className="accent-primary size-4"
      />
      {label}
    </label>
  );
}

export function EvidenceDetailsFields({
  type,
  details,
  onChange,
  errors = {}
}) {
  const field = (name, label, required = false, maxLength) => (
    <TextField
      key={name}
      name={name}
      label={label}
      value={details[name]}
      onChange={onChange}
      required={required}
      maxLength={maxLength}
      error={errors[name]?.[0]}
    />
  );

  const dateField = (name, label, required = false) => (
    <TextField
      key={name}
      name={name}
      label={label}
      type="date"
      value={details[name]}
      onChange={onChange}
      required={required}
      error={errors[name]?.[0]}
    />
  );

  const numberField = (name, label, required = false) => (
    <NumberField
      key={name}
      name={name}
      label={label}
      value={details[name]}
      onChange={onChange}
      required={required}
      error={errors[name]?.[0]}
    />
  );

  return (
    <div className="space-y-4">
      {type === "qualification" && (
        <div className="grid gap-4 md:grid-cols-2">
          {field("qualificationName", "Qualification name", true, 200)}
          {field("institution", "Institution", true, 200)}
          {field("fieldOfStudy", "Field of study", false, 150)}
          {dateField("issuedAt", "Date issued")}
        </div>
      )}

      {type === "certification" && (
        <div className="grid gap-4 md:grid-cols-2">
          {field("certificateName", "Certificate name", true, 200)}
          {field("issuer", "Issuing organization", true, 200)}
          {field("credentialNumber", "Credential number", false, 150)}
          {dateField("expiresAt", "Expiry date")}
        </div>
      )}

      {type === "experience" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {field("organizationName", "Organization", true, 200)}
            {field("designation", "Designation", true, 150)}
            {field("industry", "Industry", false, 150)}
            {dateField("startDate", "Start date", true)}
            {!details.isOngoing && dateField("endDate", "End date", true)}
          </div>

          <OngoingField
            name="isOngoing"
            label="I currently work here"
            checked={details.isOngoing}
            onChange={onChange}
          />
        </div>
      )}

      {type === "teaching" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {field("subject", "Subject taught", true, 150)}
            {dateField("teachingStartDate", "Teaching start date", true)}
            {!details.isTeachingOngoing &&
              dateField("teachingEndDate", "Teaching end date", true)}
          </div>

          <OngoingField
            name="isTeachingOngoing"
            label="I currently teach this subject"
            checked={details.isTeachingOngoing}
            onChange={onChange}
          />
        </div>
      )}

      {type === "assessment" && (
        <div className="grid gap-4 md:grid-cols-2">
          {field("assessmentName", "Assessment name", true, 200)}
          {numberField("score", "Score", true)}
          {numberField("maximumScore", "Maximum score", true)}
          {dateField("takenAt", "Assessment date", true)}
        </div>
      )}

      {Object.entries(errors).map(([name, messages]) => {
        if (
          [
            "qualificationName",
            "institution",
            "fieldOfStudy",
            "issuedAt",
            "certificateName",
            "issuer",
            "credentialNumber",
            "expiresAt",
            "organizationName",
            "designation",
            "industry",
            "startDate",
            "endDate",
            "isOngoing",
            "subject",
            "teachingStartDate",
            "teachingEndDate",
            "isTeachingOngoing",
            "assessmentName",
            "score",
            "maximumScore",
            "takenAt"
          ].includes(name)
        ) {
          return null;
        }

        return (
          <p key={name} className="text-destructive text-sm" role="alert">
            {messages?.[0]}
          </p>
        );
      })}
    </div>
  );
}
