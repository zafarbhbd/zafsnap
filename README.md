# ZafSnap

A browser-based document scanner hosted as a static site on GitHub Pages.

## Features
- Capture a photo or upload an image
- Detect a four-sided document boundary with OpenCV.js
- Perspective correction and crop
- Original, color, grayscale and black-and-white output styles
- Add, navigate and remove PDF pages
- Export multipage PDF in the browser
- Installable PWA with a basic offline app shell

## Publish on GitHub Pages
1. Upload the contents of this folder to the root of the `main` branch.
2. In **Settings → Pages**, select **Deploy from a branch**, branch `main`, folder `/(root)`.
3. Open `https://YOUR-USERNAME.github.io/zafsnap/` over HTTPS.

## Notes
- OpenCV.js and PDF-lib are loaded from public CDNs. The app interface is cached for offline use, but first-time library loading and PDF export may require internet access.
- Document detection works best when all four document edges are visible, with good contrast and limited glare. It cannot reconstruct corners outside the captured image.
- Scanned pages are kept in browser memory until the tab is closed or refreshed. Download the PDF before leaving the page.
- Images are processed locally in the browser; this project does not send document images to a server.
