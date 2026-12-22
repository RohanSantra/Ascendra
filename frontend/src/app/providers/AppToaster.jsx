import { Toaster } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Info,
  LoaderCircle,
  X
} from "@/components/ui/icons.jsx";
import { useThemeStore } from "@/stores/theme.store.js";
import "./app-toaster.css";

const icons = {
  success: <CheckCircle2 size={18} aria-hidden="true" />,
  info: <Info size={18} aria-hidden="true" />,
  warning: <AlertTriangle size={18} aria-hidden="true" />,
  error: <CircleAlert size={18} aria-hidden="true" />,
  loading: (
    <LoaderCircle
      size={18}
      className="animate-spin motion-reduce:animate-none"
      aria-hidden="true"
    />
  ),
  close: <X size={16} aria-hidden="true" />
};

export function AppToaster() {
  const theme = useThemeStore((state) => state.theme);

  return (
    <Toaster
      className="ascendra-toaster"
      theme={theme}
      containerAriaLabel="Notifications"
      closeButton
      position="top-right"
      gap={10}
      visibleToasts={3}
      offset={20}
      mobileOffset={{
        top: "max(0.75rem, env(safe-area-inset-top))",
        right: "max(0.75rem, env(safe-area-inset-right))",
        left: "max(0.75rem, env(safe-area-inset-left))"
      }}
      icons={icons}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: "Dismiss notification"
      }}
      style={{ "--width": "23rem" }}
    />
  );
}
