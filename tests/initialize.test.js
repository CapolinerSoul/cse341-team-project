
import { describe, expect, test, vi } from 'vitest';
import { initializeDatabase } from '../src/db/initialize.js';

describe('initializeDatabase', () => {
  test('preserves existing bookings', async () => {
    const collections = new Map();

    const database = {
      collection: vi.fn((name) => {
        if (!collections.has(name)) {
          collections.set(name, {
            deleteMany: vi.fn(),
            insertMany: vi.fn(),
            createIndex: vi.fn()
          });
        }

        return collections.get(name);
      })
    };

    await initializeDatabase(database);

    const bookings = collections.get('bookings');

    expect(bookings.deleteMany).not.toHaveBeenCalled();
    expect(bookings.createIndex).toHaveBeenCalledWith(
      { id: 1 },
      { unique: true }
    );
  });
});
