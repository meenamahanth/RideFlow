# RideFlow Express REST API (reference implementation)

This folder preserves the Node.js 22 + Express 5 implementation as a separate API for backend learning, Postman testing and interview demonstrations. The production React web client uses Supabase directly; this service is not required for the Supabase-only deployment model described in the root README.

## Local run

```bash
npm install
cp .env.example .env
# Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY
npm run dev
```

The API listens on `http://localhost:4000` by default. Use `GET /health` to verify the process is live.

## Tests

```bash
npm run check
npm test
```

See the root `docs/` folder for the API OpenAPI specification, Postman collection and database ERD. Never place a service-role or secret key in the browser or source control.
