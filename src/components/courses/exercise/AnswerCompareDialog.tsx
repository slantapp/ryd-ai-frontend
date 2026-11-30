import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, Copy, GitCompare, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AnswerReview } from "@/utils/answerReview";
import { toMonacoLanguage } from "@/utils/codeExecution/monacoLanguage";
import type { WebCodeSources } from "@/utils/webCodeWorkspace";
import { useMediaQueryMinLg } from "@/hooks/useMediaQueryMinLg";
import { MonacoEditorLazy } from "./MonacoEditorLazy";

const DiffEditor = lazy(() =>
  import("@monaco-editor/react").then((module) => ({ default: module.DiffEditor })),
);

type Pane = { key: string; label: string; language: string; mine: string; answer: string };

const WEB_TABS: { key: keyof WebCodeSources; label: string; language: string }[] = [
  { key: "html", label: "HTML", language: "html" },
  { key: "css", label: "CSS", language: "css" },
  { key: "javascript", label: "JavaScript", language: "javascript" },
];

/** One pane per file: a single source, or the HTML/CSS/JavaScript tabs that have something to compare. */
function panesFor(review: AnswerReview): Pane[] {
  if ("code" in review.answer) {
    const mine = "code" in review.learner ? review.learner.code : "";
    return [
      { key: "code", label: "Code", language: toMonacoLanguage(review.language), mine, answer: review.answer.code },
    ];
  }
  const answer = review.answer.web;
  const mine = "web" in review.learner ? review.learner.web : { html: "", css: "", javascript: "" };
  return WEB_TABS.map((tab) => ({
    key: tab.key,
    label: tab.label,
    language: tab.language,
    mine: mine[tab.key] ?? "",
    answer: answer[tab.key] ?? "",
  })).filter((pane) => pane.mine.trim() || pane.answer.trim());
}

/** Prefer the course language tab (HTML for HTML courses), then the first pane that differs. */
function preferredTabKey(language?: string): string | undefined {
  const lang = (language || "").toLowerCase().trim();
  if (lang === "css") return "css";
  if (lang === "javascript" || lang === "js") return "javascript";
  if (lang === "html" || lang === "web" || lang.startsWith("html")) return "html";
  return undefined;
}

function firstDifferent(panes: Pane[], language?: string): string {
  const changed = panes.filter((p) => p.mine.trim() !== p.answer.trim());
  const pool = changed.length ? changed : panes;
  const preferred = preferredTabKey(language);
  if (preferred) {
    const hit = pool.find((p) => p.key === preferred);
    if (hit) return hit.key;
  }
  // Prefer HTML, then CSS, then JS — never bias toward JavaScript over HTML.
  for (const key of ["html", "css", "javascript", "code"] as const) {
    const hit = pool.find((p) => p.key === key);
    if (hit) return hit.key;
  }
  return pool[0]?.key ?? "code";
}

/**
 * Side-by-side comparison of the learner's code and the stored answer (read-only Monaco diff).
 * Desktop (lg+): two columns. Mobile / tablet: two rows (yours on top, correct below).
 * Rendered over the page so it also works while the editor is fullscreen.
 */
