import { describe, it, expect, vi, afterEach } from 'vitest';
import { calculateDistance } from '../mapIcons';
import { generateSimplifiedRoute } from '../simplifiedRouting';

describe('WP-07 Haversine & Capacitor target regressions', () => {
  afterEach(() => {
    delete process.env.CAP_APP_TARGET;
    vi.resetModules();
  });

  it('calculateDistance returns 0 for identical coordinates and accurate km for Oriental Mindoro points', () => {
    expect(calculateDistance(13.4115, 121.1803, 13.4115, 121.1803)).toBe(0);
    // Calapan City to Pinamalayan (~56 km straight line)
    const km = calculateDistance(13.4115, 121.1803, 13.0333, 121.4833);
    expect(km).toBeGreaterThan(50);
    expect(km).toBeLessThan(60);
  });

  it('generateSimplifiedRoute derives distance from shared calculateDistance', () => {
    const route = generateSimplifiedRoute(13.4115, 121.1803, 13.0333, 121.4833);
    const straightMeters = calculateDistance(13.4115, 121.1803, 13.0333, 121.4833) * 1000;
    expect(route.distance).toBeGreaterThan(straightMeters);
    expect(route.coordinates.length).toBeGreaterThan(2);
  });

  it('capacitor.config.ts selects driver vs admin identity via CAP_APP_TARGET without file mutation', async () => {
    delete process.env.CAP_APP_TARGET;
    const driverMod = await import('../../../capacitor.config');
    expect(driverMod.default.appId).toBe('org.fuelfinder.app');
    expect(driverMod.default.appName).toBe('Fuel Finder');

    vi.resetModules();
    process.env.CAP_APP_TARGET = 'admin';
    const adminMod = await import('../../../capacitor.config');
    expect(adminMod.default.appId).toBe('org.fuelfinder.admin');
    expect(adminMod.default.appName).toBe('FF Admin');
  });
});
