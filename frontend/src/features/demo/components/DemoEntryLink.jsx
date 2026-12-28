import { Link } from "react-router";
import { useEffect, useState } from "react";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/Button.jsx";
import { getDemoConfiguration } from "@/features/demo/api/demo.api.js";

export function DemoEntryLink({ entryPoint, compact = false }) {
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
      size={compact ? "sm" : "default"}
      className={compact ? "shrink-0" : "w-full sm:w-auto"}
    >
      <Link to="/demo">
        <Compass size={16} aria-hidden="true" />
        Explore demo
      </Link>
    </Button>
  );
}
