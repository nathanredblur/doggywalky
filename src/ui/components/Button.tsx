import { motion, useReducedMotion } from "motion/react";
import type { HTMLMotionProps } from "motion/react";
import type { ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "danger";

interface ButtonProps extends HTMLMotionProps<"button"> {
  variant?: ButtonVariant;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  danger: "btn-danger",
};

/**
 * Primary/secondary CTA button per DESIGN.md (Rausch fill or ink-outlined).
 * Handles default, hover, active, disabled and loading states, plus a subtle
 * tap-scale microinteraction (disabled when the user prefers reduced motion).
 */
export function Button({
  variant = "primary",
  loading = false,
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  const reduce = useReducedMotion();
  const classes = [VARIANT_CLASS[variant], className].filter(Boolean).join(" ");
  return (
    <motion.button
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...(reduce ? {} : { whileTap: { scale: 0.97 } })}
      {...rest}
    >
      {loading ? "…" : children}
    </motion.button>
  );
}
