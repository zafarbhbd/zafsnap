# ZafSnap

A local-first document scanner PWA for GitHub Pages.

## Publish
1. Download and extract `ZafSnap_Complete_GitHub_Package.zip`.
2. Open your `zafsnap` repository on GitHub and select the `main` branch.
3. Upload the contents of this folder, not the enclosing folder. Keep the `icons` folder.
4. Commit the changes. Wait for GitHub Pages to finish publishing, then open https://zafarbhbd.github.io/zafsnap/.
5. On Android Chrome, open the site menu and choose **Install app** or **Add to Home screen**.

## Included
- Live camera capture, front/rear switching, torch where supported, automatic document-edge detection and capture.
- Image import, filters, brightness/contrast, rotation, multipage workflow.
- Local IndexedDB document library.
- PDF creation, merge and page-range split.
- English/Bengali OCR with editable text export.
- Pen, highlighter, signature drawing, text, shapes and watermark.
- Optional Google Drive upload using Google Identity Services and the `drive.file` scope.
- PWA shell caching and offline access to previously cached application files.

## Important limitations
- Camera edge detection depends on OpenCV.js loading successfully and on adequate lighting, contrast and a visible document boundary. Keep all four document corners inside the camera frame. This build does not include a draggable four-corner correction interface.
- Browser camera access requires HTTPS and permission. Torch support depends on the phone and browser.
- OCR language data and external libraries require an internet connection on first use.
- Google Drive requires a Google Cloud project, enabled Drive API, an OAuth web client ID, and the exact GitHub Pages origin in the authorized JavaScript origins. No client secret belongs in this app. Upload is manual and requires consent.
- Files are stored in the browser's local IndexedDB. Clearing site data can remove them. Export important documents regularly.
- PDF merge/split and image-to-PDF export use PDF-Lib. PDF split accepts page ranges such as `1-3,5`.
- The app uses CDN dependencies. Previously cached dependencies may work offline; a first visit needs internet.

## Privacy
Scanning, image enhancement, document storage and markup run in your browser. The app does not send scans to a server. Google Drive receives a file only after you connect and explicitly upload it.
