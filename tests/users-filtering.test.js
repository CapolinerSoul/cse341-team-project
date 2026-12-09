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

describe('GET /api/users filtering', () => {
  let adminAgent;
  let customerRole;

  beforeEach(async () => {
    await Role.create([{ name: 'customer' }, { name: 'admin' }]);

    await registerAndLogin({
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

    customerRole = await Role.findOne({ name: 'customer' });

    await User.insertMany([
      {
        name: 'Alice Wonder',
        username: 'alice-wonder',
        email: 'alice@example.com'
      },
      {
        name: 'Bob Target',
        username: 'bob-plain',
        email: 'bob@example.com'
      },
      {
        name: 'Carol Plain',
        username: 'carol-target',
        email: 'carol@example.com'
      },
      {
        name: 'Dave Plain',
        username: 'dave-plain',
        email: 'dave@target-mail.com'
      }
    ].map((user) => ({
      ...user,
      passwordHash: 'not-a-real-hash',
      role: customerRole._id
    })));
  });

  test('filters by role and reports the available options', async () => {
    const response = await adminAgent
      .get('/api/users?role=admin').expect(200);

    expect(response.body.users.map((user) => user.username))
      .toEqual(['testadmin']);
    expect(response.body.pagination.total).toBe(1);
    expect(response.body.filters.roles).toEqual(['admin', 'customer']);
    expect(response.body.query).toEqual({ role: 'admin', search: '' });
  });

  test('matches a keyword in names, usernames, or emails case-insensitively', async () => {
    const response = await adminAgent
      .get('/api/users').query({ search: 'TARGET' }).expect(200);

    expect(response.body.users.map((user) => user.username))
      .toEqual(['bob-plain', 'carol-target', 'dave-plain']);
    expect(response.body.pagination.total).toBe(3);
  });

  test('combines role and keyword filters before pagination', async () => {
    const adminRole = await Role.findOne({ name: 'admin' });

    await User.insertMany([
      ...Array.from({ length: 13 }, (_, index) => ({
        name: `Bulkkeyword Fixture ${index + 1}`,
        username: `bulk-user-${String(index + 1).padStart(2, '0')}`,
        email: `bulk-user-${String(index + 1).padStart(2, '0')}@example.com`,
        passwordHash: 'not-a-real-hash',
        role: customerRole._id
      })),
      {
        name: 'Bulkkeyword Decoy',
        username: 'aaa-decoy-admin',
        email: 'decoy@example.com',
        passwordHash: 'not-a-real-hash',
        role: adminRole._id
      }
    ]);

    const usernames = [];

    for (const page of [1, 2]) {
      const response = await adminAgent.get('/api/users').query({
        page, role: 'customer', search: 'bulkkeyword'
      }).expect(200);

      expect(response.body.users).toHaveLength(page === 1 ? 10 : 3);
      expect(response.body.pagination).toEqual({
        page, limit: 10, total: 13, totalPages: 2
      });
      expect(response.body.query).toEqual({
        role: 'customer', search: 'bulkkeyword'
      });
      usernames.push(...response.body.users.map((user) => user.username));
    }

    expect(usernames).toEqual(Array.from(
      { length: 13 },
      (_, index) => `bulk-user-${String(index + 1).padStart(2, '0')}`
    ));
  });

  test('returns every customer with pagination metadata when filtering by role', async () => {
    const response = await adminAgent
      .get('/api/users?role=customer').expect(200);

    expect(response.body.users.map((user) => user.username)).toEqual([
      'alice-wonder', 'bob-plain', 'carol-target',
      'dave-plain', 'testcustomer'
    ]);
    expect(response.body.users.every((user) => user.role === 'customer'))
      .toBe(true);
    expect(response.body.pagination).toEqual({
      page: 1, limit: 10, total: 5, totalPages: 1
    });
    expect(response.body.query).toEqual({ role: 'customer', search: '' });
  });

  test('returns no users and empty-page metadata for an unmatched keyword', async () => {
    const response = await adminAgent
      .get('/api/users').query({ search: 'zz-no-such-user' }).expect(200);

    expect(response.body.users).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 1, limit: 10, total: 0, totalPages: 0
    });
    expect(response.body.query).toEqual({
      role: 'all', search: 'zz-no-such-user'
    });
  });

  test('returns no users when the role and keyword match different people', async () => {
    const response = await adminAgent.get('/api/users').query({
      role: 'admin', search: 'alice'
    }).expect(200);

    expect(response.body.users).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 1, limit: 10, total: 0, totalPages: 0
    });
    expect(response.body.query).toEqual({ role: 'admin', search: 'alice' });
  });

  test('treats regular expression characters as literal keywords', async () => {
    const response = await adminAgent
      .get('/api/users').query({ search: '.*' }).expect(200);

    expect(response.body.users).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 1, limit: 10, total: 0, totalPages: 0
    });
  });

  test('trims filter values and reports the applied query', async () => {
    const response = await adminAgent.get('/api/users').query({
      role: ' customer ', search: ' ALICE '
    }).expect(200);

    expect(response.body.users.map((user) => user.username))
      .toEqual(['alice-wonder']);
    expect(response.body.query).toEqual({
      role: 'customer', search: 'ALICE'
    });
  });

  test('returns an empty first page for unknown roles', async () => {
    const response = await adminAgent
      .get('/api/users?role=ghost&page=99').expect(200);

    expect(response.body.users).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 1, limit: 10, total: 0, totalPages: 0
    });
  });

  test('allows all and blank filters', async () => {
    for (const query of [
      { role: 'all', search: '' },
      { role: ' ', search: ' ' }
    ]) {
      const response = await adminAgent
        .get('/api/users').query(query).expect(200);

      expect(response.body.users).toHaveLength(6);
      expect(response.body.query).toEqual({ role: 'all', search: '' });
    }
  });

  test('rejects repeated and overly long filter parameters', async () => {
    for (const field of ['role', 'search']) {
      await adminAgent.get(`/api/users?${field}=a&${field}=b`).expect(400);

      const maxLength = field === 'search' ? 200 : 100;
      const response = await adminAgent.get('/api/users')
        .query({ [field]: 'x'.repeat(maxLength + 1) }).expect(400);
      expect(response.body.error).toBe(
        `${field} must be a single string of at most ${maxLength} characters`
      );
    }
  });
});
