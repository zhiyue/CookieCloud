# CookieCloud Worker

CookieCloud API running on Cloudflare Workers with KV storage.

## Setup

1. Install dependencies:
   ```bash
   cd worker && npm install
   ```

2. Create KV namespace:
   ```bash
   npx wrangler kv namespace create COOKIE_STORE
   npx wrangler kv namespace create COOKIE_STORE --preview
   ```

3. Update `wrangler.toml` with the namespace IDs from step 2.

## Development

```bash
npm run dev
```

## Testing

```bash
npm test
```

## Deploy

```bash
npm run deploy
```

## Environment Variables

| Variable   | Description              | Default |
|-----------|--------------------------|---------|
| API_ROOT  | API path prefix (optional) | (none)  |

Set via `wrangler.toml` `[vars]` section or Cloudflare dashboard.
