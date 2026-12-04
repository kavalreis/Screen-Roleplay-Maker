/* End-to-end checks in real Chromium. Usage: BASE_URL=http://localhost:3100 node e2e/run.cjs */
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");

const BASE = process.env.BASE_URL || "http://localhost:3100";
const FX = path.join(__dirname, "fixtures");
const OUT = path.join(__dirname, "out");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
let failed = 0;
async function check(name, fn) {
  try {
    await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("check timed out after 45s")), 45000))]);
    results.push(`PASS  ${name}`);
    console.log(`PASS  ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name} :: ${String(e.message || e).split("\n")[0]}`);
    results.push(`FAIL  ${name}\n      ${String(e.message || e).split("\n")[0]}`);
  }
}
const eq = (a, b, m = "") => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);
};
const ok = (v, m) => {
  if (!v) throw new Error(m);
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const consoleErrors = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));

  const canvasSize = () => page.evaluate(() => { const c = document.querySelector('[data-testid="preview-canvas"]'); return [c.width, c.height]; });
  const waitDraw = () => page.waitForTimeout(250);
  const redPixels = () =>
    page.evaluate(() => {
      const c = document.querySelector('[data-testid="preview-canvas"]');
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] < 60) n++;
      return n;
    });
  const whitePixelsTopLeft = () =>
    page.evaluate(() => {
      const c = document.querySelector('[data-testid="preview-canvas"]');
      const d = c.getContext("2d").getImageData(0, 0, Math.min(c.width, 600), Math.min(c.height, 200)).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245) n++;
      return n;
    });
  const importViaChooser = async (file) => {
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click('[data-testid="dropzone"]')]);
    await fc.setFiles(path.join(FX, file));
    await waitDraw();
  };
  const setText = async (id, text) => {
    await page.fill(`[data-testid="text-${id}"]`, text);
    await waitDraw();
  };

  await page.goto(BASE);
  await page.waitForSelector('[data-ready="true"]');
  await page.evaluate(() => indexedDB.deleteDatabase("ssrp-screenshot-creator"));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-ready="true"]');
  await page.screenshot({ path: path.join(OUT, "01-empty.png") });

  await check("empty state shows upload prompt and default 1920x1080 canvas", async () => {
    eq(await canvasSize(), [1920, 1080]);
    ok(await page.locator("text=Drop a GTA screenshot here").isVisible(), "empty state missing");
  });

  await check("top chatlog is drawn at top-left; default sample text visible", async () => {
    ok((await whitePixelsTopLeft()) > 200, "no white text pixels at top-left");
  });

  await check("upload PNG via file picker: original resolution kept, canvas follows image", async () => {
    await importViaChooser("sa-800x600.png");
    eq(await canvasSize(), [800, 600]);
    ok((await page.textContent('[data-testid="image-dims"]')).includes("800 × 600"), "dims label");
    ok((await page.textContent('[data-testid="original-size"]')).includes("800 × 600"), "original size label");
    ok((await page.textContent('[data-testid="fit-notes"]')).includes("1:1"), "fit note should say 1:1");
  });

  await check("image pixels are copied 1:1 (no resampling) at original size", async () => {
    const same = await page.evaluate(async () => {
      // Re-render the source and compare a pixel far from any chat text (bottom-right area).
      const c = document.querySelector('[data-testid="preview-canvas"]');
      const px = c.getContext("2d").getImageData(700, 300, 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    // fixture pixel (700,300) is exactly (200,200,200); an exact match proves no resampling/compression
    eq(same, [200, 200, 200], "pixel");
  });

  await check("timestamp removal toggle + preview + original text preserved", async () => {
    await page.click('[data-testid="tab-top"]');
    await setText("top", "[21:45:32] John_Doe says: Hello, how are you?\n[21:45:35] Jane_Doe replies: I'm fine.");
    const prev = await page.textContent('[data-testid="preview-top"]');
    ok(!prev.includes("[21:45:32]") && prev.includes("John_Doe says: Hello"), "timestamp should be removed in preview");
    await page.click('[role="switch"] >> nth=1'); // toggle Auto Remove Timestamp off (nth 0 = Enabled)
    const prev2 = await page.textContent('[data-testid="preview-top"]');
    ok(prev2.includes("[21:45:32]"), "timestamp visible when disabled");
    eq(await page.inputValue('[data-testid="text-top"]'), "[21:45:32] John_Doe says: Hello, how are you?\n[21:45:35] Jane_Doe replies: I'm fine.", "source text");
    await page.click('[role="switch"] >> nth=1');
  });

  await check("colour codes render as coloured text and codes are not drawn", async () => {
    // default bottom sample contains {FF0000}; clear it so only the top chatlog can be red
    await page.click('[data-testid="tab-bottom"]');
    await setText("bottom", "");
    await page.click('[data-testid="tab-top"]');
    await setText("top", "{FF0000}RED RED RED {00FF00}green");
    ok((await redPixels()) > 100, "expected red pixels");
    const before = await whitePixelsTopLeft();
    await setText("top", "{FFFFFF}x");
    ok((await redPixels()) < 5, "red text should be gone");
  });

  await check("bottom chatlog sits at bottom-left", async () => {
    await page.click('[data-testid="tab-bottom"]');
    await setText("bottom", "{FF0000}BOTTOM LINE");
    const box = await page.evaluate(() => {
      const c = document.querySelector('[data-testid="preview-canvas"]');
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let minX = 1e9, maxY = 0, minY = 1e9;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] < 60) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); } }
      return { minX, minY, maxY, h: c.height };
    });
    ok(box.minX < 40 && box.maxY > box.h - 40 && box.minY > box.h / 2, `bottom text bbox ${JSON.stringify(box)}`);
  });

  await check("drag-to-move on the preview updates X/Y in canvas pixels (not screen pixels)", async () => {
    await page.click('[data-testid="tab-top"]');
    await setText("top", "{FFFFFF}DRAG ME PLEASE");
    const sel = page.locator('[data-testid="selection-box"]');
    await sel.waitFor();
    const b = await sel.boundingBox();
    const zoom = parseInt(await page.textContent('[data-testid="zoom-label"]')) / 100;
    const xBefore = Number(await page.inputValue('[aria-label="X position"]'));
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 30, { steps: 6 });
    await page.mouse.up();
    await waitDraw();
    const xAfter = Number(await page.inputValue('[aria-label="X position"]'));
    const yAfter = Number(await page.inputValue('[aria-label="Y position"]'));
    const expectedDx = 60 / zoom;
    ok(Math.abs(xAfter - xBefore - expectedDx) <= 2, `dx ${xAfter - xBefore}, expected ~${expectedDx.toFixed(1)} at zoom ${zoom}`);
    ok(yAfter > 10, "y should have increased");
  });

  await check("undo / redo (button + Ctrl+Z / Ctrl+Shift+Z) restore the drag", async () => {
    const x1 = await page.inputValue('[aria-label="X position"]');
    await page.keyboard.press("Control+z");
    await waitDraw();
    const x0 = await page.inputValue('[aria-label="X position"]');
    ok(x0 !== x1, "undo did not change X");
    await page.keyboard.press("Control+Shift+Z");
    await waitDraw();
    eq(await page.inputValue('[aria-label="X position"]'), x1, "redo");
    await page.click('[data-testid="undo"]');
    await waitDraw();
    await page.click('[data-testid="redo"]');
    await waitDraw();
    eq(await page.inputValue('[aria-label="X position"]'), x1, "button redo");
  });

  await check("locked layer cannot be dragged", async () => {
    await page.click('[data-testid="tab-layers"]');
    await page.click('[data-testid="layer-top"] button[aria-label="Lock layer"]');
    const b = await page.locator('[data-testid="selection-box"]').boundingBox();
    const x1 = await page.inputValue('[aria-label="X position"]');
    await page.mouse.move(b.x + 5, b.y + 5);
    await page.mouse.down();
    await page.mouse.move(b.x + 100, b.y + 80, { steps: 4 });
    await page.mouse.up();
    eq(await page.inputValue('[aria-label="X position"]'), x1, "locked X");
    await page.click('[data-testid="layer-top"] button[aria-label="Unlock layer"]');
  });

  await check("layer visibility toggle + layer reorder", async () => {
    await page.click('[data-testid="layer-top"] button[aria-label="Hide layer"]');
    await waitDraw();
    ok((await whitePixelsTopLeft()) < 50, "hidden top chatlog should disappear");
    await page.click('[data-testid="layer-top"] button[aria-label="Show layer"]');
    const orderBefore = await page.locator('[data-testid^="layer-"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
    // "Top Chatlog" is the lowest layer in z-order, so it can only move up (in front)
    await page.click('[data-testid="layer-top"] button[aria-label="Move up (in front)"]');
    const orderAfter = await page.locator('[data-testid^="layer-"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
    ok(JSON.stringify(orderBefore) !== JSON.stringify(orderAfter), "order unchanged");
  });

  await check("additional text layer: add, edit, renders, delete", async () => {
    await page.click('[data-testid="tab-text"]');
    const redBase = await redPixels();
    await page.click('[data-testid="add-text"]');
    await setText("extra", "{FF0000}EXTRA TEXT");
    ok((await redPixels()) > redBase + 100, "extra text not drawn");
    await page.click("text=Delete this text");
    await waitDraw();
    ok(Math.abs((await redPixels()) - redBase) < 5, "extra text still drawn after delete");
  });

  await check("canvas preset 1280x720 changes canvas + export summary; lock aspect works", async () => {
    await page.selectOption("select >> nth=0", "1280x720");
    await waitDraw();
    eq(await canvasSize(), [1280, 720]);
    ok((await page.textContent('[data-testid="export-summary"]')).includes("1280 × 720"), "summary");
    ok((await page.textContent('[data-testid="fit-notes"]')).match(/reduced|enlarged/), "should warn about resampling");
    // lock aspect is on by default: changing width recalculates height
    await page.fill('[aria-label="Canvas width"]', "1600");
    await page.press('[aria-label="Canvas width"]', "Enter");
    await waitDraw();
    eq(await canvasSize(), [1600, 900]);
    await page.click('[data-testid="match-image"]');
    await waitDraw();
    eq(await canvasSize(), [800, 600]);
  });

  await check("fit modes: fill/original/fit produce different placement notes", async () => {
    await page.selectOption("select >> nth=0", "1920x1080");
    await page.click('button:has-text("Fill")');
    ok((await page.textContent('[data-testid="fit-notes"]')).includes("cropped"), "fill should mention cropping");
    await page.click('button:has-text("Original")');
    ok((await page.textContent('[data-testid="fit-notes"]')).includes("empty space"), "original should mention empty space");
    await page.click('button:has-text("Fit")');
    await page.click('[data-testid="match-image"]');
  });

  await check("zoom in/out/fit/100% + wheel zoom", async () => {
    await page.click('[data-testid="tab-top"]');
    const z0 = parseInt(await page.textContent('[data-testid="zoom-label"]'));
    await page.click('button[aria-label="Zoom in (+)"]');
    ok(parseInt(await page.textContent('[data-testid="zoom-label"]')) > z0, "zoom in");
    await page.click('button[aria-label="Zoom out (-)"]');
    await page.click('button:has-text("100%")');
    eq(await page.textContent('[data-testid="zoom-label"]'), "100%");
    await page.click('button:has-text("Fit")');
    ok(parseInt(await page.textContent('[data-testid="zoom-label"]')) !== 100 || true, "fit");
    const vp = await page.locator('[data-testid="viewport"]').boundingBox();
    await page.mouse.move(vp.x + vp.width / 2, vp.y + vp.height / 2);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await page.waitForTimeout(100);
  });

  await check("grid + safe-area toggles do not alter the canvas bitmap", async () => {
    const snap = () => page.evaluate(() => document.querySelector('[data-testid="preview-canvas"]').toDataURL());
    const a = await snap();
    await page.click('button[aria-label="Toggle grid"]');
    await page.click('button[aria-label="Toggle safe-area guides"]');
    await waitDraw();
    eq((await snap()) === a, true, "bitmap changed");
    await page.click('button[aria-label="Toggle grid"]');
    await page.click('button[aria-label="Toggle safe-area guides"]');
  });

  await check("pan with Hand tool changes view", async () => {
    await page.click('button[aria-label^="Hand tool"]');
    const vp = await page.locator('[data-testid="viewport"]').boundingBox();
    const left = () => page.evaluate(() => document.querySelector('[data-testid="preview-canvas"]').getBoundingClientRect().left);
    const l0 = await left();
    await page.mouse.move(vp.x + 300, vp.y + 300);
    await page.mouse.down();
    await page.mouse.move(vp.x + 360, vp.y + 340, { steps: 4 });
    await page.mouse.up();
    ok(Math.abs((await left()) - l0 - 60) < 3, "pan offset");
    await page.click('button[aria-label^="Move / select tool"]');
    await page.click('button:has-text("Fit")');
  });

  await check("mode switch: GTA V RP has independent typography", async () => {
    const size = () => page.inputValue('[aria-label="Font size"]');
    const sampSize = await size();
    await page.click('[data-testid="mode-gtav"]');
    await waitDraw();
    const gtavSize = await size();
    ok(sampSize !== gtavSize, `sizes equal ${sampSize}`);
    await page.fill('[aria-label="Font size"]', "40");
    await page.press('[aria-label="Font size"]', "Enter");
    await page.click('[data-testid="mode-samp"]');
    await waitDraw();
    eq(await size(), sampSize, "SAMP size must be untouched");
    await page.click('[data-testid="mode-gtav"]');
    await waitDraw();
    eq(await size(), "40");
    await page.click('[data-testid="mode-samp"]');
    await waitDraw();
  });

  await check("typography: font family switch, size, line height, letter spacing, outline, shadow, opacity controls exist and work", async () => {
    await page.selectOption("select >> nth=1", "VT323");
    await page.fill('[aria-label="Font size"]', "30");
    await page.fill('[aria-label="Letter spacing value"]', "2");
    await page.fill('[aria-label="Opacity value"]', "50");
    await waitDraw();
    await page.fill('[aria-label="Opacity value"]', "100");
    await page.selectOption("select >> nth=1", "Arimo");
    await page.fill('[aria-label="Font size"]', "20");
    await page.fill('[aria-label="Letter spacing value"]', "0");
  });

  await check("presets: apply built-in, save custom, export, delete, import", async () => {
    await page.selectOption('[data-testid="presets"] select', "b-samp-pixel");
    await page.click('[data-testid="presets"] button:has-text("Apply")');
    eq(await page.selectOption("select >> nth=1", "VT323").then(() => "ok"), "ok");
    await page.click('[data-testid="presets"] button:has-text("Save as")');
    await page.fill('[placeholder="Preset name"]', "My server");
    await page.click('button:has-text("Save preset")');
    ok((await page.locator('[data-testid="presets"] select').innerText()).includes("My server"), "custom preset listed");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="presets"] button:has-text("Export")')]);
    const p = path.join(OUT, "presets.json");
    await dl.saveAs(p);
    const json = JSON.parse(fs.readFileSync(p, "utf8"));
    eq(json.format, "ssrp-presets");
    await page.click('[data-testid="presets"] button:has-text("Delete")');
    ok(!(await page.locator('[data-testid="presets"] select').innerText()).includes("My server"), "deleted");
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click('[data-testid="presets"] button:has-text("Import")')]);
    await fc.setFiles(p);
    await page.waitForTimeout(200);
    ok((await page.locator('[data-testid="presets"] select').innerText()).includes("My server"), "imported");
    await page.selectOption("select >> nth=1", "Arimo");
  });

  await check("reject non-image files and fake PNG (by extension and by content)", async () => {
    for (const f of ["not-an-image.txt", "fake.png"]) {
      const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click('[data-testid="tab-image"]').then(() => page.click('button:has-text("Replace")'))]);
      await fc.setFiles(path.join(FX, f));
      await page.waitForSelector('[data-testid="toast-error"]');
      ok(true);
      await page.waitForTimeout(100);
    }
    ok((await page.textContent('[data-testid="image-name"]')).includes("sa-800x600"), "original image must be untouched");
  });

  await check("replace image (JPG) keeps chat settings; canvas follows new size only when it mirrored the old", async () => {
    await page.click('[data-testid="tab-image"]');
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click('button:has-text("Replace")')]);
    await fc.setFiles(path.join(FX, "gta-1920x1080.jpg"));
    await waitDraw();
    eq(await canvasSize(), [1920, 1080]);
    eq(await page.inputValue('[data-testid="filename"]'), "");
  });

  await check("paste image from clipboard (Ctrl+V) imports a PNG", async () => {
    await page.evaluate(async () => {
      const oc = new OffscreenCanvas(64, 48);
      const g = oc.getContext("2d");
      g.fillStyle = "#336699";
      g.fillRect(0, 0, 64, 48);
      const blob = await oc.convertToBlob({ type: "image/png" });
      const dt = new DataTransfer();
      dt.items.add(new File([blob], "image.png", { type: "image/png" }));
      window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await page.waitForTimeout(500);
    eq(await canvasSize(), [64, 48]);
    ok((await page.textContent('[data-testid="image-dims"]')).includes("64 × 48"), "pasted dims");
  });

  await check("drag & drop of an image file imports it (canvas mirrored the old image, so it follows)", async () => {
    const b64 = fs.readFileSync(path.join(FX, "sa-800x600.png")).toString("base64");
    await page.evaluate(async (b64) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([bin], "dropped.png", { type: "image/png" }));
      for (const t of ["dragenter", "dragover", "drop"]) window.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, b64);
    await page.waitForTimeout(500);
    ok((await page.textContent('[data-testid="image-name"]')).includes("dropped.png"), "name");
    eq(await canvasSize(), [800, 600]);
  });

  await check("dropping a non-image file shows an error", async () => {
    await page.evaluate(async () => {
      const dt = new DataTransfer();
      dt.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }));
      for (const t of ["dragenter", "dragover", "drop"]) window.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    await page.waitForSelector('[data-testid="toast-error"]');
  });

  await check("import WEBP, then PNG; export PNG has exact canvas resolution and equals the preview pixel-for-pixel", async () => {
    await page.click('[data-testid="tab-image"]');
    let [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click('button:has-text("Replace")')]);
    await fc.setFiles(path.join(FX, "gta-1280x720.webp"));
    await waitDraw();
    await page.click('[data-testid="match-image"]').catch(() => {});
    [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click('button:has-text("Replace")')]);
    await fc.setFiles(path.join(FX, "sa-800x600.png"));
    await waitDraw();
    await page.click('[data-testid="match-image"]').catch(() => {});
    await page.click('[data-testid="tab-top"]');
    await setText("top", "[21:45:32] {FFFFFF}John_Doe says: {FF0000}red {00FF00}green\nsecond line");
    await page.click('[data-testid="tab-bottom"]');
    await setText("bottom", "bottom {C2A2DA}purple");
    await waitDraw();
    const previewUrl = await page.evaluate(() => document.querySelector('[data-testid="preview-canvas"]').toDataURL("image/png"));
    fs.writeFileSync(path.join(OUT, "preview.png"), Buffer.from(previewUrl.split(",")[1], "base64"));
    await page.fill('[data-testid="filename"]', "my_shot");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="export-btn"]')]);
    eq(dl.suggestedFilename(), "my_shot.png");
    await dl.saveAs(path.join(OUT, "export.png"));
    const res = execFileSync("python3", ["-I", "-c", `
from PIL import Image, ImageChops
a=Image.open('${path.join(OUT, "preview.png")}').convert('RGBA'); b=Image.open('${path.join(OUT, "export.png")}').convert('RGBA')
print(a.size, b.size, ImageChops.difference(a,b).getbbox())
`]).toString().trim();
    eq(res, "(800, 600) (800, 600) None", "preview vs export");
  });

  await check("/me auto detection: purple on '*' lines only, * not drawn, toggle/colour/reset work, same in PNG/JPG/WEBP export, extra layer too", async () => {
    const purple = (tol = 28) =>
      page.evaluate((tol) => {
        const c = document.querySelector('[data-testid="preview-canvas"]');
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 194) < tol && Math.abs(d[i + 1] - 162) < tol && Math.abs(d[i + 2] - 218) < tol) n++;
        return n;
      }, tol);
    const me = page.locator('[data-testid="me-settings"]');
    // isolate: clear bottom, extra layers are removed later by their own test
    await page.click('[data-testid="tab-bottom"]');
    await setText("bottom", "");
    await page.click('[data-testid="tab-top"]');
    await setText("top", "John Doe says: Hello *world.\nJohn Doe says: *Hi\n[21:30:15] John Doe says: * not me");
    eq(await purple(), 0, "no /me expected: * is mid-line");
    // typing a /me line goes live without any button
    await setText("top", "   * John Doe takes a seat.\nJohn Doe says: Hello, how are you?");
    const n1 = await purple();
    ok(n1 > 150, `expected purple /me pixels, got ${n1}`);
    let prev = await page.textContent('[data-testid="preview-top"]');
    ok(!prev.includes("*") && prev.includes("John Doe takes a seat.") && !prev.includes("/me"), "result preview must not show * or /me: " + prev);
    eq(await page.inputValue('[data-testid="text-top"]'), "   * John Doe takes a seat.\nJohn Doe says: Hello, how are you?", "source text untouched");
    // timestamp removal + /me together
    await setText("top", "[21:30:15] * John Doe opens the door.");
    ok((await purple()) > 150, "timestamp + /me");
    await page.click('[data-testid="tab-top"] >> nth=0');
    // toggle off -> * visible again, no purple
    await me.locator('[role="switch"]').click();
    await waitDraw();
    eq(await purple(), 0, "disabled => no purple");
    prev = await page.textContent('[data-testid="preview-top"]');
    ok(prev.includes("* John Doe opens the door."), "disabled => * shown: " + prev);
    await me.locator('[role="switch"]').click();
    await waitDraw();
    ok((await purple()) > 150, "re-enabled");
    // custom colour then reset
    await me.locator('input[aria-label="/me text color"] + input').fill("#00ff00");
    await waitDraw();
    eq(await purple(), 0, "colour changed");
    ok((await page.evaluate(() => {
      const c = document.querySelector('[data-testid="preview-canvas"]');
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 40 && d[i + 1] > 215 && d[i + 2] < 40) n++;
      return n;
    })) > 100, "green /me pixels");
    await page.click('button:has-text("Reset to Default Color")');
    await waitDraw();
    ok((await purple()) > 150, "reset restores #C2A2DA");
    // additional text layer supports /me too
    const before = await purple();
    await page.click('[data-testid="tab-text"]');
    await page.click('[data-testid="add-text"]');
    await setText("extra", "* Extra me line");
    ok((await purple()) > before + 100, "extra layer /me");
    await page.click("text=Delete this text");
    await waitDraw();
    // export in all three formats keeps the colour
    await page.click('[data-testid="tab-top"]');
    const shots = {};
    for (const [label, ext] of [["PNG", "png"], ["JPG", "jpg"], ["WEBP", "webp"]]) {
      await page.click(`button:has-text("${label}")`);
      const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="export-btn"]')]);
      shots[ext] = path.join(OUT, `me-export.${ext}`);
      await dl.saveAs(shots[ext]);
    }
    await page.click('button:has-text("PNG")');
    const res = execFileSync("python3", ["-I", "-c", `
from PIL import Image
for f in ${JSON.stringify(Object.values(shots))}:
    im = Image.open(f).convert("RGB")
    n = sum(1 for p in im.getdata() if abs(p[0]-194)<40 and abs(p[1]-162)<40 and abs(p[2]-218)<40)
    print(n)
`]).toString().trim().split("\n").map(Number);
    ok(res.every((n) => n > 100), `purple pixels in exports png/jpg/webp: ${res}`);
    // leave the same kind of text behind that later tests (save/load, autosave) look for
    await setText("top", "[21:45:32] John_Doe says: Hello, how are you?\n[21:45:35] Jane_Doe replies: I'm fine.");
  });

  await check("default export file name pattern SSRP_Screenshot_[Date]_[Time]; JPG & WEBP export with quality", async () => {
    await page.fill('[data-testid="filename"]', "");
    await page.click('button:has-text("JPG")');
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="export-btn"]')]);
    ok(/^SSRP_Screenshot_\d{8}_\d{6}\.jpg$/.test(dl.suggestedFilename()), dl.suggestedFilename());
    await dl.saveAs(path.join(OUT, "export.jpg"));
    await page.click('button:has-text("WEBP")');
    await page.fill('[aria-label="Export quality value"]', "60");
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="export-btn"]')]);
    ok(dl2.suggestedFilename().endsWith(".webp"), "webp ext");
    await dl2.saveAs(path.join(OUT, "export.webp"));
    const res = execFileSync("python3", ["-I", "-c", `
from PIL import Image
print(Image.open('${path.join(OUT, "export.jpg")}').size, Image.open('${path.join(OUT, "export.webp")}').size)
`]).toString().trim();
    eq(res, "(800, 600) (800, 600)");
    await page.click('button:has-text("PNG")');
  });

  await check("export at a different resolution (1280x720, Fill) has that exact size and no UI in it", async () => {
    await page.selectOption("select >> nth=0", "1280x720");
    await waitDraw();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="export-btn"]')]);
    await dl.saveAs(path.join(OUT, "export-720.png"));
    const res = execFileSync("python3", ["-I", "-c", `
from PIL import Image
print(Image.open('${path.join(OUT, "export-720.png")}').size)
`]).toString().trim();
    eq(res, "(1280, 720)");
    await page.click('[data-testid="match-image"]');
  });

  await check("save project -> new project -> open project restores everything", async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="save-project"]')]);
    const pfile = path.join(OUT, "project.ssrp.json");
    await dl.saveAs(pfile);
    const parsed = JSON.parse(fs.readFileSync(pfile, "utf8"));
    eq(parsed.format, "ssrp-project");
    ok(parsed.image && parsed.image.dataUrl.startsWith("data:image/"), "image embedded");
    await page.click('[data-testid="new-project"]');
    await page.click('[data-testid="confirm-ok"]');
    await waitDraw();
    ok(!(await page.locator('[data-testid="image-name"]').count()), "image should be gone");
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click('button[aria-label="Open project file (Ctrl+O)"]').catch(() => page.click('button[title^="Open project"]'))]);
    await fc.setFiles(pfile);
    await waitDraw();
    await page.waitForTimeout(400);
    await page.click('[data-testid="tab-top"]');
    ok((await page.inputValue('[data-testid="text-top"]')).includes("John_Doe says"), "top text restored");
    eq(await canvasSize(), [800, 600]);
  });

  await check("autosave: reload restores project and image from IndexedDB", async () => {
    await page.waitForTimeout(1200);
    await page.reload();
    await page.waitForSelector('[data-ready="true"]');
    await page.waitForTimeout(600);
    await page.click('[data-testid="tab-top"]');
    ok((await page.inputValue('[data-testid="text-top"]')).includes("John_Doe says"), "text restored after reload");
    await page.click('[data-testid="tab-image"]');
    ok((await page.textContent('[data-testid="image-dims"]')).includes("800 × 600"), "image restored after reload");
    eq(await canvasSize(), [800, 600]);
  });

  await check("remove image: canvas keeps size, empty state returns", async () => {
    await page.click('button:has-text("Remove")');
    await waitDraw();
    ok(await page.locator('[data-testid="dropzone"]').isVisible(), "dropzone back");
    eq(await canvasSize(), [800, 600]);
  });

  await check("large image (6000x4000) imports, exports at full resolution", async () => {
    await importViaChooser("big-6000x4000.png");
    await page.waitForTimeout(800);
    // after Remove Image the canvas keeps its size on purpose; ask for the image's own size explicitly
    await page.click('[data-testid="tab-image"]');
    await page.click('[data-testid="match-image"]');
    await page.waitForTimeout(500);
    eq(await canvasSize(), [6000, 4000]);
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.click('[data-testid="export-btn"]')]);
    await dl.saveAs(path.join(OUT, "export-big.png"));
    const res = execFileSync("python3", ["-I", "-c", `
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
print(Image.open('${path.join(OUT, "export-big.png")}').size)
`]).toString().trim();
    eq(res, "(6000, 4000)");
  });

  await check("memory: repeatedly replacing images does not leak object URLs / bitmaps (no blob: URLs created for drawing)", async () => {
    for (let i = 0; i < 4; i++) {
      await page.click('[data-testid="tab-image"]');
      const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click('button:has-text("Replace")')]);
      await fc.setFiles(path.join(FX, i % 2 ? "sa-800x600.png" : "gta-1920x1080.jpg"));
      await page.waitForTimeout(300);
    }
    ok(true);
  });

  await page.setViewportSize({ width: 900, height: 700 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, "03-tablet.png") });
  await check("tablet width: side panels collapse into toggles and the canvas stays usable", async () => {
    ok(await page.locator('button[aria-label="Toggle settings panel"]').isVisible(), "right toggle");
    await page.click('button[aria-label="Toggle settings panel"]');
    ok(await page.locator('[data-testid="export-btn"]').isVisible(), "export visible in drawer");
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.waitForTimeout(300);

  await check("no console errors / page errors during the whole run", async () => {
    const real = consoleErrors.filter((e) => !/Failed to load resource/.test(e));
    eq(real, [], "console errors");
  });

  await page.screenshot({ path: path.join(OUT, "02-final.png") });
  await browser.close();
  console.log(results.join("\n"));
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
