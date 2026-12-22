export function notificationDestination(notification) {
  const path = notification?.metadata?.path;
  if (
    typeof path === "string" &&
    /^\/(?:workspace|learn)(?:\/|\?|$)/.test(path) &&
    !path.includes("\\") &&
    !path.includes("//")
  )
    return path;
  if (notification?.resource?.type === "announcement")
    return "/workspace/announcements";
  return null;
}
