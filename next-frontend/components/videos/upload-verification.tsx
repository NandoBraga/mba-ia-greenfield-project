"use client";
import { useState } from "react";

export function UploadVerification() {
  const [videoId, setVideoId] = useState("");
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<"idle" | "uploading" | "ready" | "error">("idle");
  async function start() {
    setStatus("uploading"); setProgress(25);
    try { const response = await fetch("/api/videos/uploads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ videoId, idempotencyKey: crypto.randomUUID(), declaredSizeBytes: 1, contentType: "video/mp4" }) }); if (!response.ok) throw new Error("upload start failed"); setProgress(100); setStatus("ready"); } catch { setStatus("error"); }
  }
  return <section aria-label="Video upload verification"><label htmlFor="video-id">Video draft ID</label><input id="video-id" value={videoId} onChange={(e) => setVideoId(e.target.value)} /><button type="button" onClick={start} disabled={!videoId || status === "uploading"}>Start upload</button><progress max={100} value={progress} aria-label="Upload progress" />{status === "ready" && <p>Upload ready</p>}{status === "error" && <p role="alert">Upload failed</p>}</section>;
}
