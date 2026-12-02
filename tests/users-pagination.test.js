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

describe('GET /api/users pagination', () => {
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

    const customerRole = await Role.findOne({ name: 'customer' });

    // 19 extra users plus the two accounts above makes 21 in total.
    await User.insertMany(Array.from({ length: 19 }, (_, index) => ({
      name: `Pagination User ${index + 1}`,
      username: `pagination-user-${String(index + 1).padStart(2, '0')}`,
      email: `pagination-user-${String(index + 1).padStart(2, '0')}@example.com`,
      passwordHash: 'not-a-real-hash',
      role: customerRole._id
    })));
  });

  test('rejects signed-out and non-admin requests', async () => {
    await request(app).get('/api/users').expect(401);
    await customerAgent.get('/api/users').expect(403);
  });

  test('returns 21 distinct users across pages of 10, 10, and 1', async () => {
    const usernames = [];

    for (const page of [1, 2, 3]) {
      const response = await adminAgent
        .get(`/api/users?page=${page}`).expect(200);

      expect(response.body.users).toHaveLength(page === 3 ? 1 : 10);
      expect(response.body.pagination).toEqual({
        page, limit: 10, total: 21, totalPages: 3
      });
      expect(response.body.sort).toBe('username');
      usernames.push(...response.body.users.map((user) => user.username));
    }

    expect(new Set(usernames).size).toBe(21);
    expect(usernames).toEqual([...usernames].sort());
  });

  test('sorts by username and never exposes password hashes', async () => {
    const response = await adminAgent.get('/api/users?page=1').expect(200);

    expect(response.body.users[0]).toEqual({
      id: expect.any(String),
      name: 'Pagination User 1',
      username: 'pagination-user-01',
      email: 'pagination-user-01@example.com',
      role: 'customer'
    });

    for (const user of response.body.users) {
      expect(user).not.toHaveProperty('passwordHash');
    }
  });

  test('defaults to page 1 when no page is given', async () => {
    const response = await adminAgent.get('/api/users').expect(200);

    expect(response.body.users).toHaveLength(10);
    expect(response.body.pagination.page).toBe(1);
  });

  test('clamps requests beyond the last page', async () => {
    const response = await adminAgent.get('/api/users?page=999').expect(200);

    expect(response.body.pagination.page).toBe(3);
    expect(response.body.users).toHaveLength(1);
  });

  test('rejects invalid page parameters', async () => {
    for (const query of [
      'page=0', 'page=-1', 'page=1.5', 'page=abc', 'page=',
      'page=9007199254740992', 'page=1&page=2'
    ]) {
      const response = await adminAgent.get(`/api/users?${query}`)
        .expect(400);
      expect(response.body.error).toBe('Page must be a positive integer');
    }
  });
});

describe('GET /users admin page', () => {
  beforeEach(async () => {
    await Role.create([{ name: 'customer' }, { name: 'admin' }]);
  });

  test('redirects signed-out visitors to the login page', async () => {
    await request(app)
      .get('/users')
      .expect(302)
      .expect('Location', '/login');
  });

  test('denies non-admin users', async () => {
    const customerAgent = await registerAndLogin({
      name: 'Test Customer',
      username: 'testcustomer',
      email: 'customer@example.com',
      role: 'customer'
    });

    await customerAgent.get('/users').expect(403);
  });

  test('renders the user admin page for admins', async () => {
    const adminAgent = await registerAndLogin({
      name: 'Test Admin',
      username: 'testadmin',
      email: 'admin@example.com',
      role: 'admin'
    });

    const response = await adminAgent.get('/users').expect(200);

    expect(response.text).toContain('User Admin');
    expect(response.text).toContain('/js/users-admin.js');
  });
});
