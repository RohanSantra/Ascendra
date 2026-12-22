/** Return only known internal destinations, preserving intended query and hash context. */
export function getSafeAuthDestination(destination) {
  const raw =
    typeof destination === "string" ? destination : destination?.pathname;
  if (
    typeof raw !== "string" ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.includes("\\") ||
    Array.from(raw).some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127
    ) ||
    raw.split("/").some((part) => ["..", "."].includes(part))
  )
    return null;
  let location;
  try {
    location = new URL(raw, "https://ascendra.invalid");
  } catch {
    return null;
  }
  if (location.origin !== "https://ascendra.invalid") return null;
  const pathname = location.pathname;
  if (!(
    pathname === "/workspace" ||
    pathname.startsWith("/workspace/") ||
    pathname === "/learn" ||
    pathname.startsWith("/learn/") ||
    pathname === "/get-started" ||
    pathname === "/accept-invitation"
  ))
    return null;
  const search =
    typeof destination === "object" &&
    typeof destination?.search === "string" &&
    destination.search.startsWith("?")
      ? destination.search
      : location.search;
  const hash =
    typeof destination === "object" &&
    typeof destination?.hash === "string" &&
    destination.hash.startsWith("#")
      ? destination.hash
      : location.hash;
  return { pathname, search, hash };
}
