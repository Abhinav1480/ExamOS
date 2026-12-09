# ExamOS

A browser-based study workspace that brings uploaded learning material, notes, study timers, and course planning into one interface.

## What is implemented

- File library and workspace viewers for PDF, images, text, DOCX, PPTX, and YouTube links. Office-document previews have format limitations; they are not full Office renderers.
- Notes, a Pomodoro timer, focus audio, an away timer, timetable planning, and learning logs.
- A desk-style workspace and user-scoped local storage.
- Browser-local registration and sign-in implemented in `js/auth.js`.

## Architecture and data

This is a static HTML/CSS/JavaScript application, with no package manifest or backend server. `js/storage.js` stores files, notes, courses, and learning logs in IndexedDB and uses localStorage for supporting state. PDF.js, Mammoth, JSZip, and the YouTube iframe API are loaded from external services in `index.html`.

Accounts are stored in the browser with SHA-256 password hashes. This is local profile separation, not server-enforced authentication. Data does not automatically follow you to another browser or device, and clearing site data can remove it. Keep copies of your original documents.

## Run locally

Serve this repository with a static HTTP server. For example, with Python 3 installed:

```bash
python -m http.server 8000
```

Open `http://localhost:8000/index.html`. No package installation or build step is required.

## Use the workspace

1. Open the site and choose a local account or the available guest flow.
2. Add study material to the library and open it in the workspace.
3. Create notes, organize courses and the timetable, and start a focus session.
4. Return using the same browser and origin to access locally saved work.

Internet access is needed for the externally loaded libraries, YouTube, and remote media. There is no API key or database configuration for the static app.

## Source map

| Path | Responsibility |
| --- | --- |
| `index.html` | Application shell and dependency loading |
| `css/` | Layout, desk, and animation styles |
| `js/auth.js`, `js/storage.js` | Local profiles and persistence |
| `js/viewer.js`, `js/workspace.js` | Document rendering and workspace |
| `js/notes.js`, `js/learning.js`, `js/timetable.js` | Study organization |
| `js/pomodoro.js`, `js/focus-audio.js`, `js/away-timer.js` | Focus tools |

## Development checks

There is no configured package-based test or build command. After a change, check file upload and reopening, note persistence, timer controls, and layout in a browser. `scratch_test.js` is a development scratch file, not a declared test suite.
