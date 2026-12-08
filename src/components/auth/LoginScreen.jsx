
export default function LoginScreen({
  authReady,
  user,
  handleLogin,
  email,
  setEmail,
  password,
  setPassword,
  authError,
}) {
  if (!authReady) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="login-loading-logo">
            <video
              src="/logo.webm"
              autoPlay
              loop
              muted
              playsInline
            />
          </div>

          <h1>Mercury Enquiry Desk</h1>
          <p>Checking your secure workspace…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="login-screen">
        <form className="login-card" onSubmit={handleLogin}>
          <img
            className="login-logo"
            src="/mercury-logo.png"
            alt="Mercury Energy Solutions"
          />

          <h1>Welcome</h1>
          <p>Sign in to manage your service enquiries.</p>

          <label>
            Email address
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {authError && (
            <div className="auth-error">{authError}</div>
          )}

          <button
            type="submit"
            className="button button-primary login-submit"
          >
            Sign in
          </button>

          <small>
            Access is assigned by your Mercury workspace administrator.
          </small>
        </form>
      </div>
    );
  }

  return null;
}
