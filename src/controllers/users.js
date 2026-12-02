import { getPaginatedUsers } from '../models/users.js';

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

        const result = await getPaginatedUsers(Number(pageValue), 10);

        return res.status(200).json(result);
    } catch (error) {
        console.error('Error fetching users:', error);

        return res.status(500).json({
            error: 'Failed to fetch users'
        });
    }
}

export function usersAdminPage(req, res) {
    return res.render('users-admin', {
        title: 'User Admin'
    });
}
