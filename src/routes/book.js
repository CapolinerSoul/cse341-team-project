import { getDb } from '../db/connect.js';
import { generateConfirmationCode } from '../includes/helpers.js';
import { createBooking } from '../models/bookings.js';

const bookingPage = async (req, res) => {
    const { scheduleId } = req.params;

    const db = getDb();
    const schedule = await db.collection('schedules').findOne({ id: Number(scheduleId) });

    if (!schedule) {
        return res.status(404).send('Schedule not found');
    }

    const trip = await db.collection('trips').findOne({ id: schedule.tripId });

    if (!trip) {
        return res.status(404).send('Trip not found');
    }

    const ticketClasses = await db.collection('ticketClasses').find({}).toArray();
    const ticketOptions = ticketClasses.map((ticketClass) => ({
        class: ticketClass.class,
        name: ticketClass.name,
        price: trip.distance * ticketClass.pricePerKm,
        amenities: ticketClass.amenities,
        description: ticketClass.description
    }));

    return res.render('trips/book', {
        title: 'Book Trip',
        schedule,
        ticketOptions
    });
};

const processBookingRequest = async (req, res) => {
    try {
        const { scheduleId, tripId, ticketClass, selectedDay } = req.body;
        const rawPassengers = req.body.passengers;
        const passengers = Array.isArray(rawPassengers)
            ? rawPassengers
            : rawPassengers ? [rawPassengers] : [];

        if (!scheduleId || !tripId || !ticketClass || !selectedDay ||
            passengers.length < 1 || passengers.length > 8) {
            return res.status(400).send('Invalid booking details');
        }

        const booking = await createBooking({
            id: generateConfirmationCode(),
            createdAt: new Date(),
            scheduleId: String(scheduleId),
            tripId,
            ticketClass,
            selectedDay,
            passengers
        });

        return res.redirect(`/trips/confirmation/${booking.id}`);
    } catch (error) {
        console.error('Error creating booking:', error);
        return res.status(400).send('Unable to create booking. Please check your details.');
    }
};

export { bookingPage, processBookingRequest };
