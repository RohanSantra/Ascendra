import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Moon,
  Sun,
  Monitor,
  Check,
  ChevronDown
} from "@/components/ui/icons.jsx";
import { useThemeStore } from "@/stores/theme.store.js";
import { Button } from "@/components/ui/Button.jsx";

const choices = [
  {
    value: "light",
    label: "Light",
    description: "A bright workspace",
    icon: Sun
  },
  { value: "dark", label: "Dark", description: "Easy on the eyes", icon: Moon },
  {
    value: "system",
    label: "System",
    description: "Match your device",
    icon: Monitor
  }
];

export function ThemeToggle() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const Icon = choices.find((item) => item.value === theme)?.icon ?? Monitor;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground hover:text-foreground size-10 min-h-10 gap-1.5 rounded-xl p-0 sm:size-auto sm:min-h-10 sm:px-2.5"
          aria-label={`Theme preference: ${theme}`}
          title="Appearance"
        >
          <Icon size={17} aria-hidden="true" />
          <span className="hidden text-xs capitalize 2xl:inline">{theme}</span>
          <ChevronDown
            size={12}
            className="hidden 2xl:block"
            aria-hidden="true"
          />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="border-border bg-popover text-popover-foreground z-50 min-w-56 rounded-2xl border p-2 shadow-lg outline-none"
        >
          <DropdownMenu.Label className="text-muted-foreground px-3 py-2 text-xs font-semibold tracking-wider uppercase">
            Appearance
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={theme} onValueChange={setTheme}>
            {choices.map(({ value, label, description, icon: ChoiceIcon }) => (
              <DropdownMenu.RadioItem
                key={value}
                value={value}
                className="data-[highlighted]:bg-accent data-[state=checked]:text-primary flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-3 outline-none"
              >
                <ChoiceIcon size={17} aria-hidden="true" />
                <span className="flex-1">
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="text-muted-foreground mt-0.5 block text-xs">
                    {description}
                  </span>
                </span>
                <DropdownMenu.ItemIndicator>
                  <Check size={15} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
