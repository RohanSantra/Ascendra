import { Link } from "react-router";
import { ArrowRight, Building2, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/Button.jsx";

const paths = [
  {
    id: "individual",
    anchor: "journey",
    icon: GraduationCap,
    title: "I'm an individual",
    action: "Join an organisation",
    description:
      "Join a team as a learner or trainer. Your courses, professional profile and achievements stay connected to your personal account.",
    preparation:
      "Before requesting membership, add your resume and qualification certificate. Trainers also complete an eligibility review."
  },
  {
    id: "organization",
    anchor: "organizations",
    icon: Building2,
    title: "I represent an organisation",
    action: "Set up a workspace",
    description:
      "Apply to create a workspace for your organisation. Once approved, invite your people, assign trainers and manage learning.",
    preparation:
      "Have your organisation details ready. Supporting documents are optional. You can follow the platform team's review in My journey."
  }
];

export function PublicEntryPaths({ register = false, preferred, routeState }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 md:gap-6">
      {paths.map(
        ({
          id,
          anchor,
          icon: Icon,
          title,
          action,
          description,
          preparation
        }) => (
          <section
            id={anchor}
            key={id}
            aria-label={title}
            className={`entry-path bg-card flex min-w-0 scroll-mt-24 flex-col rounded-2xl border p-6 sm:p-8 ${preferred === id ? "border-secondary" : "border-border"}`}
          >
            <span
              className={`mb-5 grid size-12 place-items-center rounded-xl ${id === "individual" ? "bg-primary/10 text-primary" : "bg-secondary/10 text-secondary"}`}
            >
              <Icon size={24} aria-hidden="true" />
            </span>
            <div className="flex flex-1 flex-col">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                {title}
              </h2>
              <p className="text-muted-foreground mt-2 max-w-[50ch] text-sm leading-6">
                {description}
              </p>
              {register && (
                <details className="mt-4 text-sm">
                  <summary className="text-secondary cursor-pointer py-2 font-semibold">
                    What you’ll need
                  </summary>
                  <p className="text-muted-foreground max-w-prose pb-2 leading-6">
                    {preparation}
                  </p>
                </details>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-6">
                <Button asChild variant={register ? "primary" : "outline"}>
                  <Link
                    to={`${register ? "/register" : "/get-started"}?path=${id}`}
                    state={routeState}
                  >
                    {register ? "Create an account" : action}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </Button>
                {register && (
                  <Link
                    className="text-secondary inline-flex min-h-11 items-center rounded text-sm font-semibold hover:underline"
                    to={`/sign-in?path=${id}`}
                    state={routeState}
                  >
                    Sign in
                  </Link>
                )}
              </div>
            </div>
          </section>
        )
      )}
    </div>
  );
}
