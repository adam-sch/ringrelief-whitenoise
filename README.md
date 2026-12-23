# ringrelief

A personal tinnitus sound mixer built with Next.js, React, and Tailwind CSS.

## Requirements

- Node.js 24+ (see `.nvmrc`)
- pnpm (version pinned in `package.json` → `packageManager`)

## Getting started

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Scripts

| Script              | Purpose                                             |
| ------------------- | --------------------------------------------------- |
| `pnpm dev`          | Start the dev server                                |
| `pnpm build`        | Production build                                    |
| `pnpm start`        | Serve the production build                          |
| `pnpm lint`         | ESLint                                              |
| `pnpm format`       | Format with Prettier                                |
| `pnpm format:check` | Check formatting                                    |
| `pnpm test`         | Run tests once (Vitest)                             |
| `pnpm test:watch`   | Run tests in watch mode                             |
| `pnpm check`        | Lint + format check + tests                         |
| `pnpm e2e`          | Production build + browser smoke tests (Playwright) |
| `pnpm versions`     | Update the content hashes of sounds and the worklet |

## Running it for real

`pnpm build`, then `pnpm start`. Phones need HTTPS: browsers only run the noise generator
(an AudioWorklet) and the offline copy on a secure address. After one visit online the app
and every sound are saved on the device, about 83 MB.

## Docs

- [Plan](docs/PLAN.md)
- [TODO](TODO.md)
