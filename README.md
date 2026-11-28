This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Setup for beer photos and label reading

Requires Node 22 or later (check the Node version in the Vercel project settings).

| What | Vercel | Local development |
|---|---|---|
| Scores and sessions | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Same, or leave unset to use an in-memory store |
| Photos | Create a **public** Blob store and connect it to the project | `vercel env pull`, or leave unset to keep photos in memory |
| Label reading | Uses the project's OIDC token; the team needs AI Gateway credit | `AI_GATEWAY_API_KEY` in `.env.local` |

Optional: `LABEL_MODEL` (default `google/gemini-3.8-flash`) and `LABEL_FALLBACK_MODEL`
(default `anthropic/claude-haiku-5.5`, used if the first model fails; set it empty to turn
the backup off). To compare models on your own photos, see the top of
`scripts/compare-label-models.mjs`. Set a spend budget in AI Gateway.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
