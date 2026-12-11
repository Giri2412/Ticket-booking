# Booking experience update

This feature adds a responsive reservation dashboard with All, Upcoming, Past and Cancelled filters. Each reservation has a human-readable reference, local event date/time, status, ticket count, total paid and a self-contained downloadable HTML receipt. It preserves the existing API contract and booking database.

The downloadable document is a receipt, **not an admission QR ticket**. No payment gateway or QR verifier is implemented, so it does not claim otherwise.

## Manual QA
1. Register and sign in; create and book a future event.
2. Open My bookings. Confirm reservation, total, date, status, and reference.
3. Use Download receipt and inspect the HTML file offline; print to PDF if desired.
4. Test filters with upcoming, past, and cancelled bookings.
5. Cancel an upcoming booking and confirm that its status updates and seats return.
6. Check mobile width and keyboard tab navigation.
