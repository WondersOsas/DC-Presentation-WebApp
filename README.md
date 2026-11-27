# Aletheia

Aletheia is a church media workspace built with a dependency-free Java HTTP server and a responsive HTML, CSS, and JavaScript interface.

## Run locally

1. Install Java 17 or newer.
2. From this folder, run `run.bat` (Windows) or:

   ```text
   java --add-modules jdk.httpserver src/main/java/com/aletheia/AletheiaServer.java
   ```

3. Open [http://localhost:8080](http://localhost:8080).

The interface files are kept directly in the project root: `index.html`, `style.css`, and `app.js`. The Java server serves only those three files from the root; no frontend files are put in a separate folder.

## What's included

- Service planning, excerpts/notes, date and team details, and upcoming/past filters.
- Manual Bible lookup across all 66 books, with book/chapter browsing and World English Bible (WEB), King James Version (KJV), American Standard Version (ASV), and Darby translations. Passage text is fetched on demand from bible-api.com through the local server; an internet connection is required.
- Live service-cue audio recording with speech-to-text where supported, typed transcript fallback, and immediate scripture detection. Detected scripture appears in the presentation preview, where it can be added to the slide queue; scripture, song, and announcement cues can also be reviewed and handed off individually. Audio stays local and can be downloaded or saved to the media library; browser speech recognition may need internet and can fail independently of the audio recording.
- A local media library for images, video, audio, PDFs, and presentation files; images can be used as presentation backgrounds.
- Editable presentation slides, scripture and media slides, preview, and keyboard-accessible presentation controls.
- Camera preview and local video recording where the browser supports them. Livestream setup is saved locally, but a streaming provider or encoder is required to broadcast.
- Workspace details and service materials are stored in the browser on this device. Selected media is stored in the browser's local IndexedDB database and is not uploaded.
- Responsive layouts and reduced-motion support.

## Production and scale

This project is a local prototype, not a hosted, audited, or multi-user service. Speech recognition depends on browser support and may use that browser's recognition service. Bible lookup requires internet access and the upstream bible-api.com service; the available translations are restricted to WEB, KJV, ASV, and Darby, documented by the provider as public domain. Livestream publishing requires a configured streaming provider/encoder such as OBS. A production rollout needs a managed database, authentication, backups, observability, load tests, and an independently reviewed privacy and security plan.
