# Email Spam Detection: Frontend

A single-page React, Vite and TypeScript app for the spam classifier in `Email_Spam_Detection_Backend`.
Paste an email and it rides a conveyor belt to the inbox or the junk bin. The belt position is the
model's spam probability, the flag is the junk line you can move, and every word in the email is
highlighted by how strongly it pushed the verdict.

## Run

Start the backend first (see its README), then:

```bash
npm install
npm run dev
```

Open http://localhost:5173. Requests to `/api` are proxied to `http://127.0.0.1:8000` by `vite.config.ts`.

```bash
npm run build     # type check and production build into dist/
```

## Layout

```
src/
  App.tsx             page state and layout
  api.ts              typed calls to the backend
  samples.ts          sample emails
  useCountUp.ts       animated percentage
  components/
    Belt.tsx          conveyor belt scene
    Marked.tsx        email text with highlighted words
  styles.css
```
