import { getBookingById } from '../models/bookings.js';

export default async function confirmationPage(req, res) {
    const { confirmationId } = req.params;
    const confirmation = await getBookingById(confirmationId);

    if (!confirmation) {
        return res.status(404).send('Booking not found');
    }

    return res.render('trips/confirm', {
        title: 'Trip Confirmation',
        confirmation
    });
}
