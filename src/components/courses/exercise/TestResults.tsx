import { useMemo, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Minimize2, Maximize2, Terminal, Eye, Palette, Square } from "lucide-react";
import { ConsoleLines } from "./ConsoleLines";
import { prepareHtmlForPreview } from "@/utils/prepareHtmlForPreview";
import { isWebWorkspaceLanguage } from "@/utils/webCodeWorkspace";
import { useMediaQueryMinLg } from "@/hooks/useMediaQueryMinLg";
import { cn } from "@/lib/utils";
import type { ConsoleInputLine } from "@/hooks/useProgramInput";
import {
  isTurtleRunning,
  stopTurtleProgram,
  subscribeTurtleRunning,
} from "@/utils/codeExecution/turtle";

interface TestResultsProps {
  results: string[];
  code?: string; // The code being tested
  onToggleFullscreen: () => void;
  isFullscreen: boolean;
  /** Existing DOM target used by the in-browser Python Turtle runtime. */
  turtleTargetId?: string;
  /** Course language. Page preview is only for HTML, CSS, and web lessons. */
  language?: string;
  /** The program is waiting for an answer typed on the console's last line. */
  inputLine?: ConsoleInputLine | null;
  /** Maths-only: hide console chrome and show the drawing / preview alone. */
  outputOnly?: boolean;
}

/**
 * Scale the turtle canvas to fit its panel. The drawing keeps its shape, and
 * the stacked canvas layers scale together because the transform is on their parent.
 */
/** Keys the browser would use to scroll the page. */
const SCROLL_KEYS = new Set([
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "PageUp", "PageDown", "Home", "End",
]);

/**
 * "scroll": the drawing fills the panel's width at a readable size (never above 100%) and the
 * panel scrolls for the rest. "fit": the whole drawing is scaled down to fit, with no scrolling.
 */
type TurtleView = "scroll" | "fit";

