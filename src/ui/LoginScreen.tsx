import "./LoginScreen.css";

interface LoginScreenProps {
  onSignIn: () => void;
}

export function LoginScreen({ onSignIn }: LoginScreenProps) {
  return (
    <main className="login-screen">
      <div className="login-screen__card">
        <h1 className="login-screen__title">DogWalks</h1>
        <p className="login-screen__subtitle">Registro de paseos y horas</p>

        <button
          type="button"
          className="login-screen__btn"
          onClick={onSignIn}
        >
          Iniciar sesión con Google
        </button>
      </div>
    </main>
  );
}
