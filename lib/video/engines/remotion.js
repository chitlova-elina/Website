const fs = require("fs");
const path = require("path");
const http = require("http");
const { root } = require("../../config");

const REMOTION_ENTRY = path.join(root, "video", "remotion", "src", "index.ts");
const REMOTION_ROOT = path.join(root, "video", "remotion");

let bundleCache = null;

async function ensureBundle(onProgress) {
  if (bundleCache && fs.existsSync(bundleCache)) return bundleCache;
  if (typeof onProgress === "function") {
    onProgress({ progress: 82, stage: "Remotion · bundling" });
  }
  const { bundle } = require("@remotion/bundler");
  const out = await bundle({
    entryPoint: REMOTION_ENTRY,
    rootDir: REMOTION_ROOT,
    publicDir: path.join(REMOTION_ROOT, "public"),
    onProgress: undefined
  });
  bundleCache = out;
  return out;
}

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".mp4" || ext === ".mov" || ext === ".webm") return "video/mp4";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".m4a") return "audio/mp4";
  return "application/octet-stream";
}

/**
 * Раздаёт локальные файлы по http:// — OffthreadVideo/Img/Audio
 * в Remotion не умеют file://.
 */
function startAssetServer(rootDir) {
  const server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      const rel = urlPath.replace(/^\/+/, "");
      const filePath = path.normalize(path.join(rootDir, rel));
      if (!filePath.startsWith(path.normalize(rootDir))) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const stat = fs.statSync(filePath);
      const range = req.headers.range;
      if (range) {
        const m = /^bytes=(\d+)-(\d+)?$/.exec(range);
        if (m) {
          const start = Number(m[1]);
          const end = m[2] ? Number(m[2]) : stat.size - 1;
          res.writeHead(206, {
            "Content-Range": `bytes ${start}-${end}/${stat.size}`,
            "Accept-Ranges": "bytes",
            "Content-Length": end - start + 1,
            "Content-Type": contentTypeFor(filePath)
          });
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
      res.writeHead(200, {
        "Content-Length": stat.size,
        "Content-Type": contentTypeFor(filePath),
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": "*"
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (error) {
      res.writeHead(500);
      res.end(String(error.message || error));
    }
  });

  return new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((resClose) => {
            server.close(() => resClose());
          })
      });
    });
    server.on("error", reject);
  });
}

function stageAssets(stageDir, props) {
  fs.mkdirSync(stageDir, { recursive: true });
  const mapped = {
    baseVideo: "",
    brollVideo: "",
    pipVideo: "",
    graphicsDir: "",
    sfx: []
  };

  if (props.baseVideo && fs.existsSync(props.baseVideo)) {
    const dest = path.join(stageDir, "base.mp4");
    fs.copyFileSync(props.baseVideo, dest);
    mapped.baseVideo = "base.mp4";
  }

  if (props.brollVideo && fs.existsSync(props.brollVideo)) {
    const ext = path.extname(props.brollVideo) || ".mp4";
    const dest = path.join(stageDir, `broll${ext}`);
    fs.copyFileSync(props.brollVideo, dest);
    mapped.brollVideo = path.basename(dest);
  }

  if (props.pipVideo && fs.existsSync(props.pipVideo)) {
    if (props.brollVideo && path.resolve(props.pipVideo) === path.resolve(props.brollVideo) && mapped.brollVideo) {
      mapped.pipVideo = mapped.brollVideo;
    } else {
      const ext = path.extname(props.pipVideo) || ".mp4";
      const dest = path.join(stageDir, `pip${ext}`);
      fs.copyFileSync(props.pipVideo, dest);
      mapped.pipVideo = path.basename(dest);
    }
  } else {
    mapped.pipVideo = mapped.brollVideo || "";
  }

  if (props.graphicsDir && fs.existsSync(props.graphicsDir)) {
    const gfxDest = path.join(stageDir, "gfx");
    fs.mkdirSync(gfxDest, { recursive: true });
    const files = fs
      .readdirSync(props.graphicsDir)
      .filter((f) => /^frame_\d+\.png$/i.test(f));
    for (const file of files) {
      fs.copyFileSync(path.join(props.graphicsDir, file), path.join(gfxDest, file));
    }
    mapped.graphicsDir = "gfx";
  }

  mapped.sfx = (props.sfx || []).map((item, i) => {
    if (!item?.src || !fs.existsSync(item.src)) return null;
    const ext = path.extname(item.src) || ".wav";
    const name = `sfx_${i}${ext}`;
    fs.copyFileSync(item.src, path.join(stageDir, name));
    return { ...item, src: name };
  }).filter(Boolean);

  return mapped;
}

function toHttp(baseUrl, rel) {
  if (!rel) return "";
  if (/^https?:\/\//i.test(rel)) return rel;
  return `${baseUrl}/${String(rel).replace(/^\/+/, "").replace(/\\/g, "/")}`;
}

/**
 * Финальный MP4: съёмка + B-roll + прозрачные кадры HyperFrames + субтитры + SFX.
 */
async function renderTalkingHeadWithRemotion({
  outputPath,
  props,
  onProgress
}) {
  const exportId = props.exportId || `rm_${Date.now().toString(36)}`;
  const serveUrl = await ensureBundle(onProgress);
  const { selectComposition, renderMedia } = require("@remotion/renderer");

  if (typeof onProgress === "function") {
    onProgress({ progress: 86, stage: `Remotion · ${exportId}` });
  }

  const stageDir = path.join(root, "data", "tmp", "remotion_stage", exportId);
  if (fs.existsSync(stageDir)) {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
  const staged = stageAssets(stageDir, props);
  const assetServer = await startAssetServer(stageDir);

  try {
    const inputProps = {
      ...props,
      exportId,
      baseVideo: toHttp(assetServer.baseUrl, staged.baseVideo),
      brollVideo: toHttp(assetServer.baseUrl, staged.brollVideo),
      pipVideo: toHttp(assetServer.baseUrl, staged.pipVideo),
      graphicsDir: staged.graphicsDir
        ? toHttp(assetServer.baseUrl, staged.graphicsDir)
        : "",
      sfx: staged.sfx.map((item) => ({
        ...item,
        src: toHttp(assetServer.baseUrl, item.src)
      }))
    };

    const composition = await selectComposition({
      serveUrl,
      id: "TalkingHeadReel",
      inputProps
    });

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    await renderMedia({
      composition: {
        ...composition,
        durationInFrames: Math.max(
          30,
          Number(props.durationInFrames) || composition.durationInFrames
        )
      },
      serveUrl,
      codec: "h264",
      outputLocation: outputPath,
      inputProps,
      chromiumOptions: { gl: "angle" },
      concurrency: Math.min(4, require("os").cpus().length || 2),
      onProgress: ({ progress }) => {
        if (typeof onProgress === "function") {
          onProgress({
            progress: 86 + Math.round((progress || 0) * 10),
            stage: `Remotion · ${(progress * 100).toFixed(0)}%`
          });
        }
      }
    });

    return {
      exportId,
      outputPath,
      compositionId: "TalkingHeadReel",
      serveUrl,
      assetBaseUrl: assetServer.baseUrl
    };
  } finally {
    await assetServer.close();
  }
}

module.exports = {
  REMOTION_ENTRY,
  renderTalkingHeadWithRemotion,
  ensureBundle
};
