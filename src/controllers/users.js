import {
    getPaginatedUsers,
    getPublicUserById
} from '../models/users.js';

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

export function usersAdminPage(req, res) {
    return res.render('users-admin', {
        title: 'User Admin'
    });
}
