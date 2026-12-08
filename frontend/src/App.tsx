import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import MainApp from "./components/MainApp";
import About from "./components/About";
import Contact from "./components/Contact";
import NearbyStations from "./components/NearbyStations";
import Login from "./components/auth/Login";
import Register from "./components/auth/Register";
import { AuthProvider } from "./contexts/AuthContext";
import { SavedStationsProvider } from "./contexts/SavedStationsContext";
import { useUpdateChecker } from "./hooks/useUpdateChecker";
import UpdateDialog from "./components/UpdateDialog";
import "./App.css";

// Driver APK builds set VITE_INCLUDE_ADMIN=false so Rollup strips admin portal code from the bundle.
const AdminPortalContainer =
  import.meta.env.VITE_INCLUDE_ADMIN !== "false"
    ? lazy(() => import("./components/admin/AdminPortalContainer"))
    : null;

function App() {
  // ── In-app update check (Capacitor/Android only) ──────────────────────────
  const { updateAvailable, latestVersion, releaseUrl } = useUpdateChecker();
  const [showUpdateDialog, setShowUpdateDialog] = useState(false);
  const handleDismissUpdate = useCallback(() => setShowUpdateDialog(false), []);

  // Show the dialog once we know there is an update
  useEffect(() => {
    if (updateAvailable) setShowUpdateDialog(true);
  }, [updateAvailable]);

  return (
    <Router>
      <AuthProvider>
        <SavedStationsProvider>
          <div className="App">
            <Routes>
              {/* Main user-facing app */}
              <Route path="/" element={<MainApp />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/nearby-stations" element={<NearbyStations />} />

              {/* Authentication routes */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />

              {/* Admin portal (omitted from driver APK builds) */}
              {AdminPortalContainer && (
                <Route
                  path="/admin"
                  element={
                    <Suspense fallback={<div className="loading-screen">Loading admin...</div>}>
                      <AdminPortalContainer />
                    </Suspense>
                  }
                />
              )}

              {/* Redirect any unknown routes to main app */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>

          {/* In-app update prompt (Android/Capacitor only) */}
          {showUpdateDialog && latestVersion && (
            <UpdateDialog
              latestVersion={latestVersion}
              releaseUrl={releaseUrl}
              onDismiss={handleDismissUpdate}
            />
          )}
        </SavedStationsProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
