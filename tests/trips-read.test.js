import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import seededTrips from '../src/db/seeds/trips.json' with { type: 'json' };

// The MongoDB seeder adds _id to its input objects; keep public expectations separate.
const expectedTrips = JSON.parse(JSON.stringify(seededTrips));

// tests/setup.js connects to MongoMemoryServer and reseeds before each test.
describe('public trips read API', () => {
  test('returns every seeded trip and its public fields without login', async () => {
    const response = await request(app).get('/api/trips')
      .expect(200).expect('Content-Type', /json/);

    expect(response.body.trips).toHaveLength(6);
    expect(response.body.trips.map((trip) => trip.id).sort()).toEqual([
      'alpine-panorama', 'coastal-breeze', 'gorge-explorer',
      'romantic-gorge', 'sakura-valley', 'winter-wetlands'
    ]);
    for (const seededTrip of expectedTrips) {
      expect(response.body.trips.find((trip) => trip.id === seededTrip.id))
        .toMatchObject(seededTrip);
    }
    expect(response.body).not.toHaveProperty('pagination');
  });

  test('returns one trip by its seeded string id without login', async () => {
    const response = await request(app).get('/api/trips/alpine-panorama')
      .expect(200).expect('Content-Type', /json/);

    expect(response.body).toMatchObject({
      ...expectedTrips.find((trip) => trip.id === 'alpine-panorama'),
      id: 'alpine-panorama',
      name: 'Alpine Panorama Express',
      region: 'central',
      startStation: 'nagoya',
      endStation: 'toyama',
      distance: 180,
      bestSeason: 'autumn'
    });
    expect(response.body).not.toHaveProperty('trips');
  });

  test('returns a JSON 404 for an unknown trip id', async () => {
    const response = await request(app).get('/api/trips/missing-trip')
      .expect(404).expect('Content-Type', /json/);

    expect(response.body).toEqual({ error: 'Trip not found' });
  });

  test('returns an empty list when the temporary collection has no trips', async () => {
    await getDb().collection('trips').deleteMany({});

    const response = await request(app).get('/api/trips')
      .expect(200).expect('Content-Type', /json/);

    expect(response.body).toEqual({ trips: [] });
  });
});
