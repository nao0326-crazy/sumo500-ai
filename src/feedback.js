export const FEEDBACK_CATEGORIES = [
  "不具合・バグ",
  "物理エンジン",
  "AI・対戦",
  "操作性・UI",
  "改善案・要望",
  "その他・文句"
];

export function validateFeedbackInput(category, message) {
  if (!FEEDBACK_CATEGORIES.includes(category)) return "内容の種類を選んでください。";
  if (typeof message !== "string" || message.trim().length < 3) return "内容を3文字以上入力してください。";
  if (message.length > 4000) return "本文は4,000文字以内にしてください。";
  return null;
}

function collectDiagnostics(appVersion) {
  const screenSize = typeof window !== "undefined" && window.screen
    ? `${window.screen.width}×${window.screen.height}`
    : "不明";
  const viewport = typeof window !== "undefined"
    ? `${window.innerWidth}×${window.innerHeight}`
    : "不明";
  let timeZone = "不明";
  try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "不明"; } catch { /* optional */ }

  return {
    appVersion: String(appVersion || "不明").slice(0, 40),
    page: typeof window !== "undefined" ? window.location.pathname : "/",
    sentAt: new Date().toISOString(),
    language: typeof navigator !== "undefined" ? navigator.language : "不明",
    timeZone,
    browser: typeof navigator !== "undefined" ? navigator.userAgent : "不明",
    screen: screenSize,
    viewport,
    online: typeof navigator !== "undefined" ? navigator.onLine : false
  };
}

export function openFeedbackDialog({ appVersion = "不明" } = {}) {
  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const overlay = document.createElement("div");
    overlay.className = "feedback-overlay";
    overlay.innerHTML = `
      <section class="feedback-dialog" role="dialog" aria-modal="true" aria-labelledby="feedback-title">
        <div class="feedback-heading">
          <div><span class="eyebrow">SUMO 500 / FEEDBACK</span><h2 id="feedback-title">意見・不具合を送る</h2></div>
          <button class="feedback-close" type="button" aria-label="閉じる" data-feedback-close>×</button>
        </div>
        <p class="feedback-lead">不満もバグ報告も改善案も、そのまま送って大丈夫。</p>
        <form data-feedback-form>
          <label class="feedback-field"><span>内容の種類</span>
            <select name="category" required>
              ${FEEDBACK_CATEGORIES.map((item) => `<option value="${item}">${item}</option>`).join("")}
            </select>
          </label>
          <label class="feedback-field"><span>具体的な内容</span>
            <textarea name="message" rows="5" maxlength="4000" required placeholder="何が起きたか、どう感じたかを自由に書いてね。"></textarea>
          </label>
          <label class="feedback-attach"><input type="checkbox" name="includeDiagnostics" checked><span><strong>アプリ情報を一緒に送る</strong><small>バージョン・表示画面・ブラウザ・画面サイズ。AIデータや対戦履歴、端末内ファイルは送信しません。</small></span></label>
          <label class="feedback-honeypot" aria-hidden="true">この欄は空のままにしてください<input name="website" type="text" tabindex="-1" autocomplete="off"></label>
          <p class="feedback-privacy">送信先：アプリ管理者。内容は通知メールとして届きます。</p>
          <p class="feedback-status" role="status" aria-live="polite" data-feedback-status></p>
          <button class="feedback-submit" type="submit">フィードバックを送信 <span>→</span></button>
        </form>
        <p class="feedback-version" data-feedback-version></p>
      </section>`;
    document.body.appendChild(overlay);
    overlay.querySelector("[data-feedback-version]").textContent = `SUMO 500 v${appVersion}`;

    let settled = false;
    const close = () => {
      if (settled) return;
      settled = true;
      document.removeEventListener("keydown", onKeyDown);
      overlay.remove();
      previousFocus?.focus?.();
      resolve();
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") close();
    };
    overlay.querySelector("[data-feedback-close]").addEventListener("click", close);
    overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
    document.addEventListener("keydown", onKeyDown);

    const form = overlay.querySelector("[data-feedback-form]");
    const submit = overlay.querySelector(".feedback-submit");
    const status = overlay.querySelector("[data-feedback-status]");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const formData = new FormData(form);
      const category = String(formData.get("category") || "");
      const message = String(formData.get("message") || "");
      const validationError = validateFeedbackInput(category, message);
      if (validationError) {
        status.textContent = validationError;
        status.className = "feedback-status error";
        return;
      }

      submit.disabled = true;
      submit.textContent = "送信中…";
      status.textContent = "送信しています。";
      status.className = "feedback-status";
      const includeDiagnostics = form.elements.includeDiagnostics.checked;
      const payload = {
        category,
        message: message.trim(),
        includeDiagnostics,
        diagnostics: includeDiagnostics ? collectDiagnostics(appVersion) : null,
        website: String(formData.get("website") || "")
      };

      try {
        const response = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.ok) throw new Error(result.error || "送信できませんでした。");
        status.textContent = "送信完了！フィードバックを受け取りました。ありがとう！";
        status.className = "feedback-status success";
        submit.textContent = "送信しました ✓";
        submit.disabled = true;
      } catch (error) {
        status.textContent = error?.message || "送信に失敗しました。通信状態を確認して再送してください。";
        status.className = "feedback-status error";
        submit.textContent = "もう一度送信する";
        submit.disabled = false;
      }
    });

    form.elements.message.focus();
  });
}
