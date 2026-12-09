import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { Role } from '../src/models/schemas/roles.js';
import { User } from '../src/models/schemas/users.js';
import { getDb } from '../src/db/connect.js';

const registerAndLogin = async ({ name, username, email, role }) => {
  const agent = request.agent(app);
  const password = 'TestPassword123!';

  await agent
    .post('/register')
    .type('form')
    .send({ name, username, email, password })
    .expect(302);

  if (role === 'admin') {
    const adminRole = await Role.findOne({ name: 'admin' });
    await User.updateOne({ email }, { role: adminRole._id });
  }

  await agent
    .post('/login')
    .type('form')
    .send({ email, password })
    .expect(302)
    .expect('Location', '/');

  return agent;
};

describe('trip admin API', () => {
  let customerAgent;
  let adminAgent;

  beforeEach(async () => {
    await Role.create([{ name: 'customer' }, { name: 'admin' }]);

    customerAgent = await registerAndLogin({
      name: 'Test Customer',
      username: 'testcustomer',
      email: 'customer@example.com',
      role: 'customer'
    });

    adminAgent = await registerAndLogin({
      name: 'Test Admin',
      username: 'testadmin',
      email: 'admin@example.com',
      role: 'admin'
    });
  });

  test('rejects signed-out and non-admin modification requests', async () => {
    const trips = getDb().collection('trips');
    const before = await trips.find({}).sort({ id: 1 }).toArray();

    for (const method of ['put', 'delete']) {
      const signedOut = await request(app)[method]('/api/trips/alpine-panorama')
        .send({ name: 'Unauthorized change' }).expect(401);
      expect(signedOut.body).toEqual({ message: 'Authentication required' });
      expect(await trips.find({}).sort({ id: 1 }).toArray()).toEqual(before);

      const customer = await customerAgent[method]('/api/trips/alpine-panorama')
        .send({ name: 'Unauthorized change' }).expect(403);
      expect(customer.body).toEqual({ message: 'Forbidden' });
      expect(await trips.find({}).sort({ id: 1 }).toArray()).toEqual(before);
    }
  });

  test('an admin can update a trip', async () => {
    const trips = getDb().collection('trips');
    const original = await trips.findOne({ id: 'alpine-panorama' });
    const otherTrips = await trips.find({ id: { $ne: 'alpine-panorama' } })
      .sort({ id: 1 }).toArray();
    const response = await adminAgent
      .put('/api/trips/alpine-panorama')
      .send({
        name: 'Alpine Panorama Deluxe',
        startStation: 'toyama',
        endStation: 'nagoya',
        distance: 200,
        operatingMonths: [5, 6, 7]
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: 'alpine-panorama',
      name: 'Alpine Panorama Deluxe',
      startStation: 'toyama',
      endStation: 'nagoya',
      distance: 200,
      operatingMonths: [5, 6, 7]
    });
    const stored = await trips.findOne({ id: 'alpine-panorama' });
    expect(stored).toEqual({
      ...original,
      name: 'Alpine Panorama Deluxe',
      startStation: 'toyama',
      endStation: 'nagoya',
      distance: 200,
      operatingMonths: [5, 6, 7]
    });
    expect(response.body).toEqual({ ...stored, _id: stored._id.toString() });
    expect(await trips.countDocuments()).toBe(6);
    expect(await trips.find({ id: { $ne: 'alpine-panorama' } })
      .sort({ id: 1 }).toArray()).toEqual(otherTrips);
  });

  test('rejects invalid trip updates', async () => {
    const trips = getDb().collection('trips');
    const before = await trips.find({}).sort({ id: 1 }).toArray();

    for (const body of [{ distance: -5 }, { operatingMonths: [0, 13] }, {}]) {
      const response = await adminAgent.put('/api/trips/alpine-panorama')
        .send(body).expect(400);
      expect(response.body).toEqual({ error: 'No valid trip fields were provided' });
      expect(await trips.find({}).sort({ id: 1 }).toArray()).toEqual(before);
    }

    const missing = await adminAgent
      .put('/api/trips/missing-trip')
      .send({ name: 'Missing' })
      .expect(404);
    expect(missing.body).toEqual({ error: 'Trip not found' });
    expect(await trips.find({}).sort({ id: 1 }).toArray()).toEqual(before);
  });

  test('an admin can delete a trip', async () => {
    const trips = getDb().collection('trips');
    expect(await trips.findOne({ id: 'alpine-panorama' })).not.toBeNull();
    const remaining = await trips.find({ id: { $ne: 'alpine-panorama' } })
      .sort({ id: 1 }).toArray();

    const response = await adminAgent.delete('/api/trips/alpine-panorama').expect(204);
    expect(response.text).toBe('');
    expect(await trips.findOne({ id: 'alpine-panorama' })).toBeNull();
    expect(await trips.countDocuments()).toBe(5);
    expect(await trips.find({}).sort({ id: 1 }).toArray()).toEqual(remaining);

    const missing = await adminAgent.delete('/api/trips/alpine-panorama').expect(404);
    expect(missing.body).toEqual({ error: 'Trip not found' });
    expect(await trips.find({}).sort({ id: 1 }).toArray()).toEqual(remaining);
    await request(app).get('/api/trips/alpine-panorama').expect(404);
  });

  test('returns the stations used by the trip edit form', async () => {
    const response = await adminAgent.get('/api/stations');

    expect(response.status).toBe(200);
    expect(response.body.stations.length).toBeGreaterThan(0);
    expect(response.body.stations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'nagoya', name: 'Nagoya Station' })
      ])
    );
  });

  test('trip admin page requires the admin role', async () => {
    await request(app)
      .get('/admin/trips')
      .expect(302)
      .expect('Location', '/login');

    await customerAgent.get('/admin/trips').expect(403);
    await adminAgent.get('/admin/trips').expect(200);
  });

  
test('booking admin page requires a signed-in user', async () => {
    await request(app)
        .get('/admin/bookings')
        .expect(302)
        .expect('Location', '/login');

    await customerAgent.get('/admin/bookings').expect(200);
    await adminAgent.get('/admin/bookings').expect(200);
});
});
