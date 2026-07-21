import { NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SyncIndicator } from "@/ui/components/SyncIndicator";
import { screenVariants, reducedScreenVariants } from "@/ui/motion";
import type { SyncStatus } from "@/ui/components/SyncIndicator";

interface AuthLayoutProps {
  syncStatus?: SyncStatus;
  pendingCount?: number;
}

const NAV_ITEMS = [
  { to: "/", label: "Paseos", end: true },
  { to: "/clientes", label: "Clientes", end: false },
  { to: "/balance", label: "Balance", end: false },
  { to: "/ajustes", label: "Ajustes", end: false },
];

function navItemClass({ isActive }: { isActive: boolean }): string {
  const base =
    "relative flex flex-1 flex-col items-center justify-center gap-0.5 " +
    "min-h-11 pt-1 text-[13px] font-medium transition-colors " +
    "before:absolute before:inset-x-6 before:top-0 before:h-0.5 " +
    "before:rounded-full before:transition-colors";
  const state = isActive
    ? "text-ink font-semibold before:bg-primary"
    : "text-muted hover:text-ink before:bg-transparent";
  return `${base} ${state}`;
}

export function AuthLayout({ syncStatus = "sincronizado", pendingCount }: AuthLayoutProps) {
  const location = useLocation();
  const reduce = useReducedMotion();
  const variants = reduce ? reducedScreenVariants : screenVariants;
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header
        className="sticky top-0 z-10 flex h-11 items-center justify-end
          border-b border-hairline bg-canvas px-4"
      >
        <SyncIndicator status={syncStatus} {...(pendingCount !== undefined && { pendingCount })} />
      </header>

      <main className="flex-1 overflow-y-auto pb-14">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            variants={variants}
            initial="initial"
            animate="enter"
            exit="exit"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex h-14 border-t
          border-hairline bg-canvas"
        aria-label="Navegación principal"
      >
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={navItemClass}>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
