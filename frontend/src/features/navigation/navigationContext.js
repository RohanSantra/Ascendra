import { createContext, useContext } from "react";
export const NavigationContext = createContext(null);
export const useNavigationData = () => useContext(NavigationContext);
