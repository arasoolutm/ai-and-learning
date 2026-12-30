# AI and Learning

A short digest of new research on AI in education. Readers open a link and read, with no account. You build, check and publish issues at `/editor`.

## Put it on Vercel

1. **Import.** In Vercel choose Add New, then Project, pick this repository and press Deploy. Leave every setting as it is. The reader page works right away with the starter issue.
2. **Password.** In the project, open Settings, then Environment Variables, and add `EDITOR_PASSWORD` with 12 characters or more.
3. **Storage.** Open the Storage tab, create a **Blob** store, choose **Private** access and connect it to this project. Vercel adds the variables it needs.
4. **Claude API key.** Add `ANTHROPIC_API_KEY` from platform.claude.com. It is only used to build new issues, and each build is billed to that account.
5. **Redeploy**, so the new settings take effect, then open `/editor`.

Steps 2 to 5 can wait. Until then the page is read only.

To use your own address, such as `digest.adnanrasool.com`, add it under Settings, then Domains.

## Publish an issue

1. Sign in at `/editor`, set the window and topics, and press Build issue.
2. Open every source and compare it with the summary. A link that did not appear in the search results is flagged, and the issue cannot be published until you tick it.
3. Press Publish. Each issue has its own link to share, and Copy as newsletter prepares it for email.

## The weekly issue

Every Monday around 11:17 UTC (early morning in Tennessee), Vercel builds an issue from the past seven days and publishes it with no review. It needs `ANTHROPIC_API_KEY`, storage, and a `CRON_SECRET` variable holding a random value of 16 characters or more.

- A finding whose link did not appear in the search results is left out.
- If fewer than five findings remain, or the search fails, nothing is published and the last issue stays up. The reason is in the Vercel log.
- The page tells readers that the issue was published automatically.
- To correct an issue or take it down, sign in at `/editor`, which needs `EDITOR_PASSWORD`.
- To stop the weekly issue, turn off cron jobs in the project's Vercel settings.

## Good to know

- A build stops after five minutes, which is the limit set in `vercel.json`.
- The Claude model is set in `lib/research.js`. `CLAUDE_MODEL` overrides it. The default model needs 30-day data retention on the API account.
- If Claude's safety checks decline a search, the request may be answered by a fallback model.
- Changing `EDITOR_PASSWORD` signs everyone out.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run dev
npm test
```
