import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SavedStationsProvider, useSavedStations } from '../SavedStationsContext';
import FavoriteStationsPanel from '../../components/FavoriteStationsPanel';
import { savedStationsApi, type SavedStation } from '../../api/savedStationsApi';

const mockUseAuth = vi.fn();
const mockNavigate = vi.fn();

vi.mock('../AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../../api/savedStationsApi', () => ({
  savedStationsApi: {
    list: vi.fn(),
    getIds: vi.fn(),
    save: vi.fn(),
    unsave: vi.fn(),
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const sampleStation: SavedStation = {
  id: 'saved-1',
  stationId: 42,
  notes: 'Fast service',
  savedAt: '2026-01-01T00:00:00.000Z',
  station: {
    id: 42,
    name: 'Shell Roxas',
    brand: 'Shell',
    address: 'Roxas, Oriental Mindoro',
    location: { lat: 12.59, lng: 121.52 },
  },
};

const TestHarness: React.FC<{ isOpen?: boolean }> = ({ isOpen = true }) => {
  const { savedIds, saveStation } = useSavedStations();
  return (
    <div>
      <span data-testid="saved-ids">{Array.from(savedIds).join(',')}</span>
      <button onClick={() => saveStation(42, 'Fast service')}>Save 42</button>
      <FavoriteStationsPanel isOpen={isOpen} onClose={vi.fn()} onSelectStation={vi.fn()} />
    </div>
  );
};

describe('SavedStationsContext and FavoriteStationsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads full saved stations when authenticated and renders them in FavoriteStationsPanel', async () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: true });
    vi.mocked(savedStationsApi.list).mockResolvedValue([sampleStation]);

    render(
      <SavedStationsProvider>
        <TestHarness isOpen={true} />
      </SavedStationsProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Shell Roxas')).toBeInTheDocument();
    });

    expect(savedStationsApi.list).toHaveBeenCalled();
    expect(screen.getByText('Shell')).toBeInTheDocument();
    expect(screen.getByText('"Fast service"')).toBeInTheDocument();
    expect(screen.getByTestId('saved-ids')).toHaveTextContent('42');
  });

  it('refreshes savedStations after saveStation and removes item on unsave', async () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: true });
    vi.mocked(savedStationsApi.list)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([sampleStation]);
    vi.mocked(savedStationsApi.save).mockResolvedValueOnce();
    vi.mocked(savedStationsApi.unsave).mockResolvedValueOnce();

    render(
      <SavedStationsProvider>
        <TestHarness isOpen={false} />
      </SavedStationsProvider>
    );

    await waitFor(() => {
      expect(savedStationsApi.list).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByText('Save 42'));

    await waitFor(() => {
      expect(savedStationsApi.save).toHaveBeenCalledWith(42, 'Fast service');
      expect(savedStationsApi.list).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('saved-ids')).toHaveTextContent('42');
    });

    // Re-render with panel open (panel open also calls loadFullData)
    vi.mocked(savedStationsApi.list).mockResolvedValueOnce([sampleStation]);
    render(
      <SavedStationsProvider>
        <TestHarness isOpen={true} />
      </SavedStationsProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Shell Roxas')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Remove from favorites'));

    await waitFor(() => {
      expect(savedStationsApi.unsave).toHaveBeenCalledWith(42);
      expect(screen.queryByText('Shell Roxas')).not.toBeInTheDocument();
    });
  });

  it('clears saved data and skips API fetch when unauthenticated', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false });

    render(
      <SavedStationsProvider>
        <TestHarness isOpen={true} />
      </SavedStationsProvider>
    );

    expect(savedStationsApi.list).not.toHaveBeenCalled();
    expect(screen.getByText('Sign in to save and view your favorite stations.')).toBeInTheDocument();
  });
});
