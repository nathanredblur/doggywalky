import { useState, useEffect, useRef, useCallback } from "react";
import { BrowserRouter, Routes, Route, useNavigate } from "react-router-dom";
import { AuthLayout } from "@/ui/layout/AuthLayout";
import { PaseosScreen } from "@/ui/PaseosScreen";
import { ClientesScreen } from "@/ui/ClientesScreen";
import { ClienteDetailScreen } from "@/ui/ClienteDetailScreen";
import { ClienteEditarScreen } from "@/ui/ClienteEditarScreen";
import { AgregarHorasScreen } from "@/ui/AgregarHorasScreen";
import { BalanceScreen } from "@/ui/BalanceScreen";
import { AjustesScreen } from "@/ui/AjustesScreen";
import { ClientePublicoScreen } from "@/ui/ClientePublicoScreen";
import { PrivacidadScreen } from "@/ui/PrivacidadScreen";
import { AyudaScreen } from "@/ui/AyudaScreen";
import { UpdatePrompt } from "@/ui/components/UpdatePrompt";
import { LoginScreen } from "@/ui/LoginScreen";
import { SignInErrorNotice, type SignInError } from "@/ui/components/SignInErrorNotice";
import { classifySignInError, type SignInErrorCode } from "@/google/errors";
import { AppStateProvider } from "@/app/AppState";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { createAuth, gisTokenClient, localStorageTokenStore } from "@/google/auth";
import { makeDriveShare } from "@/google/driveShare";
import { makeSheet } from "@/google/sheetsClient";
import { createSync } from "@/sync/sync";
import { construirSnapshot, saldoCliente } from "@/domain/saldo";
import { saldoInicialVigente, mesDe } from "@/domain/cierre";
import { SCOPES } from "@/config";
import posthog from "@/lib/posthog";
import type { SyncStatus } from "@/ui/components/SyncIndicator";
import type { Auth } from "@/google/auth";
import type { DriveShare } from "@/google/driveShare";
import type { Sync } from "@/sync/sync";
import type { Outbox as OutboxType } from "@/store/outbox";

// Non-sensitive hint that the user signed in before. Never stores the token —
// only signals that a silent re-auth is worth attempting on load.
const SIGNED_IN_KEY = "dogwalks:signed_in";

// The stable Google subject of the account whose data currently fills the local
// cache. On an interactive login we compare it to the account that just signed
// in to decide whether pending changes are safe to push (same account) or must
// be discarded (a different account, whose sheet they don't belong to).
const OWNER_ID_KEY = "dogwalks:owner_id";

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
  const auth = createAuth(
    gisTokenClient(clientId, SCOPES),
    undefined,
    undefined,
    localStorageTokenStore(),
  );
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
      const link = await drive.getShareLink(clienteId, folderId);
      posthog.capture("client_link_shared");
      return link;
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
    <AppStateProvider store={store} outbox={outbox} sync={sync}>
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

// ── BusyScreen — full-screen status while auth/setup work is in flight ────────

function BusyScreen({ message }: { message: string }) {
  return (
    <main
      className="flex min-h-dvh items-center justify-center bg-surface-soft px-4 py-6"
      role="status"
      aria-busy="true"
    >
      <div
        className="flex w-full max-w-sm flex-col items-center gap-4 rounded-md
          border border-hairline bg-canvas px-8 py-10 text-center"
      >
        <h1 className="text-[28px] font-bold tracking-tight text-ink">DogWalks</h1>
        <p className="max-w-xs text-sm text-muted">
          App para paseadores de perros: registra clientes y mascotas, controla paseos y horas,
          y lleva el balance de cada cliente.
        </p>
        <span
          className="h-8 w-8 animate-spin rounded-full border-[3px] border-hairline
            border-t-primary motion-reduce:animate-none"
          aria-hidden="true"
        />
        <p className="text-sm text-muted">{message}</p>
      </div>
    </main>
  );
}

// Report a failed sign-in. Expected, user-actionable outcomes (wrong or
// read-only account, full Drive, offline, blocked popup) are tracked as a plain
// event; only a truly unexpected `generic` failure goes to error tracking, so
// it stays signal instead of noise.
function reportSignInFailure(err: unknown, context: string, code: SignInErrorCode): void {
  if (code === "generic") {
    posthog.captureException(err, { context, code });
  } else {
    posthog.capture("sign_in_blocked", { context, code });
  }
}

// ── LoginGate — handles the sign-in flow and gates on auth ────────────────────

// "entering" covers the post-consent setup work (folder + spreadsheet + month
// tab creation) — several sequential Google API calls that would otherwise
// leave the UI frozen on the login screen with no feedback.
type AuthStatus = "checking" | "needs-login" | "entering" | "signed-in";

