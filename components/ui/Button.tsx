import Link from "next/link";
import type { ComponentProps } from "react";
import { cx } from "@/lib/ui/meta";

/** Reonic's buttons: pills, ink primary with cream text, white secondary on a hairline ring. */
type Variant = "primary" | "secondary" | "ghost";
type Size = "xs" | "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-cream hover:bg-zinc-800",
  secondary: "bg-white text-ink shadow-sm ring-1 ring-zinc-200 hover:bg-zinc-50 hover:ring-zinc-300",
  ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-ink",
};

const SIZES: Record<Size, string> = {
  xs: "h-7 gap-1.5 px-2.5 text-xs [&_svg]:size-3.5",
  sm: "h-8 gap-1.5 px-3.5 text-[13px] [&_svg]:size-4",
  md: "h-10 gap-2 px-5 text-sm [&_svg]:size-4",
};

type StyleProps = { variant?: Variant; size?: Size };

export function buttonClass({ variant = "primary", size = "md" }: StyleProps = {}, className?: string) {
  return cx(
    "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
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
