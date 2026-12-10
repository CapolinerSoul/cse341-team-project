import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { Role } from '../src/models/schemas/roles.js';
import { User } from '../src/models/schemas/users.js';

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

describe('users read API', () => {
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

  describe('GET /api/users', () => {
    test('requires authentication for signed-out visitors', async () => {
      const response = await request(app).get('/api/users')
        .expect(401).expect('Content-Type', /json/);

      expect(response.body).toEqual({ message: 'Authentication required' });
    });

    test('denies standard signed-in users', async () => {
      const response = await customerAgent.get('/api/users')
        .expect(403).expect('Content-Type', /json/);

      expect(response.body).toEqual({ message: 'Forbidden' });
    });

    test('returns every registered user to an admin', async () => {
      const response = await adminAgent.get('/api/users')
        .expect(200).expect('Content-Type', /json/);

      expect(response.body.users).toHaveLength(2);
      expect(response.body.users.map((user) => user.username))
        .toEqual(['testadmin', 'testcustomer']);
      expect(response.body.users.find(
        (user) => user.username === 'testcustomer'
      )).toEqual({
        id: expect.any(String),
        name: 'Test Customer',
        username: 'testcustomer',
        email: 'customer@example.com',
        role: 'customer'
      });
      expect(response.body.pagination).toEqual({
        page: 1, limit: 10, total: 2, totalPages: 1
      });
    });

    test('never exposes password hashes or other authentication data', async () => {
      const response = await adminAgent.get('/api/users').expect(200);

      for (const user of response.body.users) {
        expect(Object.keys(user).sort())
          .toEqual(['email', 'id', 'name', 'role', 'username']);
        expect(user).not.toHaveProperty('passwordHash');
        expect(JSON.stringify(user)).not.toMatch(/\$2[aby]\$/);
      }
    });
  });

  describe('GET /api/users/:id', () => {
    const findCustomerId = async () => {
      const customer = await User.findOne({
        email: 'customer@example.com'
      }).lean();

      return customer._id.toString();
    };

    test('requires authentication for signed-out visitors', async () => {
      const response = await request(app)
        .get(`/api/users/${await findCustomerId()}`)
        .expect(401).expect('Content-Type', /json/);

      expect(response.body).toEqual({ message: 'Authentication required' });
    });

    test('denies standard signed-in users, even for their own record', async () => {
      const response = await customerAgent
        .get(`/api/users/${await findCustomerId()}`)
        .expect(403).expect('Content-Type', /json/);

      expect(response.body).toEqual({ message: 'Forbidden' });
    });

    test('returns one user without authentication data to an admin', async () => {
      const customerId = await findCustomerId();

      const response = await adminAgent
        .get(`/api/users/${customerId}`)
        .expect(200).expect('Content-Type', /json/);

      expect(response.body).toEqual({
        id: customerId,
        name: 'Test Customer',
        username: 'testcustomer',
        email: 'customer@example.com',
        role: 'customer'
      });
      expect(response.body).not.toHaveProperty('passwordHash');
    });

    test('returns a JSON 404 for an unknown user id', async () => {
      const missingId = '0123456789abcdef01234567';

      const response = await adminAgent
        .get(`/api/users/${missingId}`)
        .expect(404).expect('Content-Type', /json/);

      expect(response.body).toEqual({ error: 'User not found' });
    });

    test('returns a JSON 404 for a malformed user id', async () => {
      const response = await adminAgent
        .get('/api/users/not-a-mongo-id')
        .expect(404).expect('Content-Type', /json/);

      expect(response.body).toEqual({ error: 'User not found' });
    });
  });
});
