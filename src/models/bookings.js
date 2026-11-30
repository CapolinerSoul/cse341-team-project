import Booking from './schemas/bookings.js';

export async function createBooking(bookingData) {
    const booking = await Booking.create(bookingData);
    return booking.toObject();
}

export async function getAllBookings() {
    return Booking.find({}).sort({ createdAt: -1 }).lean().exec();
}

export async function getBookingsByPassengerEmail(email) {
    return Booking.find({
        'passengers.email': { $regex: `^${escapeRegex(email)}$`, $options: 'i' }
    }).sort({ createdAt: -1 }).lean().exec();
}

export async function getBookingById(id) {
    return Booking.findOne({ id }).lean().exec();
}

export async function updateBookingById(id, updates) {
    return Booking.findOneAndUpdate(
        { id },
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
    ).lean().exec();
}

export async function deleteBookingById(id) {
    const result = await Booking.deleteOne({ id }).exec();
    return result.deletedCount > 0;
}

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
