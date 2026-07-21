import { NavLink, Outlet } from "react-router-dom";
import { SyncIndicator } from "@/ui/components/SyncIndicator";
import type { SyncStatus } from "@/ui/components/SyncIndicator";
import "./AuthLayout.css";

interface AuthLayoutProps {
  syncStatus?: SyncStatus;
  pendingCount?: number;
}

export function AuthLayout({ syncStatus = "sincronizado", pendingCount }: AuthLayoutProps) {
  return (
    <div className="auth-layout">
      <header className="auth-layout__header">
        <SyncIndicator status={syncStatus} {...(pendingCount !== undefined && { pendingCount })} />
      </header>

      <main className="auth-layout__main">
        <Outlet />
      </main>

      <nav className="auth-layout__bottom-nav" aria-label="Navegación principal">
        <NavLink to="/" end className="bottom-nav__item">
          Paseos
        </NavLink>
        <NavLink to="/clientes" className="bottom-nav__item">
          Clientes
        </NavLink>
        <NavLink to="/balance" className="bottom-nav__item">
          Balance
        </NavLink>
        <NavLink to="/ajustes" className="bottom-nav__item">
          Ajustes
        </NavLink>
      </nav>
    </div>
  );
}
