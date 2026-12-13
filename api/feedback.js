const recentByIp = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_WINDOW = 4;
const MAX_MESSAGE_LENGTH = 4000;

function send(res, status, body) {
  return res.status(status).json(body);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function getClientKey(req) {
  // Used only for a short-lived in-memory rate limit; never included in email.
  const forwarded = req.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "unknown";
  return ip.slice(0, 100) || "unknown";
}

function clean(value, max = 300) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(res, 405, { error: "Method not allowed." });
  }

  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return send(res, 403, { error: "Invalid origin." });
    } catch {
      return send(res, 403, { error: "Invalid origin." });
    }
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { return send(res, 400, { error: "送信内容を読み取れませんでした。" }); }
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return send(res, 400, { error: "送信内容を読み取れませんでした。" });
  }

  // Honeypot: silently accept automated submissions without sending email.
  if (clean(body.website, 200)) return send(res, 200, { ok: true });

  const category = clean(body.category, 40);
  const message = clean(body.message, MAX_MESSAGE_LENGTH);
  const allowedCategories = ["不具合・バグ", "物理エンジン", "AI・対戦", "操作性・UI", "改善案・要望", "その他・文句"];
  if (!allowedCategories.includes(category)) return send(res, 400, { error: "内容の種類を選び直してください。" });
  if (message.length < 3) return send(res, 400, { error: "内容を3文字以上入力してください。" });
  if (typeof body.message === "string" && body.message.length > MAX_MESSAGE_LENGTH) {
    return send(res, 400, { error: "本文は4,000文字以内にしてください。" });
  }

  const now = Date.now();
  for (const [key, timestamps] of recentByIp) {
    const active = timestamps.filter((time) => now - time < WINDOW_MS);
    if (active.length) recentByIp.set(key, active);
    else recentByIp.delete(key);
  }
  const clientKey = getClientKey(req);
  const timestamps = recentByIp.get(clientKey) || [];
  if (timestamps.length >= MAX_PER_WINDOW) return send(res, 429, { error: "送信回数が多すぎます。少し時間をおいて再送してください。" });
  timestamps.push(now);
  recentByIp.set(clientKey, timestamps);

  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.FEEDBACK_TO_EMAIL;
  if (!apiKey || !to) {
    return send(res, 503, { error: "フィードバック送信の準備がまだ完了していません。管理者に知らせてください。" });
  }

  const diagnostics = body.includeDiagnostics && body.diagnostics && typeof body.diagnostics === "object"
    ? {
        appVersion: clean(body.diagnostics.appVersion, 40),
        page: clean(body.diagnostics.page, 120),
        sentAt: clean(body.diagnostics.sentAt, 50),
        language: clean(body.diagnostics.language, 40),
        timeZone: clean(body.diagnostics.timeZone, 80),
        browser: clean(body.diagnostics.browser, 500),
        screen: clean(body.diagnostics.screen, 80),
        viewport: clean(body.diagnostics.viewport, 80),
        online: Boolean(body.diagnostics.online)
      }
    : null;

  const lines = [
    "SUMO 500 アプリ内フィードバック",
    "",
    "カテゴリ: " + category,
    "",
    "内容:",
    message,
    "",
    diagnostics ? [
      "--- アプリ情報（ユーザーが添付を選択）---",
      "バージョン: " + (diagnostics.appVersion || "不明"),
      "画面: " + (diagnostics.page || "不明"),
      "送信日時: " + (diagnostics.sentAt || "不明"),
      "言語: " + (diagnostics.language || "不明"),
      "タイムゾーン: " + (diagnostics.timeZone || "不明"),
      "ブラウザ: " + (diagnostics.browser || "不明"),
      "画面サイズ: " + (diagnostics.screen || "不明"),
      "表示領域: " + (diagnostics.viewport || "不明"),
      "オンライン: " + (diagnostics.online ? "はい" : "いいえ")
    ].join("\n") : "アプリ情報: 添付なし"
  ];
  const textBody = lines.join("\n");
  const htmlBody = "<div style=\"font-family: sans-serif; line-height:1.7; white-space:pre-wrap\">" + escapeHtml(textBody) + "</div>";

  let providerResponse;
  try {
    providerResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: process.env.FEEDBACK_FROM_EMAIL || "SUMO500 <onboarding@resend.dev>",
        to: [to],
        subject: "[SUMO500 Feedback] " + category,
        text: textBody,
        html: htmlBody
      })
    });
  } catch (error) {
    console.error("[feedback] Resend network error:", error?.message || "unknown");
    return send(res, 502, { error: "メール送信サービスに接続できませんでした。時間をおいて再送してください。" });
  }

  if (!providerResponse.ok) {
    const providerError = await providerResponse.json().catch(() => ({}));
    console.error("[feedback] Resend rejected email:", providerResponse.status, providerError?.message || "unknown");
    return send(res, 502, { error: "メール送信に失敗しました。管理者側のメール設定を確認してください。" });
  }

  const result = await providerResponse.json().catch(() => ({}));
  return send(res, 200, { ok: true, id: clean(result?.id, 100) });
}
