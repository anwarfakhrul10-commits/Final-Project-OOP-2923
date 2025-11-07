const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const https = require("https");

let DATA_DIR, FILE;

// ---------- Data Store ----------
function initStorePaths() {
  const projectData = path.join(__dirname, "data");
  app.setPath("userData", projectData);
  DATA_DIR = app.getPath("userData");
  FILE = path.join(DATA_DIR, "userData.json");
}

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, "[]", "utf8");
}

function readStore() {
  ensureStore();
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8") || "[]");
  } catch {
    return [];
  }
}

function writeStore(data) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2), "utf8");
}

// ---------- Window ----------
function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 850,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
}

app.whenReady().then(() => {
  initStorePaths();
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// ---------- CRUD ----------
ipcMain.on("add-book", (_e, item) => {
  const data = readStore();
  if (!data.find((x) => x.key === item.key)) {
    data.push(item);
    writeStore(data);
  }
});

ipcMain.handle("get-books", () => readStore());
ipcMain.handle("save-book", (_e, updated) => {
  const data = readStore();
  const idx = data.findIndex((x) => x.key === updated.key);
  if (idx !== -1) data[idx] = updated;
  writeStore(data);
  return true;
});
ipcMain.handle("delete-book", (_e, key) => {
  const data = readStore().filter((x) => x.key !== key);
  writeStore(data);
  return true;
});

// ---------- Author Search ----------
ipcMain.handle("fetch-author", async (_e, authorName) => {
  return new Promise((resolve) => {
    try {
      if (!authorName) return resolve({ error: "Missing author name" });

      const url = `https://openlibrary.org/search/authors.json?q=${encodeURIComponent(
        authorName
      )}`;
      console.log("🔍 Searching author:", url);

      https
        .get(url, { rejectUnauthorized: false }, (res) => {
          let data = "";
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () => {
            try {
              const json = JSON.parse(data);
              console.log("✅ Authors found:", json.docs?.length || 0);
              resolve(json);
            } catch (e) {
              console.error("❌ JSON parse error:", e);
              resolve({ error: "Invalid JSON" });
            }
          });
        })
        .on("error", (err) => {
          console.error("❌ https.get error:", err);
          resolve({ error: err.message });
        });
    } catch (err) {
      console.error("❌ Fetch author error:", err);
      resolve({ error: err.message });
    }
  });
});

// ---------- FIXED: Works Fetch (handles both key + name) ----------
ipcMain.handle("fetch-works", async (_e, authorKeyOrName) => {
  return new Promise((resolve) => {
    try {
      if (!authorKeyOrName)
        return resolve({ error: "Missing author key or name" });

      const isKey = authorKeyOrName.startsWith("/authors/");
      const authorQuery = isKey
        ? authorKeyOrName.replace("/authors/", "")
        : authorKeyOrName;

      const url = `https://openlibrary.org/search.json?author=${encodeURIComponent(
        authorQuery
      )}&limit=20`;

      console.log("📚 Fetching works from:", url);

      https
        .get(url, { rejectUnauthorized: false }, (res) => {
          let data = "";
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () => {
            try {
              const json = JSON.parse(data);
              console.log("✅ Books found:", json.docs?.length || 0);

              if (json.docs && json.docs.length > 0) {
                resolve({ entries: json.docs });
              } else {
                resolve({ error: "No books found", entries: [] });
              }
            } catch (e) {
              console.error("❌ JSON parse error:", e);
              resolve({ error: "Invalid JSON", entries: [] });
            }
          });
        })
        .on("error", (err) => {
          console.error("❌ https.get error:", err);
          resolve({ error: err.message, entries: [] });
        });
    } catch (err) {
      console.error("❌ Fetch works error:", err);
      resolve({ error: err.message, entries: [] });
    }
  });
});

// ---------- Open Reader Popup ----------
ipcMain.handle("openReader", async (_e, url) => {
  try {
    const readerWin = new BrowserWindow({
      width: 900,
      height: 700,
      title: "📖 LunaReads Reader",
      backgroundColor: "#0f172a",
      autoHideMenuBar: true,
      resizable: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    readerWin.loadURL(url);
    readerWin.on("closed", () => console.log("Reader window closed"));
  } catch (err) {
    console.error("❌ Failed to open reader window:", err);
  }
});
