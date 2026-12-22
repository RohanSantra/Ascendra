import { useMemo, useState } from "react";

import {
  createEmptyRequirement,
  createTrainingRequirementSchema,
  normalizeRequirementPayload,
  toRequirementFormValues,
  updateTrainingRequirementSchema
} from "@/features/trainingRequirements/schemas/trainingRequirement.schema.js";

/**
 * Extracts catalogue records from the common query response shapes.
 * Supports both paginated and direct array responses.
 */
function getCatalogueItems(query) {
  const data = query?.data;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.items)) return data.data.items;

  return [];
}

/**
 * Normalizes catalogue records for native select controls.
 */
function getOptionDetails(item) {
  return {
    id: item.id ?? item._id ?? "",
    label: item.name ?? item.title ?? item.label ?? item.code ?? "Unnamed item"
  };
}

function Field({ label, hint, error, required, children }) {
  return (
    <div className="min-w-0 space-y-2">
      <label className="text-foreground block text-sm font-medium">
        {label}
        {required && <span className="text-destructive ml-1">*</span>}
      </label>

      {children}

      {hint && !error && (
        <p className="text-muted-foreground text-xs leading-5">{hint}</p>
      )}

      {error && (
        <p className="text-destructive text-xs leading-5" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Section({ title, description, children }) {
  return (
    <section className="space-y-5">
      <div className="space-y-1">
        <h3 className="text-foreground text-sm font-semibold">{title}</h3>
        <p className="text-muted-foreground text-sm leading-6">{description}</p>
      </div>

      {children}
    </section>
  );
}

function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="border-border hover:border-primary/30 hover:bg-muted/20 has-[:focus-visible]:ring-ring/40 flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-primary mt-1 size-4 shrink-0"
      />

      <span className="min-w-0">
        <span className="text-foreground block text-sm font-medium">
          {label}
        </span>
        {description && (
          <span className="text-muted-foreground mt-1 block text-xs leading-5">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}

const inputClassName =
  "w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";

const selectClassName = `${inputClassName} cursor-pointer`;

/**
 * Training requirement creation and editing form.
 *
 * The parent owns API mutations and notifications. This component owns
 * editable form state, client-side validation and payload normalization.
 */
export function TrainingRequirementForm({
  initialRequirement = null,
  competenciesQuery,
  skillsQuery,
  isSubmitting = false,
  onSubmit,
  onCancel
}) {
  const [values, setValues] = useState(() =>
    initialRequirement
      ? toRequirementFormValues(initialRequirement)
      : createEmptyRequirement()
  );
  const [errors, setErrors] = useState({});
  const [keywordInput, setKeywordInput] = useState("");

  const isEditing = Boolean(initialRequirement?.id ?? initialRequirement?._id);

  const competencies = useMemo(
    () =>
      getCatalogueItems({ data: competenciesQuery?.data }).map(
        getOptionDetails
      ),
    [competenciesQuery?.data]
  );

  const skills = useMemo(
    () => getCatalogueItems({ data: skillsQuery?.data }).map(getOptionDetails),
    [skillsQuery?.data]
  );

  function updateField(field, value) {
    setValues((current) => ({ ...current, [field]: value }));

    setErrors((current) => {
      if (!current[field]) return current;

      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function updateArrayItem(field, index, property, value) {
    setValues((current) => ({
      ...current,
      [field]: current[field].map((item, itemIndex) =>
        itemIndex === index ? { ...item, [property]: value } : item
      )
    }));

    setErrors((current) => {
      if (!current[field]) return current;

      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function addCompetency() {
    setValues((current) => ({
      ...current,
      competencies: [
        ...current.competencies,
        {
          competency: "",
          minLevel: 1,
          weight: 1,
          mustHave: false
        }
      ]
    }));
  }

  function removeCompetency(index) {
    setValues((current) => ({
      ...current,
      competencies: current.competencies.filter(
        (_, itemIndex) => itemIndex !== index
      )
    }));
  }

  function addSkill() {
    setValues((current) => ({
      ...current,
      requiredSkills: [
        ...current.requiredSkills,
        { skill: "", mustHave: false }
      ]
    }));
  }

  function removeSkill(index) {
    setValues((current) => ({
      ...current,
      requiredSkills: current.requiredSkills.filter(
        (_, itemIndex) => itemIndex !== index
      )
    }));
  }

  function addCertification() {
    setValues((current) => ({
      ...current,
      requiredCertifications: [
        ...current.requiredCertifications,
        { name: "", mustHave: false }
      ]
    }));
  }

  function removeCertification(index) {
    setValues((current) => ({
      ...current,
      requiredCertifications: current.requiredCertifications.filter(
        (_, itemIndex) => itemIndex !== index
      )
    }));
  }

  function addQualificationKeyword() {
    const keyword = keywordInput.trim();

    if (keyword.length < 2) {
      setErrors((current) => ({
        ...current,
        qualificationKeywords: "Enter at least 2 characters."
      }));
      return;
    }

    if (
      values.qualificationKeywords.some(
        (item) => item.toLowerCase() === keyword.toLowerCase()
      )
    ) {
      setKeywordInput("");
      return;
    }

    updateField("qualificationKeywords", [
      ...values.qualificationKeywords,
      keyword
    ]);
    setKeywordInput("");
  }

  function removeQualificationKeyword(index) {
    updateField(
      "qualificationKeywords",
      values.qualificationKeywords.filter((_, itemIndex) => itemIndex !== index)
    );
  }

  function validateForm() {
    const payload = normalizeRequirementPayload(values);

    const schema = isEditing
      ? updateTrainingRequirementSchema
      : createTrainingRequirementSchema;

    const result = schema.safeParse(payload);

    if (result.success) {
      setErrors({});
      return payload;
    }

    const nextErrors = {};

    for (const issue of result.error.issues) {
      const field = issue.path[0];

      if (field && !nextErrors[field]) {
        nextErrors[field] = issue.message;
      }
    }

    setErrors(nextErrors);
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting) return;

    const payload = validateForm();

    if (!payload) return;

    await onSubmit?.(payload);
  }

  const competencyLoading = competenciesQuery?.isLoading;
  const skillLoading = skillsQuery?.isLoading;

  const catalogueError = competenciesQuery?.isError || skillsQuery?.isError;

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Basic information */}
      <Section
        title="Basic information"
        description="Give this training requirement a clear title and explain what the organisation needs."
      >
        <Field label="Requirement title" required error={errors.title}>
          <input
            type="text"
            value={values.title}
            onChange={(event) => updateField("title", event.target.value)}
            placeholder="e.g. Full-stack JavaScript developer training"
            maxLength={200}
            required
            disabled={isSubmitting}
            className={inputClassName}
          />
          <p className="text-muted-foreground text-right text-xs">
            {values.title.length}/200
          </p>
        </Field>

        <Field
          label="Description"
          hint="Describe the training objectives, expected outcomes and any additional context."
          error={errors.description}
        >
          <textarea
            value={values.description}
            onChange={(event) => updateField("description", event.target.value)}
            placeholder="Describe what the trainer will be expected to teach..."
            rows={4}
            maxLength={3000}
            disabled={isSubmitting}
            className={`${inputClassName} min-h-28 resize-y`}
          />
          <p className="text-muted-foreground text-right text-xs">
            {values.description.length}/3000
          </p>
        </Field>
      </Section>

      <div className="border-border border-t" />

      {/* Competency requirements */}
      <Section
        title="Required competencies"
        description="Choose the competencies a suitable trainer should demonstrate. You can set a minimum proficiency level, importance weight and mandatory criteria."
      >
        {errors.competencies && (
          <p className="text-destructive text-sm" role="alert">
            {errors.competencies}
          </p>
        )}

        {values.competencies.length > 0 && (
          <div className="space-y-4">
            {values.competencies.map((item, index) => (
              <div
                key={`competency-${index}`}
                className="border-border bg-muted/20 space-y-4 rounded-xl border p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-foreground text-sm font-medium">
                    Competency {index + 1}
                  </p>

                  <button
                    type="button"
                    onClick={() => removeCompetency(index)}
                    disabled={isSubmitting}
                    className="text-destructive text-xs font-medium hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>

                <Field label="Competency" required>
                  <select
                    value={item.competency}
                    onChange={(event) =>
                      updateArrayItem(
                        "competencies",
                        index,
                        "competency",
                        event.target.value
                      )
                    }
                    disabled={isSubmitting || competencyLoading}
                    className={selectClassName}
                  >
                    <option value="">
                      {competencyLoading
                        ? "Loading competencies..."
                        : "Select a competency"}
                    </option>
                    {competencies.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Minimum proficiency level">
                    <select
                      value={item.minLevel}
                      onChange={(event) =>
                        updateArrayItem(
                          "competencies",
                          index,
                          "minLevel",
                          Number(event.target.value)
                        )
                      }
                      disabled={isSubmitting}
                      className={selectClassName}
                    >
                      <option value={1}>Level 1 – Beginner</option>
                      <option value={2}>Level 2 – Developing</option>
                      <option value={3}>Level 3 – Proficient</option>
                      <option value={4}>Level 4 – Advanced</option>
                    </select>
                  </Field>

                  <Field
                    label="Importance weight"
                    hint="Higher weights give this competency greater importance during matching."
                  >
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={item.weight}
                      onChange={(event) =>
                        updateArrayItem(
                          "competencies",
                          index,
                          "weight",
                          event.target.value
                        )
                      }
                      disabled={isSubmitting}
                      className={inputClassName}
                    />
                  </Field>
                </div>

                <Toggle
                  checked={item.mustHave}
                  onChange={(value) =>
                    updateArrayItem("competencies", index, "mustHave", value)
                  }
                  label="Mandatory competency"
                  description="A trainer must satisfy this competency to meet the mandatory requirement."
                />
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={addCompetency}
          disabled={isSubmitting || competencyLoading}
          className="border-border text-foreground hover:bg-muted rounded-lg border border-dashed px-4 py-2.5 text-sm font-medium transition disabled:opacity-50"
        >
          + Add competency
        </button>
      </Section>

      <div className="border-border border-t" />

      {/* Skill requirements */}
      <Section
        title="Required skills"
        description="Specify practical skills expected from the trainer. Mark individual skills as mandatory when necessary."
      >
        {errors.requiredSkills && (
          <p className="text-destructive text-sm" role="alert">
            {errors.requiredSkills}
          </p>
        )}

        {values.requiredSkills.length > 0 && (
          <div className="space-y-3">
            {values.requiredSkills.map((item, index) => (
              <div
                key={`skill-${index}`}
                className="border-border space-y-3 rounded-xl border p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-foreground text-sm font-medium">
                    Skill {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeSkill(index)}
                    disabled={isSubmitting}
                    className="text-destructive text-xs font-medium hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>

                <Field label="Skill" required>
                  <select
                    value={item.skill}
                    onChange={(event) =>
                      updateArrayItem(
                        "requiredSkills",
                        index,
                        "skill",
                        event.target.value
                      )
                    }
                    disabled={isSubmitting || skillLoading}
                    className={selectClassName}
                  >
                    <option value="">
                      {skillLoading ? "Loading skills..." : "Select a skill"}
                    </option>
                    {skills.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>

                <Toggle
                  checked={item.mustHave}
                  onChange={(value) =>
                    updateArrayItem("requiredSkills", index, "mustHave", value)
                  }
                  label="Mandatory skill"
                  description="The trainer must possess this skill."
                />
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={addSkill}
          disabled={isSubmitting || skillLoading}
          className="border-border text-foreground hover:bg-muted rounded-lg border border-dashed px-4 py-2.5 text-sm font-medium transition disabled:opacity-50"
        >
          + Add skill
        </button>
      </Section>

      <div className="border-border border-t" />

      {/* Qualifications */}
      <Section
        title="Qualification requirements"
        description="Add qualification keywords such as degree names, specialisations or relevant academic credentials."
      >
        <Field
          label="Qualification keywords"
          hint="Press Enter or use Add keyword to include each qualification."
          error={errors.qualificationKeywords}
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addQualificationKeyword();
                }
              }}
              placeholder="e.g. Computer Science"
              maxLength={200}
              disabled={isSubmitting}
              className={inputClassName}
            />

            <button
              type="button"
              onClick={addQualificationKeyword}
              disabled={isSubmitting || !keywordInput.trim()}
              className="border-border text-foreground hover:bg-muted shrink-0 rounded-lg border px-4 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              Add keyword
            </button>
          </div>
        </Field>

        {values.qualificationKeywords.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {values.qualificationKeywords.map((keyword, index) => (
              <span
                key={`${keyword}-${index}`}
                className="border-border bg-muted text-foreground inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm"
              >
                {keyword}
                <button
                  type="button"
                  onClick={() => removeQualificationKeyword(index)}
                  disabled={isSubmitting}
                  aria-label={`Remove ${keyword}`}
                  className="text-muted-foreground hover:text-destructive font-medium"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <Toggle
          checked={values.qualificationMustHave}
          onChange={(value) => updateField("qualificationMustHave", value)}
          label="Qualification is mandatory"
          description="A trainer must meet the qualification requirement."
        />
      </Section>

      <div className="border-border border-t" />

      {/* Certification requirements */}
      <Section
        title="Required certifications"
        description="Add professional certifications relevant to the training."
      >
        {errors.requiredCertifications && (
          <p className="text-destructive text-sm" role="alert">
            {errors.requiredCertifications}
          </p>
        )}

        {values.requiredCertifications.length > 0 && (
          <div className="space-y-3">
            {values.requiredCertifications.map((item, index) => (
              <div
                key={`certification-${index}`}
                className="border-border space-y-3 rounded-xl border p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-foreground text-sm font-medium">
                    Certification {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeCertification(index)}
                    disabled={isSubmitting}
                    className="text-destructive text-xs font-medium hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>

                <Field label="Certification name" required>
                  <input
                    type="text"
                    value={item.name}
                    onChange={(event) =>
                      updateArrayItem(
                        "requiredCertifications",
                        index,
                        "name",
                        event.target.value
                      )
                    }
                    placeholder="e.g. AWS Certified Solutions Architect"
                    maxLength={200}
                    disabled={isSubmitting}
                    className={inputClassName}
                  />
                </Field>

                <Toggle
                  checked={item.mustHave}
                  onChange={(value) =>
                    updateArrayItem(
                      "requiredCertifications",
                      index,
                      "mustHave",
                      value
                    )
                  }
                  label="Mandatory certification"
                  description="The trainer must hold this certification."
                />
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={addCertification}
          disabled={isSubmitting}
          className="border-border text-foreground hover:bg-muted rounded-lg border border-dashed px-4 py-2.5 text-sm font-medium transition disabled:opacity-50"
        >
          + Add certification
        </button>
      </Section>

      <div className="border-border border-t" />

      {/* Experience requirements */}
      <Section
        title="Experience requirements"
        description="Set the minimum professional and teaching experience expected from a trainer."
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field
            label="Minimum professional experience"
            hint="Enter the minimum number of years of relevant work experience."
            error={errors.minimumExperienceYears}
          >
            <div className="relative">
              <input
                type="number"
                min="0"
                max="70"
                step="0.5"
                value={values.minimumExperienceYears}
                onChange={(event) =>
                  updateField("minimumExperienceYears", event.target.value)
                }
                disabled={isSubmitting}
                className={`${inputClassName} pr-16`}
              />
              <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs">
                Years
              </span>
            </div>
          </Field>

          <Field
            label="Minimum teaching experience"
            hint="Enter the minimum number of years of teaching or training experience."
            error={errors.minimumTeachingYears}
          >
            <div className="relative">
              <input
                type="number"
                min="0"
                max="70"
                step="0.5"
                value={values.minimumTeachingYears}
                onChange={(event) =>
                  updateField("minimumTeachingYears", event.target.value)
                }
                disabled={isSubmitting}
                className={`${inputClassName} pr-16`}
              />
              <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs">
                Years
              </span>
            </div>
          </Field>
        </div>
      </Section>

      <div className="border-border border-t" />

      {/* Requirement lifecycle */}
      <Section
        title="Requirement status"
        description="Choose whether this requirement should remain a draft, become available for matching, or be cancelled."
      >
        <Field label="Initial status">
          <select
            value={values.status}
            onChange={(event) => updateField("status", event.target.value)}
            disabled={isSubmitting}
            className={selectClassName}
          >
            <option value="draft">Draft</option>
            <option value="ready">Ready for matching</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </Field>
      </Section>

      {catalogueError && (
        <div
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-3 text-sm"
          role="alert"
        >
          One or more catalogues could not be loaded. Refresh the page or try
          again before selecting those criteria.
        </div>
      )}

      {/* Form actions */}
      <div className="border-border flex flex-col-reverse items-stretch gap-3 border-t pt-5 sm:flex-row sm:justify-end">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="border-border text-foreground hover:bg-muted focus-visible:ring-ring min-h-11 w-full rounded-xl border px-5 py-2.5 text-sm font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 sm:w-auto"
          >
            Cancel
          </button>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Save changes"
              : "Create requirement"}
        </button>
      </div>
    </form>
  );
}

export default TrainingRequirementForm;
