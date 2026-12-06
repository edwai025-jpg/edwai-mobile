import express, { Router, type IRouter } from "express";

const router: IRouter = Router();
const UPSTREAM = "https://edwai-api-953672603784.asia-south1.run.app";

async function proxyHandler(req: any, res: any) {
  const sub = req.params[0] ?? "";
  const query = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
  const upstreamUrl = `${UPSTREAM}/api/${sub}${query}`;
  const multipart = req.headers["content-type"]?.startsWith("multipart/form-data");

  const forwardHeaders: Record<string, string> = {
    "content-type": multipart ? req.headers["content-type"] : "application/json",
  };

  if (req.headers.accept) {
    forwardHeaders["accept"] = req.headers.accept as string;
  }
  if (req.headers.authorization) {
    forwardHeaders["authorization"] = req.headers.authorization as string;
  }
  if (typeof req.headers["x-org-subdomain"] === "string") {
    forwardHeaders["x-org-subdomain"] = req.headers["x-org-subdomain"];
  }
  const controller = new AbortController();
  res.once?.("close", () => { if (!res.writableEnded) controller.abort(); });

  try {
    const init: RequestInit = {
      method: req.method,
      headers: forwardHeaders,
      signal: controller.signal,
    };
    if (req.method !== "GET" && req.method !== "HEAD") {
      init.body = multipart ? req.body : req.body === undefined ? undefined : JSON.stringify(req.body);
    }

    const upstream = await fetch(upstreamUrl, init);
    const contentType = upstream.headers.get("content-type") ?? "application/json";

    res.status(upstream.status);

    if (contentType.includes("text/event-stream") || contentType.includes("application/x-ndjson")) {
      res.set({
        "content-type": contentType,
        "cache-control": "private, no-store, no-transform",
        "connection": "keep-alive",
        "x-accel-buffering": "no",
      });
      res.flushHeaders?.();

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = (upstream.body as ReadableStream<Uint8Array>).getReader();

      res.on?.("close", () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
        if (typeof (res as any).flush === "function") (res as any).flush();
      }
      res.end();
      return;
    }

    // Authenticated profile images must stay binary and must not be shared-cached.
    if (contentType.startsWith("image/") || contentType.startsWith("audio/")) {
      res.set("content-type", contentType);
      res.set("cache-control", "private, no-store");
      const transcript = upstream.headers.get("x-explain-text");
      if (transcript) {
        res.set("x-explain-text", transcript);
        res.set("access-control-expose-headers", "X-Explain-Text");
      }
      res.send(Buffer.from(await upstream.arrayBuffer()));
      return;
    }
    const text = await upstream.text();
    res.set("content-type", contentType);
    res.send(text);
  } catch {
    // Once streaming started, close the interrupted transport rather than
    // appending JSON that could be mistaken for a successful Tutor completion.
    if (res.headersSent) res.end();
    else if (!controller.signal.aborted) res.status(502).json({ detail: "Proxy error — upstream unreachable" });
  }
}

// Preserve the multipart boundary and bytes; JSON middleware intentionally skips it.
// Voice accepts 10 MiB of audio plus 64 KiB of multipart framing on the existing upstream.
router.all(/^\/edwai\/(transcribe-voice-question)$/, express.raw({ type: "multipart/form-data", limit: 10 * 1024 * 1024 + 64 * 1024 }), proxyHandler);
router.all(/^\/edwai\/(.*)$/, express.raw({ type: "multipart/form-data", limit: "6mb" }), proxyHandler);

export default router;
