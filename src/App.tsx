import { useState, useEffect, useRef, useCallback } from "react";
import { BrowserRouter, Routes, Route, useNavigate } from "react-router-dom";
import { AuthLayout } from "@/ui/layout/AuthLayout";
import { PaseosScreen } from "@/ui/PaseosScreen";
import { ClientesScreen } from "@/ui/ClientesScreen";
import { ClienteDetailScreen } from "@/ui/ClienteDetailScreen";
import { ClienteEditarScreen } from "@/ui/ClienteEditarScreen";
import { AgregarHorasScreen } from "@/ui/AgregarHorasScreen";
import { BalanceScreen } from "@/ui/BalanceScreen";
import { AjustesScreen, TOPE_STORAGE_KEY } from "@/ui/AjustesScreen";
import { ClientePublicoScreen } from "@/ui/ClientePublicoScreen";
import { LoginScreen } from "@/ui/LoginScreen";
import { AppStateProvider } from "@/app/AppState";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { createAuth, gisTokenClient } from "@/google/auth";
import { makeDriveShare } from "@/google/driveShare";
import { makeSheet } from "@/google/sheetsClient";
import { createSync } from "@/sync/sync";
import { construirSnapshot, saldoCliente } from "@/domain/saldo";
import { saldoInicialVigente, mesDe } from "@/domain/cierre";
import { SCOPES } from "@/config";
import type { SyncStatus } from "@/ui/components/SyncIndicator";
import type { Auth } from "@/google/auth";
import type { DriveShare } from "@/google/driveShare";
import type { Sync } from "@/sync/sync";
import type { Outbox as OutboxType } from "@/store/outbox";

// Non-sensitive hint that the user signed in before. Never stores the token —
// only signals that a silent re-auth is worth attempting on load.
const SIGNED_IN_KEY = "dogwalks:signed_in";

// ── Read persisted tope from localStorage (minutes → hours) ──────────────────

function readTopeHoras(): number {
  const raw = localStorage.getItem(TOPE_STORAGE_KEY);
  if (raw !== null) {
    const minutes = parseInt(raw, 10);
    if (!isNaN(minutes) && minutes > 0) return minutes / 60;
  }
  return 1; // default: 1 hour
}

// ── Singleton infrastructure (created once, lives for the app lifetime) ───────

interface AppSingletons {
  store: LocalStore;
  outbox: OutboxType;
  auth: Auth;
  drive: DriveShare;
  sync: Sync;
}

let singletonsCache: AppSingletons | null = null;

async function initSingletons(): Promise<AppSingletons> {
  if (singletonsCache !== null) return singletonsCache;

  const clientId = import.meta.env["VITE_GOOGLE_CLIENT_ID"] as string;
  const auth = createAuth(gisTokenClient(clientId, SCOPES));
  const drive = makeDriveShare(auth);
  const sheets = makeSheet(auth);

  const store = new LocalStore();
  await store.open();

  const outbox = new Outbox();
  await outbox.open();

  const sync = createSync({
    sheets,
    drive,
    outbox,
    local: store,
    now: () => new Date(),
    dispositivo: navigator.userAgent.slice(0, 64),
  });

  singletonsCache = { store, outbox, auth, drive, sync };
  return singletonsCache;
}

// ── useSyncStatus — derives SyncStatus from outbox + network ─────────────────

interface SyncState {
  status: SyncStatus;
  pendingCount: number;
}

function useSyncStatus(outbox: OutboxType, lastSyncError: boolean): SyncState {
  const [pendingCount, setPendingCount] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine);

  // Poll outbox.pending() every 2 s to get a reactive count.
  // Outbox has no push subscription; polling is cheap (single IDB read).
  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;

    async function tick() {
      const ops = await outbox.pending();
      setPendingCount(ops.length);
      timerId = setTimeout(() => void tick(), 2000);
    }

    void tick();
    return () => {
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [outbox]);

  // Track online/offline transitions.
  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  let status: SyncStatus;
  if (lastSyncError) {
    status = "error";
  } else if (!online) {
    status = "sin_conexion";
  } else if (pendingCount > 0) {
    status = "pendiente";
  } else {
    status = "sincronizado";
  }

  return { status, pendingCount };
}

// ── AuthenticatedShell — mounts AppStateProvider and the authenticated routes

interface AuthenticatedShellProps {
  singletons: AppSingletons;
  folderId: string;
  onSignOut: () => void;
}

