import {
    getPaginatedUsers,
    getPublicUserById,
    updateUserById,
    deleteUserById
} from '../models/users.js';
import { Role } from '../models/schemas/roles.js';

export async function getUsers(req, res) {
    try {
        const pageValue = req.query.page ?? '1';

        if (typeof pageValue !== 'string'
            || !/^[1-9]\d*$/.test(pageValue)
            || !Number.isSafeInteger(Number(pageValue))) {
            return res.status(400).json({
                error: 'Page must be a positive integer'
            });
        }

        const filters = {};

        for (const field of ['role', 'search']) {
            const value = req.query[field];

            if (value === undefined) {
                continue;
            }

            const maxLength = field === 'search' ? 200 : 100;

            if (typeof value !== 'string'
                || value.trim().length > maxLength) {
                return res.status(400).json({
                    error: `${field} must be a single string of at most ${maxLength} characters`
                });
            }

            filters[field] = value.trim();
        }

        const result = await getPaginatedUsers(Number(pageValue), 10, filters);

        return res.status(200).json(result);
    } catch (error) {
        console.error('Error fetching users:', error);

        return res.status(500).json({
            error: 'Failed to fetch users'
        });
    }
}

export async function getUser(req, res) {
    try {
        const user = await getPublicUserById(req.params.id);

        if (!user) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        return res.status(200).json(user);
    } catch (error) {
        console.error('Error fetching user:', error);

        return res.status(500).json({
            error: 'Failed to fetch user'
        });
    }
}

export async function updateUser(req, res) {
    try {
        const updates = {};

        for (const field of ['name', 'username', 'email']) {
            const value = req.body[field];

            if (value === undefined) {
                continue;
            }

            if (typeof value !== 'string' || !value.trim()) {
                return res.status(400).json({
                    error: `${field} must be a non-empty string`
                });
            }

            updates[field] = value.trim();
        }

        if (req.body.role !== undefined) {
            const value = req.body.role;

            if (typeof value !== 'string' || !value.trim()) {
                return res.status(400).json({
                    error: 'role must be a non-empty string'
                });
            }

            const role = await Role.findOne({ name: value.trim() }).lean();

            if (!role) {
                return res.status(400).json({
                    error: 'Unknown role name'
                });
            }

            updates.role = role._id;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                error: 'No valid user fields were provided'
            });
        }

        const user = await updateUserById(req.params.id, updates);

        if (!user) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        return res.status(200).json(user);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                error: 'A user with that email or username already exists'
            });
        }

        console.error('Error updating user:', error);

        return res.status(500).json({
            error: 'Failed to update user'
        });
    }
}

export async function deleteUser(req, res) {
    try {
        const deleted = await deleteUserById(req.params.id);

        if (!deleted) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        return res.status(204).send();
    } catch (error) {
        console.error('Error deleting user:', error);

        return res.status(500).json({
            error: 'Failed to delete user'
        });
    }
}

export function usersAdminPage(req, res) {
    return res.render('users-admin', {
        title: 'User Admin'
    });
}
