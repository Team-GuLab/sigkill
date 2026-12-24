import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      toastOptions={{
        className: "shadow-soft! px-5! text-sm! font-medium! gap-2.5!",
      }}
      icons={{
        success: <CircleCheckIcon className="text-success size-5" />,
        info: <InfoIcon className="text-primary size-5" />,
        warning: <TriangleAlertIcon className="text-warning size-5" />,
        error: <OctagonXIcon className="text-destructive size-5" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "transparent",
          "--border-radius": "999px",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
