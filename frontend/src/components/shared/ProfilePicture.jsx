import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth.store.js";
import { apiClient } from "@/lib/api/apiClient.js";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";
import { DirectUploadField } from "./DirectUploadField.jsx";
import { cn } from "@/lib/utils/cn.js";

export function ProfileAvatar({ className }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const user = useAuthStore((state) => state.user);
  const userId = user?.id || user?._id;
  const query = useQuery({
    queryKey: ["profile-image", userId],
    enabled: Boolean(userId),
    queryFn: async () =>
      (await apiClient.get("/users/me/professional-profile/profile-image")).data
        .data,
    staleTime: 240000,
    refetchInterval: 240000,
    retry: false
  });
  const initials =
    [user?.firstName, user?.lastName]
      .filter(Boolean)
      .map((part) => part[0])
      .join("") || "U";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "border-primary/15 bg-primary/10 text-primary grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border text-xs font-semibold",
        className
      )}
    >
      {query.data?.url && query.data.url !== failedUrl ? (
        <img
          key={query.data.url}
          src={query.data.url}
          alt=""
          className="size-full object-cover"
          onError={() => setFailedUrl(query.data.url)}
        />
      ) : (
        initials
      )}
    </span>
  );
}

export function ProfilePictureSettings() {
  const client = useQueryClient();
  return (
    <div className="flex flex-wrap items-start gap-4">
      <ProfileAvatar className="size-16 text-xl" />
      <div className="min-w-0 space-y-2">
        <h2 className="font-semibold">Profile picture</h2>
        <p className="text-muted-foreground text-sm">
          JPG, PNG or WebP, up to 5 MB.
        </p>
        <DirectUploadField
          label="Upload profile picture"
          multiple={false}
          accept=".jpg,.jpeg,.png,.webp"
          maxBytes={5 * 1024 * 1024}
          createTask={(file) =>
            createDirectUploadTask({
              file,
              includeResourceType: false,
              initiatePath:
                "/users/me/professional-profile/profile-image/upload/initiate",
              confirmPath:
                "/users/me/professional-profile/profile-image/upload/confirm"
            })
          }
          onComplete={() =>
            Promise.all([
              client.invalidateQueries({ queryKey: ["profile-image"] }),
              client.invalidateQueries({ queryKey: ["users", "current"] })
            ])
          }
        />
      </div>
    </div>
  );
}