export default function AnswerCompareDialog({
  review,
  onClose,
  onContinue,
  continueLabel = "Continue",
}: {
  review: AnswerReview;
  onClose: () => void;
  /** Shown when the lesson is ready to move on. */
  onContinue?: (() => void) | null;
  continueLabel?: string;
}) {
  const panes = useMemo(() => panesFor(review), [review]);
  const [active, setActive] = useState(() => firstDifferent(panes, review.language));
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pane = panes.find((p) => p.key === active) ?? panes[0];
  const identical = pane ? pane.mine.trim() === pane.answer.trim() : false;
  const isDesktop = useMediaQueryMinLg();

  useEffect(() => {
    setActive(firstDifferent(panes, review.language));
  }, [panes, review.language]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyAnswer = async () => {
    if (!pane) return;
    try {
      await navigator.clipboard.writeText(pane.answer);
      setCopied(true);
    } catch {
      /* Clipboard blocked: the answer is still on screen. */
    }
  };

  const editorOptions = {
    readOnly: true,
    automaticLayout: true,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    lineNumbersMinChars: 3,
    folding: false,
    wordWrap: "on" as const,
    padding: { top: 8 },
  };

  return createPortal(
    <div
      className="fixed inset-0 flex items-end justify-center bg-[#0f1222]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      style={{ zIndex: 10060 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="answer-compare-title"
        className="flex h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-[min(84dvh,46rem)] sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <GitCompare className="size-[18px]" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 id="answer-compare-title" className="text-base font-semibold text-gray-900">
                Compare with the correct answer
              </h2>
              <p className="text-[13px] leading-snug text-gray-500">
                <span className="lg:hidden">
                  Your code is on top and the correct answer is underneath.
                </span>
                <span className="hidden lg:inline">
                  Your code is on the left and the correct answer is on the right. Highlighted lines are different.
                </span>
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="rounded-lg p-1.5 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>

        {panes.length > 1 ? (
          <div className="flex items-center border-b border-gray-100 bg-gray-50/70 px-4 py-2 sm:px-5">
            <div role="tablist" aria-label="File" className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
              {panes.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  role="tab"
                  aria-selected={p.key === pane?.key}
                  onClick={() => setActive(p.key)}
                  className={cn(
                    "rounded-md px-3 py-1 text-xs font-semibold transition-colors",
                    p.key === pane?.key ? "bg-gray-900 text-white" : "text-gray-600 hover:text-gray-900",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="relative min-h-0 flex-1 bg-[#1e1e1e]">
          {pane ? (
            isDesktop ? (
              <div className="flex h-full min-h-0 flex-col">
                <div className="grid shrink-0 grid-cols-2 border-b border-gray-700 text-xs font-semibold">
                  <div className="flex items-center gap-2 px-4 py-2 text-gray-200 sm:px-5">
                    <span className="size-2 rounded-full bg-red-500" aria-hidden /> Your code
                  </div>
                  <div className="flex items-center justify-between gap-2 border-l border-gray-700 py-1.5 pl-4 pr-2 text-gray-200 sm:pl-5">
                    <span className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-green-500" aria-hidden /> Correct answer
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyAnswer()}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-gray-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      {copied ? <Check className="size-3.5 text-green-400" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1">
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-sm text-gray-400" aria-busy="true">
                        Loading comparison…
                      </div>
                    }
                  >
                    <DiffEditor
                      key={pane.key}
                      theme="vs-dark"
                      language={pane.language}
                      original={pane.mine}
                      modified={pane.answer}
                      height="100%"
                      loading={null}
                      // The library disposes its models before the diff widget lets go of them, which throws
                      // on close. Keep them, and dispose them after the editor is gone (see onMount).
                      keepCurrentOriginalModel
                      keepCurrentModifiedModel
                      onMount={(editor) => {
                        const models = editor.getModel();
                        editor.onDidDispose(() => {
                          window.setTimeout(() => {
                            models?.original.dispose();
                            models?.modified.dispose();
                          }, 0);
                        });
                      }}
                      options={{
                        ...editorOptions,
                        originalEditable: false,
                        renderSideBySide: true,
                        renderOverviewRuler: false,
                        diffWordWrap: "on",
                      }}
                    />
                  </Suspense>
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-0 flex-col">
                <div className="flex min-h-0 flex-1 flex-col border-b border-gray-700">
                  <div className="flex shrink-0 items-center gap-2 border-b border-gray-700 px-4 py-2 text-xs font-semibold text-gray-200">
                    <span className="size-2 rounded-full bg-red-500" aria-hidden /> Your code
                  </div>
                  <div className="min-h-0 flex-1">
                    <MonacoEditorLazy
                      key={`mine-${pane.key}`}
                      path={`inmemory://ryd-compare/mine/${pane.key}`}
                      language={pane.language}
                      value={pane.mine}
                      height="100%"
                      options={editorOptions}
                    />
                  </div>
                </div>
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-700 py-1.5 pl-4 pr-2 text-xs font-semibold text-gray-200">
                    <span className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-green-500" aria-hidden /> Correct answer
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyAnswer()}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-gray-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      {copied ? <Check className="size-3.5 text-green-400" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <div className="min-h-0 flex-1">
                    <MonacoEditorLazy
                      key={`answer-${pane.key}`}
                      path={`inmemory://ryd-compare/answer/${pane.key}`}
                      language={pane.language}
                      value={pane.answer}
                      height="100%"
                      options={editorOptions}
                    />
                  </div>
                </div>
              </div>
            )
          ) : null}
          {identical ? (
            <p className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-gray-700 shadow">
              This file matches the answer. Check the other tabs.
            </p>
          ) : null}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-gray-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-gray-200 px-4 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
          >
            Back to my code
          </button>
          {onContinue ? (
            <button
              type="button"
              onClick={onContinue}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
            >
              {continueLabel}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          ) : null}
        </footer>
      </section>
    </div>,
    document.body,
  );
}
