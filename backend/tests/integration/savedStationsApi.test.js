const request = require('supertest');
const app = require('../../app');
const { pool } = require('../../config/database');
const { generateToken } = require('../../middleware/jwtAuth');

jest.mock('../../config/database', () => ({
  pool: {
    query: jest.fn(),
  },
}));

jest.mock('../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
}));

describe('Saved Stations API', () => {
  const authToken = generateToken({
    id: 'user-123',
    email: 'driver@example.com',
    role: 'user',
    display_name: 'Driver',
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('requires authentication on saved-stations endpoints', async () => {
    const res = await request(app).get('/api/saved-stations');
    expect(res.statusCode).toBe(401);
  });

  describe('GET /api/saved-stations', () => {
    it('queries PostGIS geom coordinates and maps station locations without crashing', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'saved-1',
            station_id: 10,
            notes: 'Cheap diesel',
            created_at: '2026-01-01T00:00:00.000Z',
            name: 'iFUEL Dangay',
            brand: 'Local',
            address: 'Roxas, Oriental Mindoro',
            latitude: '12.59654',
            longitude: '121.52674',
          },
          {
            id: 'saved-2',
            station_id: 99,
            notes: null,
            created_at: '2026-01-02T00:00:00.000Z',
            name: null,
            brand: null,
            address: null,
            latitude: null,
            longitude: null,
          },
        ],
      });

      const res = await request(app)
        .get('/api/saved-stations')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.statusCode).toBe(200);
      expect(pool.query).toHaveBeenCalledTimes(1);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toContain('ST_Y(s.geom) AS latitude');
      expect(sql).toContain('ST_X(s.geom) AS longitude');
      expect(sql).not.toContain('s.latitude');
      expect(sql).not.toContain('s.longitude');
      expect(params).toEqual(['user-123']);

      expect(res.body).toEqual({
        success: true,
        savedStations: [
          {
            id: 'saved-1',
            stationId: 10,
            notes: 'Cheap diesel',
            savedAt: '2026-01-01T00:00:00.000Z',
            station: {
              id: 10,
              name: 'iFUEL Dangay',
              brand: 'Local',
              address: 'Roxas, Oriental Mindoro',
              location: {
                lat: 12.59654,
                lng: 121.52674,
              },
            },
          },
          {
            id: 'saved-2',
            stationId: 99,
            notes: null,
            savedAt: '2026-01-02T00:00:00.000Z',
            station: null,
          },
        ],
      });
    });
  });

  describe('GET /api/saved-stations/ids', () => {
    it('returns saved station IDs for the authenticated user', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ station_id: 10 }, { station_id: 25 }],
      });

      const res = await request(app)
        .get('/api/saved-stations/ids')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({
        success: true,
        stationIds: [10, 25],
      });
    });
  });

  describe('POST /api/saved-stations/:stationId', () => {
    it('saves a station and returns 201', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 'saved-1', created_at: '2026-01-01T00:00:00.000Z' }],
      });

      const res = await request(app)
        .post('/api/saved-stations/10')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ notes: 'Near highway' });

      expect(res.statusCode).toBe(201);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO saved_stations'),
        ['user-123', 10, 'Near highway']
      );
      expect(res.body.savedStation).toEqual({
        id: 'saved-1',
        stationId: 10,
        savedAt: '2026-01-01T00:00:00.000Z',
      });
    });

    it('rejects non-numeric stationId with 400', async () => {
      const res = await request(app)
        .post('/api/saved-stations/abc')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/saved-stations/:stationId', () => {
    it('removes a saved station and returns 200', async () => {
      pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'saved-1' }] });

      const res = await request(app)
        .delete('/api/saved-stations/10')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({
        success: true,
        message: 'Station removed from saved list',
      });
    });

    it('returns 404 when the station was not saved', async () => {
      pool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const res = await request(app)
        .delete('/api/saved-stations/10')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.statusCode).toBe(404);
    });
  });

  describe('GET /api/saved-stations/:stationId', () => {
    it('returns saved status and metadata', async () => {
      pool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 'saved-1', notes: 'Clean restroom', created_at: '2026-01-01T00:00:00.000Z' }],
      });

      const savedRes = await request(app)
        .get('/api/saved-stations/10')
        .set('Authorization', `Bearer ${authToken}`);

      expect(savedRes.statusCode).toBe(200);
      expect(savedRes.body).toEqual({
        success: true,
        isSaved: true,
        savedStation: {
          id: 'saved-1',
          notes: 'Clean restroom',
          savedAt: '2026-01-01T00:00:00.000Z',
        },
      });

      pool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const unsavedRes = await request(app)
        .get('/api/saved-stations/11')
        .set('Authorization', `Bearer ${authToken}`);

      expect(unsavedRes.statusCode).toBe(200);
      expect(unsavedRes.body).toEqual({
        success: true,
        isSaved: false,
      });
    });
  });
});
