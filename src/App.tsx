import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthLayout } from "@/ui/layout/AuthLayout";
import { PaseosScreen } from "@/ui/PaseosScreen";
import { ClientesScreen } from "@/ui/ClientesScreen";
import { ClienteDetailScreen } from "@/ui/ClienteDetailScreen";
import { AgregarHorasScreen } from "@/ui/AgregarHorasScreen";
import { BalanceScreen } from "@/ui/BalanceScreen";
import { AjustesScreen } from "@/ui/AjustesScreen";
import { ClientePublicoScreen } from "@/ui/ClientePublicoScreen";
import { LoginScreen } from "@/ui/LoginScreen";

function handleSignIn() {
  // Production: wire up auth.signIn + ensureFolder + ensureWorkspace, then navigate to /
  // This thin shell keeps LoginScreen testable without the real Google SDK.
  console.warn("signIn not wired in this build");
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public route — no auth or AppState required */}
        <Route path="/cliente/:fileId" element={<ClientePublicoScreen />} />

        {/* Login */}
        <Route path="/login" element={<LoginScreen onSignIn={handleSignIn} />} />

        {/* Authenticated layout with bottom nav */}
        <Route element={<AuthLayout />}>
          <Route index element={<PaseosScreen />} />
          <Route path="/clientes" element={<ClientesScreen />} />
          <Route path="/clientes/:id" element={<ClienteDetailScreen />} />
          <Route path="/clientes/:id/agregar-horas" element={<AgregarHorasScreen />} />
          <Route path="/balance" element={<BalanceScreen />} />
          <Route path="/ajustes" element={<AjustesScreen onSignOut={() => console.warn("signOut not wired in this build")} />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
