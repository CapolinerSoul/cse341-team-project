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

const findCustomer = async () => {
  return User.findOne({ username: 'testcustomer' }).lean();
};

describe('users write API', () => {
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

  describe('POST /register', () => {
    test('creates a customer account with a hashed password', async () => {
      await request(app)
        .post('/register')
        .type('form')
        .send({
          name: 'New Person',
          username: 'NewPerson',
          email: 'New.Person@Example.com',
          password: 'AnotherPassword123!'
        })
        .expect(302)
        .expect('Location', '/login');

      const stored = await User.findOne({ username: 'newperson' }).lean();
      const customerRole = await Role.findOne({ name: 'customer' }).lean();

      expect(stored).toMatchObject({
        name: 'New Person',
        username: 'newperson',
        email: 'new.person@example.com'
      });
      expect(stored.role).toEqual(customerRole._id);
      expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/);
      expect(stored.passwordHash).not.toContain('AnotherPassword123!');
    });

    test('rejects a duplicate email or username without creating a user', async () => {
      // Dropping the test database removes the unique indexes, so
      // restore them before checking the duplicate-account behavior.
      await User.createIndexes();
      const before = await User.countDocuments();

      const response = await request(app)
        .post('/register')
        .type('form')
        .send({
          name: 'Duplicate Customer',
          username: 'testcustomer',
          email: 'other@example.com',
          password: 'AnotherPassword123!'
        })
        .expect(409);

      expect(response.text).toContain('already exists');
      expect(await User.countDocuments()).toBe(before);
    });

    test('rejects a short password without creating a user', async () => {
      await request(app)
        .post('/register')
        .type('form')
        .send({
          name: 'Short Password',
          username: 'shortpassword',
          email: 'short@example.com',
          password: 'short'
        })
        .expect(400);

      expect(await User.findOne({ email: 'short@example.com' })).toBeNull();
    });
  });

  describe('PUT /api/users/:id', () => {
    test('rejects signed-out and non-admin update requests', async () => {
      const before = await findCustomer();

      const signedOut = await request(app)
        .put(`/api/users/${before._id}`)
        .send({ name: 'Unauthorized change' })
        .expect(401);
      expect(signedOut.body).toEqual({ message: 'Authentication required' });

      const customer = await customerAgent
        .put(`/api/users/${before._id}`)
        .send({ name: 'Unauthorized change' })
        .expect(403);
      expect(customer.body).toEqual({ message: 'Forbidden' });

      expect(await findCustomer()).toEqual(before);
    });

    test('an admin can update profile fields and the change is saved', async () => {
      const before = await findCustomer();

      const response = await adminAgent
        .put(`/api/users/${before._id}`)
        .send({
          name: 'Renamed Customer',
          username: 'Renamed-Customer',
          email: 'Renamed@Example.com'
        })
        .expect(200)
        .expect('Content-Type', /json/);

      expect(response.body).toEqual({
        id: before._id.toString(),
        name: 'Renamed Customer',
        username: 'renamed-customer',
        email: 'renamed@example.com',
        role: 'customer'
      });

      const stored = await User.findById(before._id).lean();
      expect(stored).toMatchObject({
        name: 'Renamed Customer',
        username: 'renamed-customer',
        email: 'renamed@example.com'
      });
      expect(stored.passwordHash).toBe(before.passwordHash);
      expect(stored.role).toEqual(before.role);
    });

    test('an admin can change a user role by role name', async () => {
      const before = await findCustomer();

      const response = await adminAgent
        .put(`/api/users/${before._id}`)
        .send({ role: 'admin' })
        .expect(200);

      expect(response.body.role).toBe('admin');

      const adminRole = await Role.findOne({ name: 'admin' }).lean();
      const stored = await User.findById(before._id).lean();
      expect(stored.role).toEqual(adminRole._id);
    });

    test('rejects updates without valid fields or with unknown roles', async () => {
      const before = await findCustomer();

      const empty = await adminAgent
        .put(`/api/users/${before._id}`)
        .send({})
        .expect(400);
      expect(empty.body).toEqual({
        error: 'No valid user fields were provided'
      });

      const blank = await adminAgent
        .put(`/api/users/${before._id}`)
        .send({ name: '   ' })
        .expect(400);
      expect(blank.body).toEqual({
        error: 'name must be a non-empty string'
      });

      const ghost = await adminAgent
        .put(`/api/users/${before._id}`)
        .send({ role: 'ghost' })
        .expect(400);
      expect(ghost.body).toEqual({ error: 'Unknown role name' });

      expect(await findCustomer()).toEqual(before);
    });

    test('rejects an update that duplicates another user email', async () => {
      // Dropping the test database removes the unique indexes, so
      // restore them before checking the duplicate-email behavior.
      await User.createIndexes();
      const before = await findCustomer();

      const response = await adminAgent
        .put(`/api/users/${before._id}`)
        .send({ email: 'admin@example.com' })
        .expect(409);

      expect(response.body).toEqual({
        error: 'A user with that email or username already exists'
      });
      expect(await findCustomer()).toEqual(before);
    });

    test('returns a JSON 404 for unknown and malformed user ids', async () => {
      for (const id of ['0123456789abcdef01234567', 'not-a-mongo-id']) {
        const response = await adminAgent
          .put(`/api/users/${id}`)
          .send({ name: 'Missing User' })
          .expect(404);
        expect(response.body).toEqual({ error: 'User not found' });
      }
    });
  });

  describe('DELETE /api/users/:id', () => {
    test('rejects signed-out and non-admin delete requests', async () => {
      const before = await findCustomer();

      const signedOut = await request(app)
        .delete(`/api/users/${before._id}`)
        .expect(401);
      expect(signedOut.body).toEqual({ message: 'Authentication required' });

      const customer = await customerAgent
        .delete(`/api/users/${before._id}`)
        .expect(403);
      expect(customer.body).toEqual({ message: 'Forbidden' });

      expect(await findCustomer()).toEqual(before);
    });

    test('an admin can delete a user and only that user is removed', async () => {
      const before = await findCustomer();
      const totalBefore = await User.countDocuments();

      const response = await adminAgent
        .delete(`/api/users/${before._id}`)
        .expect(204);

      expect(response.text).toBe('');
      expect(await User.findById(before._id)).toBeNull();
      expect(await User.countDocuments()).toBe(totalBefore - 1);
      expect(await User.findOne({ username: 'testadmin' })).not.toBeNull();

      const repeat = await adminAgent
        .delete(`/api/users/${before._id}`)
        .expect(404);
      expect(repeat.body).toEqual({ error: 'User not found' });
    });

    test('returns a JSON 404 for a malformed user id', async () => {
      const totalBefore = await User.countDocuments();

      const response = await adminAgent
        .delete('/api/users/not-a-mongo-id')
        .expect(404);

      expect(response.body).toEqual({ error: 'User not found' });
      expect(await User.countDocuments()).toBe(totalBefore);
    });
  });
});
