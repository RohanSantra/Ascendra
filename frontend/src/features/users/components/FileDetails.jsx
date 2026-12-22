import { PanelDisclosure } from "@/components/shared/PanelDisclosure.jsx";

/** Secondary file metadata stays available without taking space from the viewer. */
export function FileDetails({ file }) {
  const rows = [
    ["File name", file.originalName || file.title],
    ["Format", file.mimeType || "Not recorded"],
    [
      "Size",
      Number.isFinite(file.size)
        ? file.size < 1024
          ? `${file.size} bytes`
          : file.size < 1024 * 1024
            ? `${(file.size / 1024).toFixed(1)} KB`
            : `${(file.size / 1024 / 1024).toFixed(2)} MB`
        : "Not recorded"
    ],
    [
      "Access expires",
      file.expiresAt && !Number.isNaN(new Date(file.expiresAt).getTime())
        ? new Date(file.expiresAt).toLocaleString()
        : "Not recorded"
    ]
  ];
  return (
    <PanelDisclosure title="File details">
      <dl className="grid gap-5 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="text-foreground mt-1 text-sm break-words">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground mt-5 text-xs leading-5">
        Use Refresh access if the private link expires or the file stops
        loading.
      </p>
    </PanelDisclosure>
  );
}
