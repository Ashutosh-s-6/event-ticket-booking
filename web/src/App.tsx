import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LoadError, Loading } from "./components/States";
import { AdminDashboard, AdminDenied } from "./features/admin/AdminDashboard";
import { AuthPage } from "./features/auth/AuthPage";
import { SessionProvider, useSession } from "./features/auth/session";
import { MyBookings } from "./features/bookings/MyBookings";
import { Explore } from "./features/events/Explore";

function AppRoutes() {
  const { state, retry } = useSession();
  const location = useLocation();
  if (state.status === "loading") return <main className="shell centered"><Loading label="Checking your session…" /></main>;
  if (state.status === "error") return <main className="shell centered"><LoadError message={state.message} retry={retry} /></main>;

  if (!state.user) {
    return (
      <Routes>
        <Route path="/sign-in" element={<AuthPage key="login" />} />
        <Route path="/register" element={<AuthPage key="register" registering />} />
        <Route path="*" element={<Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />} />
      </Routes>
    );
  }
  return (
    <Routes>
      <Route element={<Layout user={state.user} />}>
        <Route index element={<Explore userId={state.user.id} />} />
        <Route path="bookings" element={<MyBookings />} />
        <Route path="admin" element={state.user.role === "ADMIN" ? <AdminDashboard /> : <AdminDenied />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return <BrowserRouter><SessionProvider><AppRoutes /></SessionProvider></BrowserRouter>;
}
