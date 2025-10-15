Deployment guide for Interview Bot

This repository is a monorepo with two main parts:

- interview-bot/frontend (Vite React app)
- interview-bot/backend (Express + WebSocket server)

Two recommended deployment options:

Option A — Frontend on Vercel, Backend on a separate host (Render / Railway / Fly / Heroku)
- Reason: Vercel is optimized for static/front-end apps and Serverless Functions. Your backend uses a long-running HTTP server + WebSockets and custom upgrade handling, which doesn't map easily to Vercel Serverless Functions.

Steps (Frontend on Vercel):
1. Sign in to vercel.com and create a new project.
2. Import your Git repository (connect GitHub/GitLab/Bitbucket) or push your repo to GitHub and import.
3. In Project Settings > Root Directory, set to the repository root (leave blank) or keep default.
4. Vercel should detect a Node/Vite project. If it doesn't, set the following build settings:
   - Framework Preset: Other
   - Build Command: cd interview-bot/frontend && npm install && npm run build
   - Output Directory: interview-bot/frontend/dist
5. Add any Environment Variables required by the frontend (for example, public API base URL):
   - REACT_APP_API_BASE or VITE_API_BASE (depending on how your frontend reads it). Example: https://api.yourdomain.com
6. Deploy. After successful build, your frontend will be served by Vercel.

Steps (Backend on Render):
1. Sign in to render.com (or railway.app).
2. Create a new Web Service.
3. Connect your Git repo and set the repo root. Use the path: interview-bot/backend
4. Build Command: npm install
5. Start Command: node server.js (or npm start)
6. Add Environment Variables in Render environment settings (see below).
7. Enable WebSockets if the platform requires an explicit toggle.
8. Deploy. Copy the service URL (e.g., https://interview-bot-backend.onrender.com).

Frontend configuration after backend is deployed:
- Set the frontend's API base URL env var to the backend URL (Vercel Environment Variables). For example:
  - VITE_API_BASE=https://interview-bot-backend.onrender.com/api
- Re-deploy the frontend if you change env vars in Vercel.

Option B — Deploy everything on a single VPS or cloud VM (DigitalOcean / AWS / Azure)
- Run the backend as a normal Node service and serve the built frontend statically from the backend's Express app or use a reverse proxy (nginx). This gives full WebSocket support.

Essential Environment Variables (examples found in the codebase):
- OPENAI_API_KEY
- ELEVENLABS_API_KEY
- ANAM_API_KEY (if you use Anam avatar)
- FORCE_BROWSER_TTS (set to '1' or 'true' to force browser TTS fallback)
- PORT (for backend on VPS; Render/Heroku will set this automatically)

Notes and gotchas
- Vercel Serverless Functions do not support long-running WebSocket servers or raw HTTP upgrade handling. Because your backend relies on raw upgrade events and persistent sockets, hosting the backend on Vercel functions is not recommended.
- If you absolutely must host backend on Vercel, you'd need to refactor major parts to use Vercel-compatible serverless patterns and a managed WebSocket provider (e.g., Pusher, Supabase Realtime) or use Edge Functions with WebSocket-managed services.

vercel.json included for simple frontend detection. If Vercel build still fails, change the project's Build Command and Output Directory in the Vercel UI as noted above.

Troubleshooting checklist
- Build fails on Vercel: open the Vercel build logs. Ensure node version compatibility and that the frontend's build script runs successfully locally: cd interview-bot/frontend && npm install && npm run build
- Backend WebSocket errors: ensure the backend service allows WebSocket upgrades and that the platform's load balancer supports sticky sessions if required.

If you want, I can:
- Create a small CI-ready script to build the frontend and upload to a static bucket (S3) and configure a simple Nginx reverse proxy for the backend on a VPS.
- Prepare a Dockerfile for the backend so you can deploy to any Docker-friendly host.
- Add a simple proxy in the frontend (vite config) for local development to point to the backend.


