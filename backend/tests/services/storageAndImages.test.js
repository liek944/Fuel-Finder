const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const request = require('supertest');

describe('Supabase Storage & Local Image Fallback (WP-03)', () => {
  const savedEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PROJECT_URL: process.env.SUPABASE_PROJECT_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET,
    VERCEL: process.env.VERCEL,
  };
  const createdFiles = [];

  beforeEach(() => {
    jest.resetModules();
    // Set empty strings rather than deleting so dotenv in config/environment.js does not re-load backend/.env
    process.env.SUPABASE_URL = '';
    process.env.SUPABASE_PROJECT_URL = '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';
    process.env.SUPABASE_STORAGE_BUCKET = '';
    process.env.VERCEL = '';
  });

  afterEach(() => {
    for (const filePath of createdFiles.splice(0, createdFiles.length)) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it('environment.js standardizes on SUPABASE_URL instead of SUPABASE_PROJECT_URL', () => {
    process.env.SUPABASE_URL = 'https://std-project.supabase.co';
    process.env.SUPABASE_PROJECT_URL = 'https://legacy-project.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

    const config = require('../../config/environment');
    expect(config.supabase.url).toBe('https://std-project.supabase.co');
    expect(config.supabase.serviceRoleKey).toBe('service-role-key');
    expect(config.supabase.storageBucket).toBe('station-images');
  });

  it('supabaseStorage.js initializes only when both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set', () => {
    let storage = require('../../services/supabaseStorage');
    expect(storage.isSupabaseStorageAvailable()).toBe(false);

    jest.resetModules();
    process.env.SUPABASE_URL = 'https://std-project.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    storage = require('../../services/supabaseStorage');
    expect(storage.isSupabaseStorageAvailable()).toBe(true);
  });

  it('imageService saves locally and app serves /api/images when Supabase is unconfigured outside Vercel', async () => {
    const imageService = require('../../services/imageService');
    const app = require('../../app');
    const pngBuffer = await sharp({
      create: { width: 4, height: 4, channels: 3, background: { r: 200, g: 50, b: 20 } },
    })
      .png()
      .toBuffer();

    const saved = await imageService.processAndSaveImage(pngBuffer, 'station.png', 'station');
    expect(saved.imageUrl).toBe(`/api/images/stations/${saved.filename}`);
    expect(saved.thumbnailUrl).toBe(`/api/images/thumbnails/${saved.thumbnailFilename}`);

    const mainFile = path.join(__dirname, '../../uploads/images/stations', saved.filename);
    const thumbFile = path.join(__dirname, '../../uploads/images/thumbnails', saved.thumbnailFilename);
    createdFiles.push(mainFile, thumbFile);
    expect(fs.existsSync(mainFile)).toBe(true);
    expect(fs.existsSync(thumbFile)).toBe(true);

    const mainRes = await request(app).get(saved.imageUrl);
    expect(mainRes.statusCode).toBe(200);

    const thumbRes = await request(app).get(saved.thumbnailUrl);
    expect(thumbRes.statusCode).toBe(200);
  });

  it('imageService rejects without Supabase on Vercel and app does not serve /api/images', async () => {
    process.env.VERCEL = '1';
    const imageService = require('../../services/imageService');
    const app = require('../../app');
    const pngBuffer = await sharp({
      create: { width: 4, height: 4, channels: 3, background: { r: 20, g: 50, b: 200 } },
    })
      .png()
      .toBuffer();

    await expect(
      imageService.processAndSaveImage(pngBuffer, 'station.png', 'station')
    ).rejects.toThrow('Supabase Storage not configured - required for serverless deployment');

    const res = await request(app).get('/api/images/stations/nonexistent.jpeg');
    expect(res.statusCode).toBe(404);
  });

  it('transformers generate local thumbnail URLs when Supabase is off and Supabase URLs when on', () => {
    let transformers = require('../../utils/transformers');
    const [localStation] = transformers.transformStationData([
      { id: 1, name: 'S1', brand: 'Shell', lat: 13.4, lng: 121.1, images: [{ filename: 'pic.jpeg', is_primary: true }] },
    ]);
    expect(localStation.images[0].url).toMatch(/\/api\/images\/stations\/pic\.jpeg$/);
    expect(localStation.images[0].thumbnailUrl).toMatch(/\/api\/images\/thumbnails\/thumb_pic\.jpeg$/);

    const [localPoi] = transformers.transformPoiData([
      { id: 2, name: 'P1', type: 'atm', lat: 13.4, lng: 121.1, images: [{ filename: 'poi.jpeg', is_primary: true }] },
    ]);
    expect(localPoi.images[0].url).toMatch(/\/api\/images\/pois\/poi\.jpeg$/);
    expect(localPoi.images[0].thumbnailUrl).toMatch(/\/api\/images\/thumbnails\/thumb_poi\.jpeg$/);

    jest.resetModules();
    process.env.SUPABASE_URL = 'https://std-project.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    transformers = require('../../utils/transformers');
    const [supaStation] = transformers.transformStationData([
      { id: 1, name: 'S1', brand: 'Shell', lat: 13.4, lng: 121.1, images: [{ filename: 'pic.jpeg', is_primary: true }] },
    ]);
    expect(supaStation.images[0].url).toContain('https://std-project.supabase.co/storage/v1/object/public/station-images/stations/pic.jpeg');
    expect(supaStation.images[0].thumbnailUrl).toContain('https://std-project.supabase.co/storage/v1/object/public/station-images/thumbnails/thumb_pic.jpeg');
  });
});