/** Drawn area of the turtle canvases (non-white pixels), or null if blank. */
function turtleInkBox(target: HTMLElement): { x: number; y: number; w: number; h: number } | null {
  const canvases = Array.from(target.querySelectorAll("canvas"));
  if (!canvases.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (const canvas of canvases) {
    const W = canvas.width;
    const H = canvas.height;
    if (!W || !H) continue;
    let data: Uint8ClampedArray;
    try {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;
      data = ctx.getImageData(0, 0, W, H).data;
    } catch {
      continue;
    }
    for (let y = 0; y < H; y += 2) {
      for (let x = 0; x < W; x += 2) {
        const i = (y * W + x) * 4;
        if (data[i + 3]! < 24) continue;
        if (data[i]! > 240 && data[i + 1]! > 240 && data[i + 2]! > 240) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = 14;
  return {
    x: Math.max(0, minX - pad),
    y: Math.max(0, minY - pad),
    w: maxX - minX + 1 + pad * 2,
    h: maxY - minY + 1 + pad * 2,
  };
}

function useFitTurtleCanvas(
  enabled: boolean,
  view: TurtleView,
  /** Picture-only maths drawings: zoom to the drawn area so it fills the card. */
  cropToInk = false,
  /** Changes when a run finishes, so the drawn area is measured again. */
  refitKey: unknown = null,
) {
  const panelRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    const box = boxRef.current;
    const target = targetRef.current;
    if (!enabled || !panel || !box || !target) return;

    const fit = () => {
      const canvas = target.querySelector("canvas");
      if (!canvas || !canvas.width || !canvas.height) {
        box.style.width = "100%";
        box.style.height = "100%";
        target.style.transform = "";
        return;
      }
      // clientWidth/Height leave out the scrollbars.
      const roomWidth = panel.clientWidth - 8;
      const roomHeight = panel.clientHeight - 8;
      const ink = cropToInk ? turtleInkBox(target) : null;
      if (ink) {
        // Fill ~92% of the card's width (never taller than the card), up to 3×.
        const scale = Math.max(
          0.05,
          Math.min(3, (roomWidth * 0.92) / ink.w, roomHeight / ink.h),
        );
        target.style.width = `${canvas.width}px`;
        target.style.height = `${canvas.height}px`;
        target.style.transformOrigin = "0 0";
        target.style.transform = `translate(${-ink.x * scale}px, ${-ink.y * scale}px) scale(${scale})`;
        box.style.width = `${ink.w * scale}px`;
        box.style.height = `${ink.h * scale}px`;
        return;
      }
      const byWidth = Math.max(0.05, roomWidth / canvas.width);
      const scale =
        view === "fit"
          ? Math.min(1, byWidth, Math.max(0.05, roomHeight / canvas.height))
          : Math.min(1, byWidth);
      target.style.width = `${canvas.width}px`;
      target.style.height = `${canvas.height}px`;
      target.style.transformOrigin = "0 0";
      target.style.transform = `scale(${scale})`;
      box.style.width = `${canvas.width * scale}px`;
      box.style.height = `${canvas.height * scale}px`;
    };

    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(panel);
    const changes = new MutationObserver(fit);
    changes.observe(target, { childList: true, subtree: true, attributes: true, attributeFilter: ["width", "height"] });
    return () => {
      resize.disconnect();
      changes.disconnect();
    };
  }, [enabled, view, cropToInk, refitKey]);

  return { panelRef, boxRef, targetRef };
}

// Helper function to wrap HTML in a complete document if needed
function wrapHTML(html: string): string {
  if (!html) return "";

  const hasHTMLTag = /<html[\s>]/i.test(html);
  const hasBodyTag = /<body[\s>]/i.test(html);

  if (hasHTMLTag && hasBodyTag) {
    return prepareHtmlForPreview(html);
  }

  return prepareHtmlForPreview(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Preview</title>
  <style>
    body {
      margin: 0;
      padding: 16px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
    }
    img {
      max-width: 100%;
      height: auto;
    }
  </style>
</head>
<body>
${html}
</body>
</html>`);
}

export default function TestResults({
  results,
  code = "",
  onToggleFullscreen,
  isFullscreen,
  turtleTargetId,
  language,
  inputLine = null,
  outputOnly = false,
}: TestResultsProps) {
  const [activeTab, setActiveTab] = useState<"console" | "preview">(
    outputOnly ? "preview" : "console",
  );
  const isLgUp = useMediaQueryMinLg();

  const isPagePreview = isWebWorkspaceLanguage(language);
  const hasTurtlePreview = Boolean(turtleTargetId);
  const hasVisualPreview = isPagePreview || hasTurtlePreview;
  const turtleRunning = useSyncExternalStore(subscribeTurtleRunning, isTurtleRunning, () => false);
  const [turtleView, setTurtleView] = useState<TurtleView>(
    outputOnly ? "fit" : "scroll",
  );
  const turtleFit = useFitTurtleCanvas(
    hasTurtlePreview,
    turtleView,
    outputOnly,
    outputOnly ? `${turtleRunning}|${results.length}` : null,
  );

  useEffect(() => {
    if (outputOnly) setActiveTab("preview");
  }, [outputOnly]);

  const htmlContent = useMemo(() => {
    if (!isPagePreview || !code.trim()) return "";
    const lang = (language || "").toLowerCase().trim();
    if (lang === "css") return wrapHTML(`<style>\n${code}\n</style>`);
    return wrapHTML(code);
  }, [code, isPagePreview, language]);

  // Prefer visual output when HTML or Turtle code is present.
  useEffect(() => {
    if ((isPagePreview && htmlContent) || hasTurtlePreview) {
      setActiveTab("preview");
    }
  }, [hasTurtlePreview, htmlContent, isPagePreview]);

  useEffect(() => {
    if (!hasVisualPreview) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "1") {
        e.preventDefault();
        setActiveTab("console");
      } else if ((e.ctrlKey || e.metaKey) && e.key === "2") {
        e.preventDefault();
        setActiveTab("preview");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasVisualPreview]);

  if (outputOnly && hasVisualPreview) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-primary/15 bg-white">
        <div className="min-h-0 flex-1 bg-white">
          {hasTurtlePreview && turtleTargetId ? (
            <div className="relative h-full min-h-56 overflow-hidden bg-white sm:min-h-72">
              <div
                ref={turtleFit.panelRef}
                className="absolute inset-0 overflow-auto"
              >
                <div className="flex min-h-full min-w-full p-2">
                  <div
                    ref={turtleFit.boxRef}
                    className="relative m-auto shrink-0 overflow-hidden"
                  >
                    <div
                      ref={turtleFit.targetRef}
                      id={turtleTargetId}
                      className="absolute left-0 top-0 bg-white outline-none"
                      aria-label="Drawing"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : htmlContent ? (
            <iframe
              key={htmlContent.slice(0, 64)}
              srcDoc={htmlContent}
              className="h-full min-h-56 w-full border-0 sm:min-h-72"
              title="Picture"
              sandbox="allow-scripts allow-popups allow-forms"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex min-h-56 items-center justify-center text-sm text-gray-500">
              Drawing will appear here…
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-gray-200 bg-black text-white">
      <div
        className={cn(
          "flex h-full min-h-0 flex-col",
          hasVisualPreview && isLgUp && "lg:grid lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)]",
        )}
      >
        <div
          className={cn(
            "flex w-full min-w-0 flex-col",
            hasVisualPreview && isLgUp
              ? "lg:col-span-1 lg:min-h-0"
              : "min-h-0 flex-1",
            hasVisualPreview && !isLgUp && activeTab !== "console" && "hidden",
          )}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-gray-700 bg-gray-900">
            <div className="flex flex-1 items-center">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("console")}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-all sm:gap-2 sm:px-4 sm:py-2 sm:text-sm ${
                    activeTab === "console"
                      ? "border-b-2 border-blue-500 bg-gray-800 text-white"
                      : "text-gray-400 hover:bg-gray-800/50 hover:text-gray-300"
                  }`}
                  title="Console (Ctrl/Cmd + 1)"
                >
                  <Terminal size={14} className="sm:size-4" />
                  <span>Console</span>
                </button>
                {hasVisualPreview && !isLgUp ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab("preview")}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-all sm:gap-2 sm:px-4 sm:py-2 sm:text-sm ${
                      activeTab === "preview"
                        ? "border-b-2 border-blue-500 bg-gray-800 text-white"
                        : "text-gray-400 hover:bg-gray-800/50 hover:text-gray-300"
                    }`}
                    title={`${hasTurtlePreview ? "Turtle canvas" : "Preview"} (Ctrl/Cmd + 2)`}
                  >
                    {hasTurtlePreview ? (
                      <Palette size={14} className="sm:size-4" />
                    ) : (
                      <Eye size={14} className="sm:size-4" />
                    )}
                    <span>{hasTurtlePreview ? "Canvas" : "Preview"}</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto bg-gray-950 p-2 font-mono text-xs sm:p-3 sm:text-sm">
            {results.length > 0 || inputLine ? (
              <ConsoleLines lines={results} inputLine={inputLine} />
            ) : (
              <div className="text-gray-500">
                <div className="mb-1 text-[0.7rem] sm:text-sm">
                  Console output will appear here…
                </div>
                <div className="text-[0.65rem] text-gray-600 sm:text-xs">
                  Run your code to see test results.
                </div>
              </div>
            )}
          </div>
        </div>

        {hasVisualPreview ? (
          <div
            className={cn(
              "flex w-full min-w-0 flex-col",
              isLgUp
                ? "lg:col-span-2 lg:min-h-0"
                : activeTab !== "preview"
                  ? "hidden"
                  : "min-h-0 flex-1",
            )}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-gray-700 bg-gray-900">
              <div className="flex flex-1 items-center">
                <div className="flex gap-1">
                  {isLgUp ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab("preview")}
                      className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                        activeTab === "preview"
                          ? "border-b-2 border-blue-500 bg-gray-800 text-white"
                          : "text-gray-400 hover:bg-gray-800/50 hover:text-gray-300"
                      }`}
                      title={`${hasTurtlePreview ? "Turtle canvas" : "Preview"} (Ctrl/Cmd + 2)`}
                    >
                      {hasTurtlePreview ? (
                        <Palette size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                      <span>
                        {hasTurtlePreview ? "Turtle Canvas" : "Preview"}
                      </span>
                    </button>
                  ) : null}
                </div>
              </div>
              {hasTurtlePreview ? (
                <div
                  role="group"
                  aria-label="Drawing size"
                  className="mr-2 inline-flex rounded border border-gray-700 bg-gray-800 p-0.5 text-xs"
                >
                  {(
                    [
                      [
                        "scroll",
                        "Scroll",
                        "Show the drawing larger and scroll around it",
                      ],
                      [
                        "fit",
                        "Fit",
                        "Shrink the whole drawing to fit the panel",
                      ],
                    ] as const
                  ).map(([value, label, title]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setTurtleView(value)}
                      aria-pressed={turtleView === value}
                      title={title}
                      className={cn(
                        "rounded px-2 py-0.5 font-medium transition-colors",
                        turtleView === value
                          ? "bg-gray-600 text-white"
                          : "text-gray-400 hover:text-white",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
              {hasTurtlePreview && turtleRunning ? (
                <button
                  type="button"
                  onClick={stopTurtleProgram}
                  className="mr-2 inline-flex items-center gap-1.5 rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                  title="Stop the turtle program"
                >
                  <Square size={12} fill="currentColor" />
                  Stop
                </button>
              ) : null}
              {!hasTurtlePreview && (
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="mr-2 rounded p-2 transition-colors hover:bg-gray-800"
                  title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  aria-label={
                    isFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                  }
                >
                  {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 border-t border-gray-700 bg-white">
              {hasTurtlePreview && turtleTargetId ? (
                // The drawing is absolutely positioned, so its size never feeds back into the panel's
                // height: the panel takes the space it is given, and the drawing is scaled to fit it.
                <div className="relative h-full min-h-48 overflow-hidden bg-white">
                  {/* The scroller fills the panel; the drawing is centred while it fits and
                      scrolls (both ways) when it is larger, without cutting anything off. */}
                  <div
                    ref={turtleFit.panelRef}
                    className="absolute inset-0 overflow-auto"
                  >
                    <div className="flex min-h-full min-w-full p-1">
                      <div
                        ref={turtleFit.boxRef}
                        className="relative m-auto shrink-0 overflow-hidden"
                      >
                        <div
                          ref={turtleFit.targetRef}
                          id={turtleTargetId}
                          className="absolute left-0 top-0 bg-white outline-none"
                          aria-label="Python Turtle drawing canvas"
                          // Game keys (arrows, space, page keys) belong to the turtle program, not to page
                          // scrolling. The turtle's own key listener on this element still receives them.
                          onKeyDown={(event) => {
                            if (SCROLL_KEYS.has(event.key))
                              event.preventDefault();
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : htmlContent ? (
                <iframe
                  key={htmlContent.slice(0, 64)}
                  srcDoc={htmlContent}
                  className="h-full w-full border-0"
                  title="HTML Preview"
                  sandbox="allow-scripts allow-popups allow-forms"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-gray-500">
                  <div className="text-center">
                    <div className="mb-2 text-lg">No HTML to preview</div>
                    <div className="text-sm">
                      Write some HTML code to see the preview
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
