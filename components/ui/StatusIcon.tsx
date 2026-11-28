import type { ItemStatus } from "@/lib/types";
import { STATUS_META, cx } from "@/lib/ui/meta";

export function StatusIcon({ status, className }: { status: ItemStatus; className?: string }) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return <Icon role="img" aria-label={meta.label} strokeWidth={1.75} className={cx("size-4 shrink-0", meta.text, className)} />;
}
