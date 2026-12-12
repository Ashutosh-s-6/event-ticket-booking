import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { errorMessage } from "../api/client";
import { useSession } from "../features/auth/session";
import type { User } from "../types";
import { Brand } from "./Brand";

export function Layout({ user }: { user: User }) {
  const { signOut } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function leave() {
    setBusy(true);
    setError("");
    try {
      await signOut();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <header className="topbar">
        <div className="shell topbar-inner">
          <Brand />
          <nav className="primary-nav" aria-label="Main navigation">
            <NavLink to="/" end>Explore</NavLink>
            <NavLink to="/bookings">My Bookings</NavLink>
            {user.role === "ADMIN" && <NavLink to="/admin">Admin</NavLink>}
          </nav>
          <div className="account" onKeyDown={(event) => {
            if (event.key === "Escape") setMenuOpen(false);
          }}>
            <button className="account-button" type="button" aria-label="Account menu" aria-expanded={menuOpen}
              onClick={() => { setMenuOpen((open) => !open); setError(""); }}>
              <span className="avatar" aria-hidden="true">{user.email[0].toUpperCase()}</span>
              <span className="account-label">{user.role === "ADMIN" ? "Administrator" : "My account"}</span>
              <span className="chevron" aria-hidden="true" />
            </button>
            {menuOpen && (
              <div className="account-panel">
                <p>{user.email}</p>
                {error && <p className="inline-error" role="alert">{error}</p>}
                <button className="button button--secondary" disabled={busy} onClick={leave}>
                  {busy ? "Signing out…" : "Sign out"}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <Outlet />
    </>
  );
}
