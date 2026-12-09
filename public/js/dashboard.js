
const loadDashboardBookings = async () => {
    const loadingElement = document.getElementById('dashboard-bookings-loading');
    const errorElement = document.getElementById('dashboard-bookings-error');
    const emptyElement = document.getElementById('dashboard-bookings-empty');
    const listElement = document.getElementById('dashboard-bookings-list');

    try {
        const response = await fetch('/api/bookings');

        if (response.status === 401) {
            window.location.href = '/login';
            return;
        }

        if (!response.ok) {
            throw new Error(`Failed to load bookings (${response.status})`);
        }

        const payload = await response.json();
        const bookings = Array.isArray(payload.bookings)
            ? payload.bookings
            : [];

        if (bookings.length === 0) {
            emptyElement.hidden = false;
            return;
        }

        const fragment = document.createDocumentFragment();

        bookings.forEach((booking) => {
            const card = document.createElement('article');
            card.className = 'booking-card';

            const heading = document.createElement('h3');
            heading.textContent = booking.tripId || 'Booking';

            const bookingId = document.createElement('p');
            bookingId.textContent = `Booking ID: ${booking.id}`;

            const travelDate = document.createElement('p');
            travelDate.textContent = `Travel Date: ${booking.selectedDay}`;

            const ticketClass = document.createElement('p');
            ticketClass.textContent = `Ticket Class: ${booking.ticketClass}`;

            const passengers = document.createElement('p');
            const passengerCount = Array.isArray(booking.passengers)
                ? booking.passengers.length
                : 0;
            passengers.textContent = `Passengers: ${passengerCount}`;

            card.append(
                heading,
                bookingId,
                travelDate,
                ticketClass,
                passengers
            );

            fragment.appendChild(card);
        });

        listElement.replaceChildren(fragment);
    } catch (error) {
        console.error('Error loading dashboard bookings:', error);
        errorElement.textContent =
            'Unable to load your bookings right now. Please try again.';
        errorElement.hidden = false;
    } finally {
        loadingElement.hidden = true;
    }
};

document.addEventListener('DOMContentLoaded', loadDashboardBookings);
