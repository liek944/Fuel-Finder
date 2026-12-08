const ownerService = require('../../services/ownerService');
const { pool } = require('../../config/database');
const { checkStationOwnership } = require('../../middleware/ownerAuth');

jest.mock('../../config/database', () => ({
  pool: {
    query: jest.fn(),
  },
}));

jest.mock('../../middleware/ownerAuth', () => ({
  checkStationOwnership: jest.fn(),
  logOwnerActivity: jest.fn(),
}));

jest.mock('../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
}));

describe('Owner Service', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  const sampleRow = {
    id: 5,
    name: 'Roxas Fuel',
    brand: 'Local',
    fuel_price: 58,
    services: ['Air'],
    address: 'Roxas, Oriental Mindoro',
    phone: null,
    operating_hours: null,
    lat: '12.59',
    lng: '121.52',
    images: [
      { id: 1, filename: 'a.jpg', display_order: 0, is_primary: true },
      { id: 2, filename: 'b.jpg', display_order: 1, is_primary: false },
    ],
    fuel_prices: [
      { id: 10, fuel_type: 'Diesel', price: '55.00', is_community: false, updated_at: '2026-01-01' },
      { id: 11, fuel_type: 'Regular', price: '58.00', is_community: false, updated_at: '2026-01-01' },
    ],
  };

  describe('getOwnerStations', () => {
    it('uses lateral subqueries for images and fuel_prices without Cartesian joins', async () => {
      pool.query.mockResolvedValueOnce({ rows: [sampleRow] });

      const stations = await ownerService.getOwnerStations({ id: 'owner-1', name: 'Owner One' });

      expect(pool.query).toHaveBeenCalledTimes(1);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toContain('LEFT JOIN LATERAL');
      expect(sql).toContain('FROM images img');
      expect(sql).toContain('FROM fuel_prices fp');
      expect(sql).not.toMatch(/LEFT JOIN images\b/);
      expect(sql).not.toMatch(/LEFT JOIN fuel_prices\b/);
      expect(params).toEqual(['owner-1']);
      expect(stations).toHaveLength(1);
      expect(stations[0].images).toHaveLength(2);
      expect(stations[0].fuel_prices).toHaveLength(2);
    });
  });

  describe('getOwnerStation', () => {
    it('uses lateral subqueries and returns transformed station data for owned station', async () => {
      checkStationOwnership.mockResolvedValueOnce(true);
      pool.query.mockResolvedValueOnce({ rows: [sampleRow] });

      const station = await ownerService.getOwnerStation('owner-1', 5);

      expect(checkStationOwnership).toHaveBeenCalledWith('owner-1', 5);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toContain('LEFT JOIN LATERAL');
      expect(sql).not.toMatch(/LEFT JOIN images\b/);
      expect(sql).not.toMatch(/LEFT JOIN fuel_prices\b/);
      expect(params).toEqual([5, 'owner-1']);
      expect(station.id).toBe(5);
      expect(station.images).toHaveLength(2);
      expect(station.fuel_prices).toHaveLength(2);
    });
  });
});
