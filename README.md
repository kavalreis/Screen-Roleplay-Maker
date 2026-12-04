# SSRP Creator by Redmont MC

A browser-based screenshot editor for composing GTA San Andreas Multiplayer (SA-MP) and GTA V Roleplay chatlogs over game screenshots. The editor renders the composition on a canvas and exports the finished image locally in PNG, JPG, or WEBP format.

> **Privacy:** Image import, canvas rendering, project autosave, and export are handled in the browser. The application does not upload screenshots to an application server.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Getting Started](#getting-started)
- [Using the Editor](#using-the-editor)
- [Chatlog Formatting](#chatlog-formatting)
- [Typography and Fonts](#typography-and-fonts)
- [Presets](#presets)
- [Projects and Local Storage](#projects-and-local-storage)
- [Exporting](#exporting)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Limitations and Notes](#limitations-and-notes)
- [Troubleshooting](#troubleshooting)

## Overview

SSRP Creator provides a desktop-oriented workspace for placing roleplay text over a screenshot. It includes two dedicated chatlog layers—**Top Chatlog** and **Bottom Chatlog**—plus optional additional text layers.

The editor has two typography modes:

- **GTA SAMP** — a SA-MP-inspired chat appearance with a bold white default, dark outline, and automatic `/me` line coloring.
- **GTA V RP** — an independently configurable text style. Different GTA V RP servers can use different chat interfaces, so this mode is intentionally customizable rather than tied to one server's UI.

The canvas preview and image export use the same scene-rendering implementation so that the exported composition follows the editor preview.

## Features

### Image import

Supported image formats:

- PNG
- JPG / JPEG
- WEBP

Images can be added through:

- The **Upload screenshot** button and file picker.
- Dragging an image file onto the editor.
- Pasting an image from the clipboard with `Ctrl + V`.

The application validates the file extension (when present), declared MIME type, and image file signature. Files that are not valid PNG, JPG/JPEG, or WEBP images are rejected.

After import, the Image panel displays the image name, original dimensions, format, and file size. The image can be replaced or removed.

### Canvas and image settings

Canvas dimensions can be selected from built-in presets or entered as a custom width and height.

Built-in resolution presets:

| Preset | Resolution |
| --- | ---: |
| Full HD | 1920 × 1080 |
| HD+ | 1600 × 900 |
| Laptop | 1366 × 768 |
| HD | 1280 × 720 |
| QHD | 2560 × 1440 |
| SA-MP classic | 800 × 600 |

Other canvas controls include:

- **Original image size** — set the canvas to the imported image's dimensions.
- **Lock aspect ratio** — keep the current width-to-height ratio when changing dimensions.
- **Scale chatlogs with resolution** — scale text sizes, outlines, offsets, and positions proportionally when canvas height changes.
- **Image fit** — choose how the source image is placed on the canvas:
  - **Fit:** show the whole image; empty areas may remain.
  - **Fill:** cover the canvas; overflow may be cropped.
  - **Original:** draw at native pixel size without scaling.
- **Offset X / Offset Y** — move the image within the canvas.
- **Background colour** — choose the colour behind the image or in empty canvas areas.
- **Transparent background** — keep empty areas transparent in PNG/WEBP output. JPG does not support transparency and is exported with the selected background colour.

The interface reports whether the selected fit mode scales, crops, or leaves empty space around the image. If an imported image exceeds the editor's 8192-pixel canvas dimension limit, the canvas is reduced proportionally to fit that limit; the imported source image itself remains available at its decoded dimensions.

### Top and Bottom Chatlog

The editor provides separate input panels for:

- **Top Chatlog** — positioned at the upper-left by default.
- **Bottom Chatlog** — positioned at the lower-left by default.

Each chatlog layer has its own text input, visibility control, timestamp-removal setting, and formatting configuration. Both accept multiline text.

The text entered by the user is retained as the source text. Timestamp removal and visual formatting are applied during rendering rather than destructively rewriting the source input.

### Additional Text

Additional Text layers can be created for captions, location labels, dates, or other standalone text.

Each additional text layer can be renamed, edited, positioned, styled, hidden, locked, reordered, and deleted. A wrap width can be set for the layer. Additional text is separate from the two main chatlog inputs.

### Automatic timestamp removal

**Auto Remove Timestamp** is an optional, per-layer setting.

When enabled, supported timestamps at the beginning of a line are removed from the rendered output. The source text remains unchanged, and the panel provides a result preview and a count of detected timestamps.

Supported examples include:

```text
[21:45:32] John_Doe says: Hello.
[21:45] John_Doe says: Hello.
(21:45:32) John_Doe says: Hello.
[9:05 PM] John_Doe says: Hello.
21:45:32 John_Doe says: Hello.
```

The parser checks that time values are valid and only removes matching prefixes at the beginning of a line (optionally after leading colour codes). It is designed not to remove ordinary time or number text from the middle of a message.

The default setting is enabled for Top Chatlog and Bottom Chatlog. Additional Text starts with timestamp removal disabled. Each layer can be configured independently.

### Automatic `/me` detection

Each text layer has an **Enable /me Auto Detection** toggle.

When enabled, a line beginning with a single `*` marker is classified as an `/me` action and rendered using that layer's `/me` colour. Optional leading spaces or tabs and leading hexadecimal colour codes are accepted by the detector.

Examples:

```text
* Austin Barney pushes the door.
*Austin Barney opens the door.
    * Austin Barney takes a seat.
```

The asterisk is **preserved and remains visible** in the rendered screenshot. The application does not replace it with `/me`, remove it, or rewrite the user's source text. The entire detected line, including `*`, receives the `/me` base colour.

The default `/me` colour is `#C2A2DA` (soft purple). It can be changed with the `/me color` picker and restored with **Reset to Default Color**.

A double asterisk (`**`), a lone `*`, or an asterisk appearing in the middle of a line is not treated as the `/me` marker. If timestamp removal is disabled, a timestamp before the asterisk means the asterisk is no longer at the beginning of the line and therefore is not detected as `/me`.

### Hexadecimal chatlog colour codes

Chatlog text supports inline six-digit hexadecimal colour codes:

```text
{FF0000}Red text {FFFFFF}White text
{00FF00}Green text
{#C2A2DA}Purple text
```

A colour code changes the text colour from that point onward in the same line. The code itself is not drawn. The editor also provides a colour palette button for inserting codes at the current text cursor.

Inline colour codes can override the base text or `/me` colour from the point where the code appears.

### Typography and text effects

Typography settings are independent for each selected layer and each editor mode.

Available controls include:

- Font family and local font loading.
- Font size and automatic reset to the mode's default size.
- Regular or bold weight.
- Line height.
- Letter spacing.
- Default text colour.
- `/me` colour.
- Text opacity.
- Outline enablement, colour, and width.
- Shadow enablement, colour, and X/Y offsets.
- Apply the selected layer's typography and colours to all layers in the current mode.

The built-in font choices are Arimo, VT323, Share Tech Mono, Courier New, system monospace, system sans-serif, and system serif. Users can load local `.ttf`, `.otf`, `.woff`, or `.woff2` files. Local custom fonts are stored in the current browser.

**SA-MP font note:** The bundled Arimo font is an open-licence substitute that is metrically compatible with Arial. It is not the original SA-MP game font file. Users who have a suitable font file may load it locally.

### Positioning and layer management

Text layers can be positioned directly by dragging them on the canvas or by editing their X/Y offsets.

Position controls include:

- Horizontal anchor: Left, Center, or Right.
- Vertical anchor: Top, Middle, or Bottom.
- X and Y offsets measured in canvas pixels.
- Visibility toggle.
- Lock toggle to prevent dragging.
- Reset position.

The Layers panel supports selecting, renaming, hiding, locking, reordering, and deleting additional text layers. Top Chatlog and Bottom Chatlog are retained as the two main chatlog layers. The background image can also be selected, hidden, and locked.

### Canvas navigation and preview

The central workspace includes:

- Live canvas preview.
- Zoom in and zoom out.
- Fit to screen.
- 100% / actual-size view.
- Move/select tool.
- Hand tool for panning.
- Grid overlay.
- Action-safe and title-safe guides.
- Canvas coordinate status display.

The canvas preview is rendered at the project's canvas resolution. Editor controls and guides are not part of the exported screenshot.

### Undo and redo

Project-setting and layer edits are tracked in an undo/redo history.

- **Undo:** `Ctrl + Z`
- **Redo:** `Ctrl + Shift + Z` or `Ctrl + Y`

The history is maintained for the current editing session.

### Style presets

The editor includes built-in presets for both modes.

Built-in SA-MP presets:

- SA-MP Classic
- SA-MP Soft Outline
- SA-MP Pixel (VT323)

Built-in GTA V RP presets:

- GTA V RP Clean Shadow
- GTA V RP Bold Outline
- GTA V RP Console (mono)

Users can create custom presets, rename them, assign an optional server/community label, update them, and delete them. Presets are normalized around a 1080-pixel canvas-height reference and scaled when applied to a different canvas height.

Custom presets can be exported to and imported from JSON files. Imported presets receive new IDs so they do not overwrite existing or built-in presets.

### Project management and local persistence

The editor supports:

- New Project.
- Save Project to a `.ssrp.json` file.
- Open a previously saved `.ssrp.json` project.
- Reset project settings while keeping the currently imported image.
- Browser autosave and session restoration through IndexedDB.

A saved project file contains the project configuration and, when present, the imported image embedded as a data URL. This makes the project file portable, but files can become large when they contain high-resolution screenshots.

Autosave stores the project and image data locally in the browser. Custom fonts are also stored locally in IndexedDB. User-created style presets use browser local storage. Clearing browser site data may remove these local autosaves, fonts, and presets, so save important work to a project file and export important presets.

## Getting Started

### Requirements

- Node.js compatible with the installed Next.js 14 toolchain.
- npm.
- A modern browser with Canvas, IndexedDB, and image decoding support.

### Install dependencies

```bash
npm install
```

### Start the development server

```bash
npm run dev
```

Open the local URL printed by Next.js in the terminal (normally `http://localhost:3000`).

### Create a production build

```bash
npm run build
npm run start
```

### Run checks

```bash
npm run typecheck
npm test
```

## Using the Editor

1. Open the website.
2. In the **Image** panel, upload a PNG, JPG/JPEG, or WEBP screenshot. You can also drag an image into the editor or paste one from the clipboard.
3. In **Image & Canvas**, choose the original image dimensions, a resolution preset, or a custom canvas size.
4. Choose **Fit**, **Fill**, or **Original** according to how the screenshot should sit on the canvas.
5. Open **Top** or **Bottom** in the left sidebar and paste the corresponding chatlog into its own input.
6. Enable or disable **Auto Remove Timestamp** independently for each layer.
7. Keep **Enable /me Auto Detection** enabled if lines beginning with `*` should receive the `/me` colour. The asterisk remains visible.
8. Use colour codes in the text when individual words or phrases need different colours.
9. Select a text layer and adjust its typography, colour, outline, shadow, alignment, and position in the right sidebar.
10. Drag a layer directly on the canvas to position it. Use the Layers panel to change visibility, locking, or stacking order.
11. Check the live preview. Toggle grid or safe-area guides if helpful.
12. Choose PNG, JPG, or WEBP in the Export section, set a filename and (for JPG/WEBP) quality, then select **Export Screenshot**. Use **Copy** to copy a PNG rendering to the clipboard.

## Chatlog Formatting

### Example input

```text
[21:45:32] John_Doe says: Hello, how are you?
[21:45:35] Jane_Doe says: I'm fine, thank you.
[21:45:40] * John_Doe nods and smiles.
[21:45:44] {FF0000}Warning:{FFFFFF} this is sample text.
```

With timestamp removal enabled and `/me` detection enabled, the rendered lines will:

- Remove the supported timestamp prefix from each line.
- Render the `/me` line in the configured `/me` colour while retaining its leading `*`.
- Render the colour-coded warning text using the specified inline colours.

## Keyboard Shortcuts

The following shortcuts are implemented in the current project:

| Shortcut | Action |
| --- | --- |
| `Ctrl + Z` | Undo |
| `Ctrl + Shift + Z` | Redo |
| `Ctrl + Y` | Redo |
| `Ctrl + S` | Save project file |
| `Ctrl + O` | Open project file |
| `Ctrl + E` | Export screenshot |
| `Ctrl + V` | Paste an image from the clipboard when clipboard data contains an image |
| `V` | Move/select tool |
| `H` | Toggle hand tool |
| Hold `Space` | Temporarily use hand/pan tool |
| `+` / `=` | Zoom in |
| `-` | Zoom out |
| `0` | Fit canvas to screen |
| `1` | Set zoom to 100% |
| Arrow keys | Nudge selected text layer |
| `Shift` + Arrow key | Nudge selected text layer by 10 pixels |

Shortcut behaviour may depend on browser and operating-system keyboard handling. Text editing fields retain their normal typing behaviour.

## Technology Stack

The current project uses:

- **Next.js 14** with the App Router.
- **React 18**.
- **TypeScript**.
- **Tailwind CSS 3**.
- **Zustand 5** for editor state.
- **HTML Canvas API** for composition and rendering.
- **IndexedDB** for autosave and custom font storage.
- **localStorage** for custom style presets.
- **Vitest** for unit tests.
- **Lucide React** for interface icons.

The application is client-side oriented. No image-upload backend or account system is present in this project.

## Project Structure

```text
ssrp-screenshot-creator/
├── public/
│   └── logo.png
├── src/
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── CanvasViewport.tsx
│   │   ├── Editor.tsx
│   │   ├── LeftPanels.tsx
│   │   ├── Overlays.tsx
│   │   ├── RightPanels.tsx
│   │   ├── TopBar.tsx
│   │   └── ui.tsx
│   ├── hooks/
│   │   └── useAppEffects.ts
│   ├── lib/
│   │   ├── actions.ts
│   │   ├── chatlog.ts
│   │   ├── defaults.ts
│   │   ├── export.ts
│   │   ├── fonts.ts
│   │   ├── imageFit.ts
│   │   ├── imageImport.ts
│   │   ├── layout.ts
│   │   ├── lineRules.ts
│   │   ├── presets.ts
│   │   ├── projectFile.ts
│   │   ├── render.ts
│   │   └── storage.ts
│   └── store/
│       ├── editor.ts
│       └── ui.ts
├── tests/
│   ├── chatlog.test.ts
│   ├── layout.test.ts
│   └── lineRules.test.ts
├── e2e/
├── package.json
└── README.md
```

## Limitations and Notes

- The application supports the two editor modes, but GTA V RP chat appearance is not automatically detected from a server screenshot or server-specific chatlog format. Users configure its typography and can save server-specific style presets.
- The bundled SA-MP typography is an approximation using Arimo, not a redistribution of the original game font file.
- Only PNG, JPG/JPEG, and WEBP files are accepted for screenshot import.
- Canvas dimensions are limited to 8192 pixels per side.
- The image fit modes may scale the image, crop it, or leave empty canvas space depending on the chosen canvas dimensions. Use **Original** to draw the image at its native pixel dimensions.
- PNG export is lossless. JPG and WEBP use the selected quality setting. JPG cannot preserve transparency.
- Custom fonts, presets, and autosaved projects are browser-local. They are not synced between browsers or devices.
- The app has no cloud account, collaboration, or server-side project storage in the current implementation.

## Troubleshooting

### An image cannot be imported

Check that the file is a valid PNG, JPG/JPEG, or WEBP image. Renaming a non-image file to `.png` does not make it a valid image; the application checks the file contents as well as its extension and MIME type.

### The image looks cropped or has empty space

Open **Image & Canvas** and change the **Image fit** option:

- Choose **Fit** to show the entire image.
- Choose **Fill** to cover the canvas, accepting that some edges may be cropped.
- Choose **Original** to retain native pixel dimensions, accepting that empty space or cropping may occur if the canvas is a different size.

### The exported image does not include editor guides

Grid lines, safe-area guides, selection outlines, and editor controls are workspace aids. They are not part of the exported screenshot.

### A timestamp remains visible

Check that **Auto Remove Timestamp** is enabled on the specific text layer. The parser removes supported timestamp patterns only from the beginning of each line. A timestamp in the middle of a message is intentionally preserved.

### A line is not coloured as `/me`

Check that **Enable /me Auto Detection** is enabled on that layer and that the line begins with a single `*` (optional leading whitespace and supported leading colour codes are accepted). A `**` prefix, a lone asterisk, or an asterisk in the middle of a line is not classified as `/me`.

If a timestamp appears before `*`, enable timestamp removal so the timestamp is stripped before `/me` detection. With timestamp removal disabled, the asterisk is not at the beginning of the line.

### The asterisk disappeared or `/me` text was replaced

The current parser returns the original line unchanged. The `*` remains visible in the output and is included in the `/me` colour styling.

### A custom font is not available

Load a supported `.ttf`, `.otf`, `.woff`, or `.woff2` font file using **Load local font file…**. Custom fonts are stored in the current browser only.

### Local autosave or presets are missing

Autosave uses IndexedDB and custom presets use localStorage. If browser site data was cleared, blocked, or removed, locally stored data may no longer be available. Use exported `.ssrp.json` project files and JSON preset backups for important work.

---

**SSRP Creator by Redmont MC**  
A local-first screenshot composition tool for GTA SAMP and GTA V Roleplay communities.
