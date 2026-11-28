import Link from "next/link";
import type { ComponentProps } from "react";
import { cx } from "@/lib/ui/meta";

type Variant = "primary" | "secondary" | "ghost";
type Size = "xs" | "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-zinc-700",
  secondary: "border border-zinc-200 bg-white text-ink hover:border-zinc-300 hover:bg-zinc-50",
  ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-ink",
};

const SIZES: Record<Size, string> = {
  xs: "h-7 gap-1.5 rounded-md px-2.5 text-xs [&_svg]:size-3.5",
  sm: "h-8 gap-1.5 rounded-lg px-3 text-[13px] [&_svg]:size-4",
  md: "h-10 gap-2 rounded-[10px] px-4 text-sm [&_svg]:size-4",
};

type StyleProps = { variant?: Variant; size?: Size };

export function buttonClass({ variant = "primary", size = "md" }: StyleProps = {}, className?: string) {
  return cx(
    "inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Button({ variant, size, className, ...rest }: ComponentProps<"button"> & StyleProps) {
  return <button type="button" className={buttonClass({ variant, size }, className)} {...rest} />;
}

export function ButtonLink({ variant, size, className, ...rest }: ComponentProps<typeof Link> & StyleProps) {
  return <Link className={buttonClass({ variant, size }, className)} {...rest} />;
}
