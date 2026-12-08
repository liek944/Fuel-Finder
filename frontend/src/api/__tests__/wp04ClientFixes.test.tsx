import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { adminApi } from '../adminApi';
import { unassignStationsFromOwner } from '../ownerManagementApi';
import { API_BASE_URL, getOwnerPortalUrl } from '../../utils/api';
import { OfflineIndicator } from '../../components/OfflineIndicator';
import Contact from '../../components/Contact';
import OwnerLogin from '../../components/owner/OwnerLogin';
import { OwnerThemeProvider } from '../../contexts/OwnerThemeContext';
import { ownerApi } from '../ownerApi';
import * as onlineStatusHook from '../../hooks/useOnlineStatus';

describe('WP-04 client fixes', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('adminApi.triggerDoeScraper posts to API_BASE_URL with x-api-key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 })
    );
    global.fetch = fetchMock;

    const result = await adminApi.triggerDoeScraper('secret-admin-key');

    expect(result).toEqual({ success: true });
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE_URL}/api/doe/trigger-scraper`,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-api-key': 'secret-admin-key' }),
      })
    );
  });

  it('unassignStationsFromOwner uses apiDelete against API_BASE_URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: 12 }] }), { status: 200 })
    );
    global.fetch = fetchMock;

    const data = await unassignStationsFromOwner('owner-1', [12], 'admin-key-123');

    expect(data).toEqual([{ id: 12 }]);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE_URL}/api/admin/owners/owner-1/stations`,
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ station_ids: [12] }),
        headers: expect.objectContaining({ 'x-api-key': 'admin-key-123' }),
      })
    );
  });

  it('OfflineIndicator retry calls health endpoint on API_BASE_URL', async () => {
    vi.spyOn(onlineStatusHook, 'useOnlineStatus').mockReturnValue({
      isOnline: false,
      isOfflineMode: true,
      lastOnlineAt: null,
      lastOfflineAt: Date.now() - 5000,
      setOfflineMode: vi.fn(),
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
    global.fetch = fetchMock;

    render(<OfflineIndicator />);
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(`${API_BASE_URL}/api/health`, {
        method: 'HEAD',
        cache: 'no-store',
      });
    });
  });

  it('Contact submits via /api/contact and reports server failures instead of faking success', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, message: 'Mail service down' }), {
          status: 503,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 })
      );
    global.fetch = fetchMock;

    render(
      <MemoryRouter>
        <Contact />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: 'Juan' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'juan@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/message/i), {
      target: { value: 'Station price changed.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByText(/Mail service down/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/message/i), {
      target: { value: 'Station price changed (retry).' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByText(/Thank you for your message/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE_URL}/api/contact`,
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('getOwnerPortalUrl avoids hardcoded .fuelfinder.com', () => {
    const url = getOwnerPortalUrl('acme');
    expect(url).toContain('acme');
    expect(url).not.toContain('.fuelfinder.com');
  });

  it('OwnerLogin accepts subdomain prop and selects that organisation', async () => {
    vi.spyOn(ownerApi, 'getDomains').mockResolvedValue([
      { name: 'Acme Fuel', domain: 'acme' },
      { name: 'Beta Gas', domain: 'beta' },
    ]);
    vi.spyOn(ownerApi, 'getOwnerInfo').mockResolvedValue({
      name: 'Acme Fuel',
      domain: 'acme',
      contact_person: 'Alice',
      email: 'alice@acme.test',
    });

    render(
      <MemoryRouter>
        <OwnerThemeProvider>
          <OwnerLogin subdomain="acme" />
        </OwnerThemeProvider>
      </MemoryRouter>
    );

    const select = (await screen.findByLabelText(/select your organisation/i)) as HTMLSelectElement;
    expect(select.value).toBe('acme');
  });
});
