type Props = {
  kind: "info" | "warning" | "error";
  message: string;
  action?: { label: string; onClick: () => void };
};

const styles: Record<Props["kind"], string> = {
  info: "border-violet-300 bg-violet-50 text-violet-900 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-100",
  warning:
    "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200",
  error:
    "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
};

export function StatusBanner({ kind, message, action }: Props) {
  return (
    <div
      role={kind === "info" ? "status" : "alert"}
      className={`flex items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-sm ${styles[kind]}`}
    >
      <span>{message}</span>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="shrink-0 rounded-full border border-current px-3 py-1 font-medium hover:opacity-80 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
