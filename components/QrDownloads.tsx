"use client";

import { useState } from "react";

export interface QrTarget {
  // The page's normal slug, used as the list key.
  slug: string;
  business: string;
  // Button text in the list, e.g. "Oakville".
  shortName: string;
  // The two lines printed under the code in the labeled version.
  title: string;
  subtitle: string;
  // What the code opens. For renovation pages this is the random address, so
  // a fresh download matches the codes already printed.
  url: string;
}

const SIZE = 2400; // pixels, about 20 cm at 300 dpi
const LABEL_HEIGHT = 520;

// Draws one line centred, shrinking the font until it fits the width.
function drawLine(ctx: CanvasRenderingContext2D, text: string, y: number, size: number, bold: boolean, width: number) {
  const font = (px: number) => `${bold ? "bold " : ""}${px}px Arial, Helvetica, sans-serif`;
  ctx.font = font(size);
  const wide = ctx.measureText(text).width;
  const room = width * 0.92;
  if (wide > room) ctx.font = font(Math.floor((size * room) / wide));
  ctx.fillText(text, width / 2, y);
}

// The code is made here in the browser, so nothing is stored on the server.
async function makePng(target: QrTarget, labeled: boolean): Promise<Blob> {
  const QRCode = (await import("qrcode")).default;
  const code = document.createElement("canvas");
  // Error correction Q and a 4 module margin, the same as the print files.
  await QRCode.toCanvas(code, target.url, {
    width: SIZE,
    margin: 4,
    errorCorrectionLevel: "Q",
    color: { dark: "#000000", light: "#ffffff" },
  });

  let canvas = code;
  if (labeled) {
    canvas = document.createElement("canvas");
    canvas.width = code.width;
    canvas.height = code.height + LABEL_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(code, 0, 0);
    ctx.textAlign = "center";
    ctx.fillStyle = "#111111";
    drawLine(ctx, target.title, code.height + 230, 190, true, canvas.width);
    ctx.fillStyle = "#333333";
    drawLine(ctx, target.subtitle, code.height + 430, 150, false, canvas.width);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't make the image"))), "image/png"),
  );
}

function save(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before freeing it.
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

export default function QrDownloads({ targets }: { targets: QrTarget[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function download(target: QrTarget, labeled: boolean) {
    setBusy(`${target.slug}:${labeled}`);
    setError("");
    try {
      const name = target.subtitle === "Leave a review" ? target.title : `${target.title} ${target.subtitle}`;
      save(await makePng(target, labeled), `${name} QR${labeled ? "" : " (plain)"}.png`);
    } catch {
      setError("Couldn't make that QR code. Try again, or try another browser.");
    } finally {
      setBusy(null);
    }
  }

  const businesses = [...new Set(targets.map((t) => t.business))];

  return (
    <section className="mt-5 rounded-2xl border border-border bg-surface p-4">
      <h2 className="font-semibold text-text">QR codes</h2>
      <p className="mt-1 text-sm text-text-muted">
        Download a PNG for any page. &ldquo;Labeled&rdquo; prints the name under the code;
        &ldquo;Plain&rdquo; is the code by itself.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-400">
          {error}
        </p>
      )}
      {businesses.map((business) => (
        <div key={business} className="mt-4">
          <h3 className="text-sm font-medium text-text-muted">{business}</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {targets
              .filter((t) => t.business === business)
              .map((t) => (
                <li
                  key={t.slug}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                >
                  <span className="min-w-0 text-sm text-text">
                    {t.shortName}
                    <span className="block break-all text-xs text-text-muted">{t.url.replace("https://", "")}</span>
                  </span>
                  <span className="flex gap-2">
                    {[true, false].map((labeled) => (
                      <button
                        key={String(labeled)}
                        type="button"
                        onClick={() => download(t, labeled)}
                        disabled={busy !== null}
                        aria-label={`Download ${labeled ? "labeled" : "plain"} QR code for ${t.title} ${t.subtitle}`}
                        className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-sm text-text transition hover:border-teal-bright disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busy === `${t.slug}:${labeled}` ? "Making…" : labeled ? "Labeled" : "Plain"}
                      </button>
                    ))}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
