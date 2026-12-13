import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "./index.css";
import { AuthProvider } from "./lib/auth";
import { InstallPrompt } from "./components/InstallPrompt";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PublicAppointmentPage } from "./pages/PublicAppointmentPage";
import { PublicBookingPage } from "./pages/PublicBookingPage";
import { RegisterPage } from "./pages/RegisterPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { SuperAdminPage } from "./superadmin/SuperAdminPage";
import { AdminHomePage } from "./admin/AdminHomePage";
import { AdminLayout } from "./admin/AdminLayout";
import { AgendaPage } from "./admin/AgendaPage";
import { AvailabilityPage } from "./admin/AvailabilityPage";
import { PhotosPage } from "./admin/PhotosPage";
import { RemindersPage } from "./admin/RemindersPage";
import { ReviewsPage } from "./admin/ReviewsPage";
import { SchedulePage } from "./admin/SchedulePage";
import { ServicesPage } from "./admin/ServicesPage";
import { SettingsPage } from "./admin/SettingsPage";
import { StaffPage } from "./admin/StaffPage";
import { StaffPanel } from "./staff/StaffPanel";

const router = createBrowserRouter([
  { path: "/", element: <HomePage /> },
  { path: "/login", element: <LoginPage /> },
  { path: "/recuperar", element: <ForgotPasswordPage /> },
  { path: "/restablecer", element: <ResetPasswordPage /> },
  { path: "/registro", element: <RegisterPage /> },
  { path: "/privacidad", element: <PrivacyPage /> },
  { path: "/b/:slug", element: <PublicBookingPage /> },
  { path: "/cita/:token", element: <PublicAppointmentPage /> },
  { path: "/super-admin", element: <SuperAdminPage /> },
  { path: "/staff", element: <StaffPanel /> },
  {
    path: "/admin",
    element: <AdminLayout />,
    children: [
      { index: true, element: <AdminHomePage /> },
      { path: "agenda", element: <AgendaPage /> },
      { path: "servicios", element: <ServicesPage /> },
      { path: "equipo", element: <StaffPage /> },
      { path: "horarios", element: <SchedulePage /> },
      { path: "disponibilidad", element: <AvailabilityPage /> },
      { path: "resenas", element: <ReviewsPage /> },
      { path: "fotos", element: <PhotosPage /> },
      { path: "recordatorios", element: <RemindersPage /> },
      { path: "configuracion", element: <SettingsPage /> },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
      <InstallPrompt />
    </AuthProvider>
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    // updateViaCache "none": el navegador nunca reutiliza una copia vieja de
    // sw.js, así los despliegues nuevos llegan en la siguiente visita.
    void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registration) => {
      void registration.update();
    });
  });
}
