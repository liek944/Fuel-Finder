import { render, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";

const { mockStationsNearby, mockPoisNearby, mockLocationState } = vi.hoisted(() => ({
  mockStationsNearby: vi.fn(),
  mockPoisNearby: vi.fn(),
  mockLocationState: {
    current: {
      position: [12.58, 121.51] as [number, number] | null,
      accuracy: 10,
      speed: 5,
      lastUpdate: Date.now(),
      loading: false,
      isUsingFallback: false,
    },
  },
}));

vi.mock("../../api/stationsApi", () => ({
  stationsApi: { nearby: mockStationsNearby },
}));
vi.mock("../../api/poisApi", () => ({
  poisApi: { nearby: mockPoisNearby },
}));
vi.mock("../../hooks/useLocationTracking", () => ({
  useLocationTracking: () => mockLocationState.current,
}));
vi.mock("../../hooks/useUserTracking", () => ({
  useUserTracking: vi.fn(),
}));
vi.mock("../../hooks/useRoute", () => ({
  useRoute: () => ({
    routeData: null,
    routingTo: null,
    routeTo: vi.fn(),
    clearRoute: vi.fn(),
    loadingRoute: false,
    navigationActive: false,
    lastRerouteAt: null,
    traveledCoordinates: [],
    remainingCoordinates: [],
  }),
}));
vi.mock("../../hooks/useArrivalNotificationsUI", () => ({
  useArrivalNotificationsUI: () => ({ alerts: [], dismiss: vi.fn() }),
}));
vi.mock("../../hooks/useIsMobile", () => ({
  useIsMobile: () => false,
}));
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, logout: vi.fn() }),
}));
vi.mock("../../contexts/SavedStationsContext", () => ({
  useSavedStations: () => ({ isSaved: () => false }),
}));
vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: any) => <div>{children}</div>,
  TileLayer: () => null,
  Marker: () => null,
  Popup: () => null,
  Circle: () => null,
  LayersControl: Object.assign(({ children }: any) => <div>{children}</div>, {
    BaseLayer: ({ children }: any) => <div>{children}</div>,
  }),
}));
vi.mock("../map/MapShell", () => ({
  default: ({ children }: any) => <div>{children}</div>,
}));
vi.mock("../map/MapOverlays", () => ({ default: () => null }));
vi.mock("../map/SearchControlsDesktop", () => ({ default: () => null }));
vi.mock("../map/FilterChipMobile", () => ({ default: () => null }));
vi.mock("../map/FilterSheetMobile", () => ({ default: () => null }));
vi.mock("../map/CenterToLocationButton", () => ({ default: () => null }));
vi.mock("../map/PopupScaleFix", () => ({ default: () => null }));
vi.mock("../FollowCameraController", () => ({ default: () => null }));
vi.mock("../map/MapPanController", () => ({ default: () => null }));
vi.mock("../map/MapBottomSheet", () => ({ MapBottomSheet: () => null }));
vi.mock("../map/RouteDisplay", () => ({ default: () => null }));
vi.mock("../OfflineIndicator", () => ({ OfflineIndicator: () => null }));
vi.mock("../OfflineSettings", () => ({ OfflineSettings: () => null }));
vi.mock("../FavoriteStationsPanel", () => ({ default: () => null }));

import MainApp from "../MainApp";
import { SettingsProvider } from "../../contexts/SettingsContext";
import { FilterProvider } from "../../contexts/FilterContext";
import { MapSelectionProvider } from "../../contexts/MapSelectionContext";

function renderMainApp() {
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <FilterProvider>
          <MapSelectionProvider>
            <MainApp />
          </MapSelectionProvider>
        </FilterProvider>
      </SettingsProvider>
    </MemoryRouter>
  );
}

describe("MainApp nearby polling decoupling (WP-05)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockStationsNearby.mockReset().mockResolvedValue([]);
    mockPoisNearby.mockReset().mockResolvedValue([]);
    mockLocationState.current = {
      position: [12.58, 121.51],
      accuracy: 10,
      speed: 5,
      lastUpdate: Date.now(),
      loading: false,
      isUsingFallback: false,
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not re-fetch or reset the 60s timer on 3s GPS ticks under 500m, and refreshes at 60s with latest coords", async () => {
    const { rerender } = renderMainApp();
    await act(async () => {
      await Promise.resolve();
    });

    expect(mockStationsNearby).toHaveBeenCalledTimes(1);
    expect(mockPoisNearby).toHaveBeenCalledTimes(1);
    expect(mockStationsNearby).toHaveBeenLastCalledWith(12.58, 121.51, 5000);

    // Simulate 3s GPS ticks moving ~100m each time (< 500m total from [12.58, 121.51])
    const smallTicks: [number, number][] = [
      [12.5809, 121.51],
      [12.5818, 121.51],
      [12.5827, 121.51],
    ];

    for (const nextPos of smallTicks) {
      mockLocationState.current = { ...mockLocationState.current, position: nextPos };
      rerender(
        <MemoryRouter>
          <SettingsProvider>
            <FilterProvider>
              <MapSelectionProvider>
                <MainApp />
              </MapSelectionProvider>
            </FilterProvider>
          </SettingsProvider>
        </MemoryRouter>
      );
      await act(async () => {
        vi.advanceTimersByTime(3000);
        await Promise.resolve();
      });
    }

    // Still only the initial fetch after 9s and 3 small GPS updates
    expect(mockStationsNearby).toHaveBeenCalledTimes(1);
    expect(mockPoisNearby).toHaveBeenCalledTimes(1);

    // Advance remaining 51s to reach 60s total: timer must NOT have been reset by GPS ticks
    await act(async () => {
      vi.advanceTimersByTime(51000);
      await Promise.resolve();
    });

    expect(mockStationsNearby).toHaveBeenCalledTimes(2);
    expect(mockPoisNearby).toHaveBeenCalledTimes(2);
    // Auto-refresh uses the latest GPS coordinates, not the stale initial position
    expect(mockStationsNearby).toHaveBeenLastCalledWith(12.5827, 121.51, 5000);
  });

  it("re-fetches immediately when driver moves >= 500m from the last anchor", async () => {
    const { rerender } = renderMainApp();
    await act(async () => {
      await Promise.resolve();
    });

    expect(mockStationsNearby).toHaveBeenCalledTimes(1);

    // Move ~700m north (~0.0063 deg latitude)
    mockLocationState.current = {
      ...mockLocationState.current,
      position: [12.5863, 121.51],
    };
    rerender(
      <MemoryRouter>
        <SettingsProvider>
          <FilterProvider>
            <MapSelectionProvider>
              <MainApp />
            </MapSelectionProvider>
          </FilterProvider>
        </SettingsProvider>
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockStationsNearby).toHaveBeenCalledTimes(2);
    expect(mockPoisNearby).toHaveBeenCalledTimes(2);
    expect(mockStationsNearby).toHaveBeenLastCalledWith(12.5863, 121.51, 5000);
  });
});
