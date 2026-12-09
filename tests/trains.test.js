import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { Role } from '../src/models/schemas/roles.js';

describe('GET /api/trains', () => {
  let agent;

  beforeEach(async () => {
    await Role.create({ name: 'customer' });

    // Keep the login session cookie for subsequent requests.
    agent = request.agent(app);

    await agent
      .post('/register')
      .type('form')
      .send({
        name: 'Test Customer',
        username: 'testcustomer',
        email: 'customer@example.com',
        password: 'TestPassword123!'
      })
      .expect(302)
      .expect('Location', '/login');

    await agent
      .post('/login')
      .type('form')
      .send({
        email: 'customer@example.com',
        password: 'TestPassword123!'
      })
      .expect(302)
      .expect('Location', '/');
  });

  test('rejects signed-out requests with JSON', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(401);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toEqual({ message: 'Authentication required' });
  });

  test('returns a successful JSON response', async () => {
    const response = await agent.get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toHaveProperty('trains');
    expect(response.body.trains).toBeInstanceOf(Array);
  });

  test('returns the trains from the starter data', async () => {
    const response = await agent.get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(4);
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'series-e353',
          name: 'Series E353 Limited Express',
          powerSource: 'Electric'
        })
      ])
    );
  });

  test('returns a train added to the test database', async () => {
    await getDb().collection('trains').insertOne({
      id: 'test-express',
      name: 'Test Express',
      operator: 'Test Railway'
    });

    const response = await agent.get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'test-express',
          name: 'Test Express'
        })
      ])
    );
  });
  const insertTestTrains = async () => {
    const trains = Array.from({ length: 21 }, (_, index) => {
      const number = String(index + 1).padStart(2, '0');

      return {
        id: `test-train-${number}`,
        name: `Test Train ${number}`,
        operator: 'Test Railway'
      };
    });

    const trainsCollection = getDb().collection('trains');
    await trainsCollection.deleteMany({});
    await trainsCollection.insertMany(trains);
  };

  test('returns the first page with pagination metadata', async () => {
    await insertTestTrains();

    const response = await agent.get('/api/trains?page=1&limit=10');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(10);
    expect(response.body.trains[0].id).toBe('test-train-01');
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 21,
      totalPages: 3
    });
  });

  test('returns the second page without repeating first-page trains', async () => {
    await insertTestTrains();

    const response = await agent.get('/api/trains?page=2&limit=10');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(10);
    expect(response.body.trains[0].id).toBe('test-train-11');
    expect(response.body.trains[9].id).toBe('test-train-20');
    expect(response.body.pagination.page).toBe(2);
  });

  test('returns the remaining trains on the last page', async () => {
    await insertTestTrains();

    const response = await agent.get('/api/trains?page=3&limit=10');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(1);
    expect(response.body.trains[0].id).toBe('test-train-21');
  });

  test('rejects invalid pagination parameters', async () => {
    const invalidPage = await agent.get('/api/trains?page=0');
    const invalidLimit = await agent.get('/api/trains?limit=51');

    expect(invalidPage.status).toBe(400);
    expect(invalidLimit.status).toBe(400);
  });

  test('clamps requests beyond the last page to the final page', async () => {
    await insertTestTrains();

    const response = await agent.get('/api/trains?page=99&limit=10');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(1);
    expect(response.body.pagination.page).toBe(3);
  });

  test('returns an empty array when there are no trains', async () => {
    await getDb().collection('trains').deleteMany({});

    const response = await agent.get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0
    });
  });
});
