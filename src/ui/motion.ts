import type { Variants } from "motion/react";

// Shared, tasteful motion tokens for the app. DESIGN.md favours calm, human
// motion — short durations, gentle easing, small offsets. All consumers must
// gate these behind useReducedMotion() so the reduced-motion path renders
// content with no movement.

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

// Route/screen transition: quick opacity + tiny slide.
export const screenVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  enter: { opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.15, ease: EASE_OUT } },
};

// List item entrance: small fade + rise, staggered by the parent.
export const listItemVariants: Variants = {
  initial: { opacity: 0, y: 6 },
  enter: { opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } },
};

export const listStagger = 0.04;

// Reduced-motion equivalents: opacity-only, effectively instant, no offset.
export const reducedScreenVariants: Variants = {
  initial: { opacity: 1 },
  enter: { opacity: 1 },
  exit: { opacity: 1 },
};

export const reducedListItemVariants: Variants = {
  initial: { opacity: 1 },
  enter: { opacity: 1 },
};
