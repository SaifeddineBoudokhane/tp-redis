## Redis Animal Registry

This lightweight Next.js demo highlights three essential Redis patterns:

- **Redis List** – Every saved animal is appended to a list containing the animal's id, name, species, and age in months.
- **Redis Hash** – The same data is duplicated into a per-animal hash (`zoo:animals:{id}`) for direct lookups by id.
- **Redis Sorted Set** – Animal names are stored as members with their ages as scores (`zoo:animals:ages`), enforcing unique names and enabling age-based ordering.

The landing page provides a single form for adding animals and a live table that renders the stored list pulled straight from Redis.

## Prerequisites

- Node.js 18.17 or later
- Access to a Redis database (connection details are provided in `.env.local` during setup)

## Environment Variables

Copy `.env.local` (created during setup) or start from the template below with your own credentials:

```bash
REDIS_HOST=
REDIS_PORT=
REDIS_PW=
REDIS_USE_TLS=
```

> Warning: Keep real credentials out of version control. `.env.local` is ignored by Git by default.

## Scripts

```bash
npm install     # install dependencies
npm run dev     # start the development server on http://localhost:3000
npm run lint    # run ESLint checks
npm run build   # create a production build
npm run start   # run the production build locally
```

## Exploring the Demo

1. Start Redis (or ensure the provided hosted instance is reachable).
2. Run `npm run dev` and open http://localhost:3000.
3. Use the UI to add animals and review the Redis-backed table of stored entries.
4. Inspect Redis keys (e.g. `lrange zoo:animals:list 0 -1`, `hgetall zoo:animals:{id}`, and `zrange zoo:animals:ages 0 -1 WITHSCORES`) to see the written data.

## Project Structure

- `app/` – App Router pages, API routes, and global styles.
- `lib/redis.ts` – Redis client singleton.
- `lib/zooRepository.ts` – Helpers for writing to the Redis list, sorted set, and individual hashes.

## Next Steps

- Add bulk import or edit flows that update the sorted set and hashes together.
- Build read endpoints that pull data directly from the per-animal hashes.
- Layer authentication before deploying beyond a classroom or demo setting.
