
import { getBookingsByPassengerEmail } from '../models/bookings.js';

export const dashboardPage = async (req, res, next) => {
    try {
        const bookings = await getBookingsByPassengerEmail(req.user.email);

        return res.render('dashboard', {
            title: 'My Dashboard',
            bookings
        });
    } catch (error) {
        return next(error);
    }
};
