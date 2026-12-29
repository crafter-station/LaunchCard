import { Toaster as Sonner, type ToasterProps } from "sonner";

const icons = {
  success: <span className="icon-[lucide--circle-check] size-4" />,
  error: <span className="icon-[lucide--octagon-x] size-4" />,
  loading: (
    <span className="icon-[lucide--loader-circle] size-4 animate-spin" />
  ),
};

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      icons={icons}
      toastOptions={{
        style: {
          background: "var(--popover)",
          color: "var(--popover-foreground)",
          borderColor: "var(--border)",
        },
      }}
      {...props}
    />
  );
}
