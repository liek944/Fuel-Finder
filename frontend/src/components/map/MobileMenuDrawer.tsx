import React from "react";

interface MobileMenuDrawerProps {
  isAuthenticated: boolean;
  userLabel?: string;
  voiceEnabled: boolean;
  notificationsEnabled: boolean;
  keepScreenOn: boolean;
  darkMode: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onOpenFavorites: () => void;
  onLogout: () => void;
  onToggleVoice: (enabled: boolean) => void;
  onToggleNotifications: (enabled: boolean) => void;
  onToggleKeepScreenOn: (enabled: boolean) => void;
  onToggleDarkMode: (enabled: boolean) => void;
  onOpenOfflineSettings: () => void;
}

const MobileMenuDrawer: React.FC<MobileMenuDrawerProps> = ({
  isAuthenticated,
  userLabel,
  voiceEnabled,
  notificationsEnabled,
  keepScreenOn,
  darkMode,
  onClose,
  onNavigate,
  onOpenFavorites,
  onLogout,
  onToggleVoice,
  onToggleNotifications,
  onToggleKeepScreenOn,
  onToggleDarkMode,
  onOpenOfflineSettings,
}) => {
  const goTo = (path: string) => {
    onNavigate(path);
    onClose();
  };

  return (
    <div className="mobile-menu-overlay">
      <div className="mobile-menu-panel">
        <div className="mobile-menu-header">
          <div className="mobile-menu-title">Fuel Finder</div>
          <button
            className="mobile-menu-close"
            onClick={onClose}
            aria-label="Close menu"
            type="button"
          >
            ✕
          </button>
        </div>

        <div className="mobile-menu-links">
          <button className="mobile-menu-link" type="button" onClick={() => goTo("/about")}>
            ℹ️ About
          </button>
          <button className="mobile-menu-link" type="button" onClick={() => goTo("/contact")}>
            📞 Contact
          </button>
          <button className="mobile-menu-link" type="button" onClick={() => goTo("/nearby-stations")}>
            ⛽ Nearby Stations
          </button>
          <button
            className="mobile-menu-link"
            type="button"
            onClick={() => {
              onOpenFavorites();
              onClose();
            }}
          >
            ❤️ Favorite Stations
          </button>
        </div>

        <div className="mobile-menu-section-title">Account</div>
        <div className="mobile-menu-links">
          {isAuthenticated ? (
            <>
              <div className="mobile-menu-user-info">👤 {userLabel}</div>
              <button
                className="mobile-menu-link"
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
              >
                🚪 Sign Out
              </button>
            </>
          ) : (
            <>
              <button className="mobile-menu-link" type="button" onClick={() => goTo("/login")}>
                🔑 Sign In
              </button>
              <button className="mobile-menu-link" type="button" onClick={() => goTo("/register")}>
                ✨ Create Account
              </button>
            </>
          )}
        </div>

        <div className="mobile-menu-section-title">Settings</div>
        <div className="mobile-menu-settings">
          <div className="mobile-menu-setting-row">
            <div className="mobile-menu-setting-label">🔊 Voice announcements</div>
            <button
              type="button"
              className="mobile-menu-toggle-button"
              aria-label="Toggle voice announcements"
              role="switch"
              aria-checked={voiceEnabled}
              onClick={() => onToggleVoice(!voiceEnabled)}
            >
              {voiceEnabled ? "ON" : "OFF"}
            </button>
          </div>
          <div className="mobile-menu-setting-row">
            <div className="mobile-menu-setting-label">🔔 Visual alerts</div>
            <button
              type="button"
              className="mobile-menu-toggle-button"
              aria-label="Toggle visual alerts"
              role="switch"
              aria-checked={notificationsEnabled}
              onClick={() => onToggleNotifications(!notificationsEnabled)}
            >
              {notificationsEnabled ? "ON" : "OFF"}
            </button>
          </div>
          <div className="mobile-menu-setting-row">
            <div className="mobile-menu-setting-label">📱 Keep screen on</div>
            <button
              type="button"
              className="mobile-menu-toggle-button"
              aria-label="Toggle keep screen on"
              role="switch"
              aria-checked={keepScreenOn}
              onClick={() => onToggleKeepScreenOn(!keepScreenOn)}
            >
              {keepScreenOn ? "ON" : "OFF"}
            </button>
          </div>
          <div className="mobile-menu-setting-row">
            <div className="mobile-menu-setting-label">🌙 Dark Mode</div>
            <button
              type="button"
              className="mobile-menu-toggle-button"
              aria-label="Toggle dark mode"
              role="switch"
              aria-checked={darkMode}
              onClick={() => onToggleDarkMode(!darkMode)}
            >
              {darkMode ? "ON" : "OFF"}
            </button>
          </div>
        </div>

        <div className="mobile-menu-section-title">Offline</div>
        <div className="mobile-menu-settings">
          <div className="mobile-menu-setting-row">
            <div className="mobile-menu-setting-label">📴 Offline Mode</div>
            <button
              type="button"
              className="mobile-menu-toggle-button"
              aria-label="Manage offline mode"
              style={{ fontSize: "11px", width: "auto", padding: "0 10px" }}
              onClick={() => {
                onOpenOfflineSettings();
                onClose();
              }}
            >
              MANAGE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MobileMenuDrawer;
