import { NavigationContext } from "../navigationContext.js";
import { useWorkspaceNavigation } from "../hooks/useWorkspaceNavigation.js";
import { useNavigationBadgeData } from "../hooks/useNavigationBadgeData.js";
import { WorkspaceSearchController } from "./WorkspaceSearchController.jsx";

export function WorkspaceNavigationProvider({ children }) {
  const access = useWorkspaceNavigation();
  const badges = useNavigationBadgeData(access);
  return (
    <NavigationContext.Provider value={{ ...access, badges }}>
      {children}
      {access.authenticated && <WorkspaceSearchController access={access} />}
    </NavigationContext.Provider>
  );
}
