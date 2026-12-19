import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import api from "../../services/api";
import { tourError } from "./ai-tour-api";
import { Field, inputClass, panel, primary, shortTimestamp } from "./AiTourUi";

type Citation = { href: string; title: string };
interface GroundedResult {
  text: string;
  sources: Citation[];
  suggestions: string;
  retrievedAt: string;
}

function suggestionLinks(html: string): Citation[] {
  const template = document.createElement("template");
  template.innerHTML = html;
  const anchors = Array.from(template.content.querySelectorAll("a[href]"));
  const links = anchors.flatMap((anchor) => {
    const title = anchor.textContent;
    try {
      const url = new URL(anchor.getAttribute("href") || "");
      const googleSearch =
        url.hostname === "www.google.com" && url.pathname === "/search";
      const googleRedirect =
        url.hostname === "vertexaisearch.cloud.google.com" &&
        url.pathname.startsWith("/grounding-api-redirect/");
      return title?.trim() &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        (googleSearch || googleRedirect)
        ? [{ href: url.href, title }]
        : [];
    } catch {
      return [];
    }
  });
  return links.length === anchors.length ? links : [];
}

export function AiTourGrounding({ tourId }: { tourId: string }) {
  const [enabled, setEnabled] = useState(false);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<GroundedResult | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    api
      .get("/ai-tours/research/configuration")
      .then(({ data }) => {
        if (alive) setEnabled(data.data.enabled === true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const find = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !question.trim()) return;
    setResult(undefined);
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post("/ai-tours/research/" + tourId, {
        question,
        consent: true,
      });
      setResult(data.data.result);
    } catch (err) {
      setError(tourError(err));
    } finally {
      setBusy(false);
    }
  };

  if (!enabled) return null;
  const suggestions = result ? suggestionLinks(result.suggestions) : [];
  return (
    <section className={panel} aria-label="Tra cứu Google Search">
      <h2 className="text-xl font-bold">Tra cứu cho chuyến đi</h2>
      <form onSubmit={find} className="mt-3 space-y-2">
        <Field label="Bạn cần kiểm tra thông tin nào?">
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            required
            maxLength={320}
            placeholder="Ví dụ giờ mở cửa hoặc giá vé tham quan"
            className={inputClass}
          />
        </Field>
        <p className="text-xs text-slate-600">
          Khi bấm tra cứu, câu hỏi và tên điểm đến được gửi đến Google.
        </p>
        <button
          type="submit"
          className={primary}
          disabled={busy || !question.trim()}
        >
          {busy ? "Đang tra cứu…" : "Tra cứu với Google Search"}
        </button>
      </form>
      {error && (
        <p className="mt-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      )}
      {result && suggestions.length > 0 && (
        <div className="mt-4 space-y-3 break-words text-sm">
          <p className="whitespace-pre-wrap">{result.text}</p>
          <ul className="space-y-1">
            {result.sources.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  {item.title}
                </a>
              </li>
            ))}
          </ul>
          <div
            aria-label="Gợi ý Google Search"
            className="flex flex-wrap gap-2"
          >
            {suggestions.map((item) => (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-slate-200 px-3 py-1 underline"
              >
                {item.title}
              </a>
            ))}
          </div>
          <p className="text-xs text-slate-600">
            Tra cứu lúc {shortTimestamp(result.retrievedAt)}
          </p>
        </div>
      )}
      {(result === null || (result && suggestions.length === 0)) && (
        <p className="mt-3 text-sm text-slate-600">
          Chưa có kết quả kèm nguồn và gợi ý tìm kiếm để hiển thị.
        </p>
      )}
    </section>
  );
}
