import mongoose from 'mongoose';

const passengerSchema = new mongoose.Schema({
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true }
}, { _id: false });

const bookingSchema = new mongoose.Schema({
    id: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    scheduleId: { type: String, required: true },
    tripId: { type: String, required: true, trim: true },
    ticketClass: { type: String, required: true, trim: true },
    selectedDay: { type: String, required: true, trim: true },
    passengers: {
        type: [passengerSchema],
        required: true,
        validate: {
            validator: (passengers) =>
                passengers.length >= 1 && passengers.length <= 8,
            message: 'A booking must have between 1 and 8 passengers.'
        }
    }
}, {
    collection: 'bookings',
    timestamps: false
});

export default mongoose.model('Booking', bookingSchema);
