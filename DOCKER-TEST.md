# Isolated feature testing
Create a local .env with JWT_SECRET set to a random secret (openssl rand -hex 32). Never commit secrets. Optionally set Razorpay test keys.
Run docker compose up --build -d, open http://localhost:8080 and http://localhost:8000/docs.
Run docker compose exec backend pytest -q.
Check registration, login, 12 demo events, seat selection, booking, favorites, profile, cancellation, admin analytics, QR and test payments. Use docker compose logs for errors.
Do not use production data or live payment keys. Stop with docker compose down. The named volume persists.
