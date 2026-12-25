import { useState } from "react";
import { Building2 } from "@/components/ui/icons.jsx";
import { cn } from "@/lib/utils/cn.js";

export function OrganizationLogo({
  logo,
  name = "Organization",
  sizeClassName = "size-11",
  className
}) {
  const [failedUrl, setFailedUrl] = useState(null);
  const url = logo?.url;
  const failed = failedUrl === url;

  return (
    <span
      className={cn(
        "bg-primary/10 text-primary grid shrink-0 place-items-center overflow-hidden rounded-xl",
        sizeClassName,
        className
      )}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={`${name} logo`}
          className="size-full object-contain p-1"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <Building2
          className="size-5"
          aria-label={name ? undefined : "Organization"}
          aria-hidden={Boolean(name)}
        />
      )}
    </span>
  );
}
