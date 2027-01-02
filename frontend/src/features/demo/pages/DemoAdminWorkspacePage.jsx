import { Link } from "react-router";
import { ArrowRight, Compass, Eye, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { useAuthStore } from "@/stores/auth.store.js";

export function DemoAdminWorkspacePage() {
  const user = useAuthStore((state) => state.user);
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <p className="text-primary text-xs font-semibold tracking-wider uppercase">
          Platform administrator preview
        </p>
        <h1 className="text-foreground mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          Explore the platform workspace
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
          This dedicated demo identity shows the platform administrator
          workspace boundary without access to operational user records, support
          cases or platform controls.
        </p>
      </div>
      <Card className="border-primary/20 bg-primary/5 p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-2xl">
            <ShieldCheck size={23} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <BadgeLine />
            <h2 className="text-foreground mt-2 text-lg font-semibold">
              Platform workspace boundary
            </h2>
            <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
              This seeded identity has no platform permissions and cannot
              administer real platform resources. Switch to an organization
              administrator, trainer, or learner to explore writable sample
              workflows.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Button asChild>
                <Link to="/demo">
                  <Compass size={16} aria-hidden="true" />
                  Switch demo account
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/">
                  <Eye size={16} aria-hidden="true" />
                  Return to Ascendra
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </Card>
      <Card className="p-5">
        <h2 className="text-foreground text-sm font-semibold">Demo identity</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          {user?.firstName} {user?.lastName}
        </p>
        <p className="text-muted-foreground mt-1 text-sm">{user?.email}</p>
      </Card>
    </div>
  );
}

function BadgeLine() {
  return (
    <span className="border-primary/20 bg-background/70 text-primary inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold">
      <ShieldCheck size={13} aria-hidden="true" />
      No platform permissions
    </span>
  );
}
