# Aletheia

Aletheia is a church media workspace built with a dependency-free Java HTTP server and a responsive HTML, CSS, and JavaScript interface.

## Run locally

1. Install Java 17 or newer.
2. From this folder, run `run.bat` (Windows) or:

   ```text
   java --add-modules jdk.httpserver src/main/java/com/aletheia/AletheiaServer.java
   ```

3. Open [http://localhost:8080](http://localhost:8080).

Use **Explore the demo** to try the interface without creating an account. Demo services, selected file names, and preferences are stored only in that browser; selected image/video files are previewed locally and are not uploaded. Or create an account with a Gmail address and an eight-character-or-longer password. The Java server stores a salted PBKDF2 password hash—not the original password—in `data/users.db`, and records account creation and last sign-in time. This local starter does not include email verification, password reset, OAuth, or multi-user church workspaces.

## What's included

- Service planning, add/remove/reorder controls, team preview, and a live service timeline.
- Presentation preview, slide queue, keyboard-accessible navigation controls, Bible search, lower-third examples, and screen-safe review before showing.
- Sample Bible references, a lyrics preview workflow, image/video file selection, and licensing reminders. Sample song content contains no lyrics; use a source licensed for your church and region.
- Assisted-mode UI with transparent sample passage suggestions. Live microphone transcription, song recognition, and generative AI are not connected in this demo.
- Gmail/password account endpoints, an HttpOnly same-site session cookie, hashed password storage, and activity timestamps.
- Responsive layouts and reduced-motion support.

## Production and scale

This project is a local prototype, not a hosted, audited, or horizontally scaled service. No software can promise to support an arbitrary number of concurrent people—especially the population stated in the original request—without a defined workload, deployment, budget, and service-level target. A production rollout would need a secure identity provider and verified email, a managed database, regional infrastructure, caching, observability, backups, load tests, and an independently reviewed privacy and security plan. Live AI, licensed Bible/lyrics sources, streaming output, multi-screen control, and OBS integration also require suitable provider APIs and church-specific configuration.