function AuthenticatedShell({ singletons, folderId, onSignOut }: AuthenticatedShellProps) {
  const { store, outbox, sync, auth, drive } = singletons;
  const [lastSyncError, setLastSyncError] = useState(false);
  const { status, pendingCount } = useSyncStatus(outbox, lastSyncError);

  // Read tope from localStorage on mount; refresh when another tab writes it.
  const [topeHoras, setTopeHoras] = useState(readTopeHoras);

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === TOPE_STORAGE_KEY) setTopeHoras(readTopeHoras());
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleShare = useCallback(
    async (clienteId: string): Promise<string> => {
      const nowIso = new Date().toISOString();
      const mes = mesDe(nowIso);
      const [cliente, saldosIniciales, movimientosMes, mascotas] = await Promise.all([
        store.getCliente(clienteId),
        store.getSaldosIniciales(),
        store.getMovimientosPorMes(mes),
        store.getMascotas(),
      ]);
      if (!cliente) throw new Error(`Cliente ${clienteId} no encontrado`);

      const saldoBase = saldoInicialVigente(clienteId, saldosIniciales, movimientosMes, mes);
      const saldoFinal = saldoCliente(
        saldoBase,
        movimientosMes.filter((m) => m.clienteId === clienteId),
      );
      const snapshot = construirSnapshot(cliente, saldoFinal, movimientosMes, nowIso, mascotas);

      await drive.upsertClientSnapshot(clienteId, folderId, snapshot);
      // Register so future pushPending refreshes this snapshot automatically.
      await store.addClienteConLink(clienteId);
      return await drive.getShareLink(clienteId, folderId);
    },
    [drive, store, folderId],
  );

  const handleSignOut = useCallback(() => {
    auth.signOut();
    onSignOut();
  }, [auth, onSignOut]);

  // Trigger pushPending on mount and on visibility/focus changes.
  useEffect(() => {
    async function push() {
      try {
        await sync.pushPending();
        setLastSyncError(false);
      } catch {
        setLastSyncError(true);
      }
    }

    void push();

    async function handleVisibility() {
      if (document.visibilityState === "visible") await push();
    }

    async function handleFocus() {
      await push();
    }

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [sync]);

  return (
    <AppStateProvider store={store} outbox={outbox} sync={sync} topeHoras={topeHoras}>
      <Routes>
        <Route element={<AuthLayout syncStatus={status} pendingCount={pendingCount} />}>
          <Route index element={<PaseosScreen />} />
          <Route path="/clientes" element={<ClientesScreen />} />
          <Route
            path="/clientes/:id"
            element={<ClienteDetailScreen onShare={handleShare} />}
          />
          <Route path="/clientes/:id/agregar-horas" element={<AgregarHorasScreen />} />
          <Route path="/clientes/:id/editar" element={<ClienteEditarScreen />} />
          <Route path="/balance" element={<BalanceScreen />} />
          <Route
            path="/ajustes"
            element={<AjustesScreen onSignOut={handleSignOut} />}
          />
        </Route>
      </Routes>
    </AppStateProvider>
  );
}

// ── LoginGate — handles the sign-in flow and gates on auth ────────────────────

type AuthStatus = "checking" | "needs-login" | "signed-in";

function LoginGate() {
  const [singletons, setSingletons] = useState<AppSingletons | null>(null);
  const [folderId, setFolderId] = useState<string>("");
  const [authStatus, setAuthStatus] = useState<AuthStatus>("checking");
  const [signInError, setSignInError] = useState<string | null>(null);
  const navigate = useNavigate();
  const initStarted = useRef(false);

  // Runs the post-sign-in flow shared by interactive and silent sign-in.
  // Does not navigate: the router keeps the current URL, so a deep-link reload
  // (e.g. /balance) survives silent re-auth instead of bouncing to home.
  const enterApp = useCallback(async (s: AppSingletons): Promise<void> => {
    const folder = await s.drive.ensureFolder();
    setFolderId(folder);
    // ensurePeriodo creates the year spreadsheet, the current month tab,
    // and writes Saldos_Iniciales — must complete before we enter the app.
    await s.sync.ensurePeriodo();
    setAuthStatus("signed-in");
  }, []);

  // Initialise IDB + auth, then attempt a silent re-auth when the persisted
  // hint says the user signed in before. Falls back to the login screen.
  useEffect(() => {
    if (initStarted.current) return;
    initStarted.current = true;
    void (async () => {
      const s = await initSingletons();
      setSingletons(s);
      if (localStorage.getItem(SIGNED_IN_KEY) !== "1") {
        setAuthStatus("needs-login");
        return;
      }
      try {
        if (await s.auth.signInSilently()) {
          await enterApp(s);
          return;
        }
      } catch {
        // ensurePeriodo/enterApp failed — fall through to the login screen.
      }
      localStorage.removeItem(SIGNED_IN_KEY);
      setSignInError(null);
      setAuthStatus("needs-login");
    })();
  }, [enterApp]);

  const handleSignIn = useCallback(async (): Promise<void> => {
    if (singletons === null) return;
    setSignInError(null);
    try {
      await singletons.auth.signIn();
      localStorage.setItem(SIGNED_IN_KEY, "1");
      await enterApp(singletons);
    } catch (err) {
      setSignInError(err instanceof Error ? err.message : "Error al iniciar sesión");
    }
  }, [singletons, enterApp]);

  const handleSignOut = useCallback(() => {
    localStorage.removeItem(SIGNED_IN_KEY);
    setAuthStatus("needs-login");
    setFolderId("");
    navigate("/");
  }, [navigate]);

  if (authStatus === "checking") {
    return (
      <main className="login-screen" role="status" aria-busy="true">
        <div className="login-screen__card">
          <p className="login-screen__subtitle">Cargando…</p>
        </div>
      </main>
    );
  }

  if (authStatus === "needs-login" || singletons === null) {
    return (
      <>
        <LoginScreen onSignIn={() => void handleSignIn()} />
        {signInError !== null && (
          <p role="alert" style={{ color: "#c00", textAlign: "center", marginTop: "1rem" }}>
            {signInError}
          </p>
        )}
      </>
    );
  }

  return (
    <AuthenticatedShell
      singletons={singletons}
      folderId={folderId}
      onSignOut={handleSignOut}
    />
  );
}

// ── App — root router ─────────────────────────────────────────────────────────

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public route — no auth or AppState required */}
        <Route path="/cliente/:fileId" element={<ClientePublicoScreen />} />

        {/* All other routes are gated behind LoginGate */}
        <Route path="/*" element={<LoginGate />} />
      </Routes>
    </BrowserRouter>
  );
}
