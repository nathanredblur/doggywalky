import type { ComponentType, SVGProps } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SyncIndicator } from "@/ui/components/SyncIndicator";
import { PawIcon, ClientesIcon, BalanceIcon, AjustesIcon } from "@/ui/components/NavIcons";
import { screenVariants, reducedScreenVariants } from "@/ui/motion";
import type { SyncStatus } from "@/ui/components/SyncIndicator";

interface AuthLayoutProps {
  syncStatus?: SyncStatus;
  pendingCount?: number;
}

interface NavItem {
  to: string;
  label: string;
  end: boolean;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Paseos", end: true, Icon: PawIcon },
  { to: "/clientes", label: "Clientes", end: false, Icon: ClientesIcon },
  { to: "/balance", label: "Balance", end: false, Icon: BalanceIcon },
  { to: "/ajustes", label: "Ajustes", end: false, Icon: AjustesIcon },
];

function navItemClass({ isActive }: { isActive: boolean }): string {
  const base =
    "flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl py-1.5 " +
    "text-[11px] font-medium transition-colors";
  const state = isActive
    ? "bg-primary/10 text-primary"
    : "text-muted hover:text-ink";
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

      <main className="flex-1 overflow-y-auto pb-28">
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

      {/* Floating iOS-style pill, inset from the edges and above the home bar. */}
      <nav
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center
          px-4 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]"
        aria-label="Navegación principal"
      >
        <div
          className="pointer-events-auto flex w-full max-w-md items-stretch gap-1 rounded-[28px]
            border border-hairline bg-canvas/90 px-2 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.12)]
            backdrop-blur"
        >
          {NAV_ITEMS.map(({ to, label, end, Icon }) => (
            <NavLink key={to} to={to} end={end} className={navItemClass}>
              <Icon width={22} height={22} />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