function LoginGate() {
  const [singletons, setSingletons] = useState<AppSingletons | null>(null);
  const [folderId, setFolderId] = useState<string>("");
  const [authStatus, setAuthStatus] = useState<AuthStatus>("checking");
  const [signInError, setSignInError] = useState<SignInError | null>(null);
  // Disables the login button between the click and the Google consent popup
  // resolving, so a slow SDK load doesn't look like a dead button.
  const [signingIn, setSigningIn] = useState(false);
  const navigate = useNavigate();
  const initStarted = useRef(false);

  // Runs the post-sign-in flow shared by interactive and silent sign-in.
  // Does not navigate: the router keeps the current URL, so a deep-link reload
  // (e.g. /balance) survives silent re-auth instead of bouncing to home.
  const enterApp = useCallback(
    async (s: AppSingletons, interactive: boolean): Promise<void> => {
      // The stable Google subject is available immediately after authentication,
      // so identify before setup work can report errors. Email and name remain
      // person properties rather than event properties.
      const user = await s.auth.getUser();
      posthog.identify(user.id, {
        ...(user.email !== undefined ? { email: user.email } : {}),
        ...(user.name !== undefined ? { name: user.name } : {}),
      });

      // Surface the setup work so the user sees progress instead of a frozen
      // login screen while the folder/spreadsheet/month tab are created.
      setAuthStatus("entering");
      if (interactive) {
        // A fresh interactive login rebuilds the local cache. Push pending
        // changes only when the same account signs back in; a different account
        // must discard them (they belong to the previous account's sheet).
        // owner_id is written only after the rebuild succeeds, so a failure
        // leaves it pointing at the previous account for the retry.
        const prevOwner = localStorage.getItem(OWNER_ID_KEY);
        const sameAccount = prevOwner !== null && prevOwner === user.id;
        const { folderId: folder } = await s.sync.rebuildForLogin({ push: sameAccount });
        localStorage.setItem(OWNER_ID_KEY, user.id);
        setFolderId(folder);
      } else {
        // ensurePeriodo creates the year spreadsheet, the current month tab, and
        // writes Saldos_Iniciales — must complete before we enter the app. It
        // also returns the app folderId (reused here instead of a second
        // ensureFolder call, which could race the just-created folder and
        // duplicate it).
        const { folderId: folder } = await s.sync.ensurePeriodo();
        setFolderId(folder);
      }
      setAuthStatus("signed-in");
    },
    [],
  );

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
          await enterApp(s, false);
          return;
        }
      } catch (err) {
        // Silent re-auth succeeded but the first-run setup (ensurePeriodo)
        // failed — e.g. the persisted account can read but not write the
        // spreadsheet. Classify it, report it, and surface a guided notice
        // instead of dropping the user on a bare login screen.
        const code = classifySignInError(err);
        reportSignInFailure(err, "sign_in_silent", code);
        setSignInError({ code, message: err instanceof Error ? err.message : String(err) });
      }
      localStorage.removeItem(SIGNED_IN_KEY);
      setAuthStatus("needs-login");
    })();
  }, [enterApp]);

  // Interactive sign-in. `selectAccount` clears the session first and forces
  // Google's account chooser, which is how the user recovers from a wrong or
  // read-only account (the common cause of a permission error).
  const attemptSignIn = useCallback(
    async (selectAccount: boolean): Promise<void> => {
      if (singletons === null) return;
      if (selectAccount) {
        posthog.reset();
        localStorage.removeItem(SIGNED_IN_KEY);
        singletons.auth.signOut();
      }
      setSignInError(null);
      setSigningIn(true);
      try {
        await singletons.auth.signIn(selectAccount ? { selectAccount: true } : undefined);
        localStorage.setItem(SIGNED_IN_KEY, "1");
        // enterApp switches to the "entering" busy screen; on success the login
        // screen unmounts, so signingIn only needs resetting on failure below.
        await enterApp(singletons, true);
      } catch (err) {
        // enterApp left authStatus at "entering"; return to the login screen so
        // the error is reachable (and the busy spinner stops).
        setAuthStatus("needs-login");
        const code = classifySignInError(err);
        reportSignInFailure(err, "sign_in", code);
        setSignInError({ code, message: err instanceof Error ? err.message : String(err) });
        setSigningIn(false);
      }
    },
    [singletons, enterApp],
  );

  const handleSignIn = useCallback(() => void attemptSignIn(false), [attemptSignIn]);
  const handleSwitchAccount = useCallback(() => void attemptSignIn(true), [attemptSignIn]);

  const handleSignOut = useCallback(() => {
    posthog.reset();
    localStorage.removeItem(SIGNED_IN_KEY);
    singletons?.auth.signOut();
    setAuthStatus("needs-login");
    setFolderId("");
    setSigningIn(false);
    navigate("/");
  }, [navigate, singletons]);

  if (authStatus === "checking") {
    return <BusyScreen message="Cargando…" />;
  }

  if (authStatus === "entering") {
    return <BusyScreen message="Preparando tu espacio…" />;
  }

  if (authStatus === "needs-login" || singletons === null) {
    return (
      <>
        <LoginScreen onSignIn={handleSignIn} loading={signingIn} />
        {signInError !== null && (
          <SignInErrorNotice
            error={signInError}
            onRetry={handleSignIn}
            onSwitchAccount={handleSwitchAccount}
          />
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
      <UpdatePrompt />
      <Routes>
        {/* Public routes — no auth or AppState required */}
        <Route path="/cliente/:fileId" element={<ClientePublicoScreen />} />
        <Route path="/privacidad" element={<PrivacidadScreen />} />
        <Route path="/ayuda" element={<AyudaScreen />} />

        {/* All other routes are gated behind LoginGate */}
        <Route path="/*" element={<LoginGate />} />
      </Routes>
    </BrowserRouter>
  );
}
