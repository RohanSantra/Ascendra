import { Link } from "react-router";
import { useEffect, useState } from "react";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/Button.jsx";
import { getDemoConfiguration } from "@/features/demo/api/demo.api.js";

export function DemoEntryLink({ entryPoint, compact = false, className = "" }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let active = true;
    getDemoConfiguration()
      .then((configuration) => {
        if (active) {
          setVisible(
            Boolean(
              configuration?.enabled && configuration.entryPoints?.[entryPoint]
            )
          );
        }
      })
      .catch(() => {
        if (active) setVisible(false);
      });
    return () => {
      active = false;
    };
  }, [entryPoint]);
  if (!visible) return null;

  return (
    <Button
      asChild
      variant={compact ? "ghost" : "outline"}
      size={compact ? "sm" : "md"}
      className={`${compact ? "shrink-0" : "w-full sm:w-auto"} ${className}`}
    >
      <Link to="/demo" aria-label="Explore demo">
        <Compass size={16} aria-hidden="true" />
        {compact ? (
          <>
            <span className="hidden min-[420px]:inline">Explore demo</span>
            <span className="min-[420px]:hidden">Demo</span>
          </>
        ) : (
          "Explore demo"
        )}
      </Link>
    </Button>
  );
}
