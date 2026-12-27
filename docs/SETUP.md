# Set up Synchron

## Local development

Install the dependencies, copy `.env.example` to `.env.local`, and run `npm run dev`. Without `DATABASE_URL`, the app uses its local PGlite database. Set `BETTER_AUTH_SECRET` to a random value of at least 32 characters and configure email or Google sign-in as needed.

## Vercel deployment

Connect a Postgres database and configure `DATABASE_URL` and `DATABASE_URL_UNPOOLED`. Deployments run migrations before building. Vercel functions use `syd1`; keep the database in Sydney (`ap-southeast-2`) for Australian school data.

Set the LISS receiver credentials in the Vercel project environment:

| Variable | Purpose |
| --- | --- |
| `LISS_SCHOOL` | School identifier expected from the timetabling provider |
| `LISS_USERNAME` | Provider username |
| `LISS_PASSWORD` | Provider password |
| `LISS_HASH_SALT` | Long random HMAC key used to derive student and email hashes |

Configure Atlantis Timetabling or Edval to POST JSON-RPC calls to `/api/liss`. Check connectivity with `liss.hello`. A call that is refused or fails changes nothing. Local provider payloads can be exercised with `npm run test:liss` while the dev server is running and the four LISS variables are set locally.

Student publish records are reduced in memory to HMAC hashes before database writes. Never use production student data in local tests.
