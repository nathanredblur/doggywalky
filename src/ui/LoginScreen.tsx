interface LoginScreenProps {
  onSignIn: () => void;
}

export function LoginScreen({ onSignIn }: LoginScreenProps) {
  return (
    <main className="login-screen">
      <h1>DogWalks</h1>
      <button type="button" onClick={onSignIn}>
        Iniciar sesión con Google
      </button>
    </main>
  );
}
