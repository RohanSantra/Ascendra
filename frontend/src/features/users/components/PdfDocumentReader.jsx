import { useCallback, useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  getDocument,
  GlobalWorkerOptions,
  PasswordResponses
} from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  EventBus,
  FindState,
  LinkTarget,
  PDFLinkService,
  PDFViewer,
  PDFFindController,
  ScrollMode
} from "pdfjs-dist/web/pdf_viewer.mjs";
import "pdfjs-dist/web/pdf_viewer.css";
import "./documentReader.css";
import { Button } from "@/components/ui/Button.jsx";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Maximize,
  PanelLeft,
  RotateCcw,
  Search,
  X,
  ZoomIn,
  ZoomOut
} from "@/components/ui/icons.jsx";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

function PdfThumbnail({ document, pageNumber, selected, onSelect }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let cancelled = false;
    let renderTask;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    document
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const cssScale = Math.min(1, 108 / baseViewport.width);
        const cssViewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({
          scale: cssScale * pixelRatio
        });
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) return;

        canvas.width = Math.ceil(renderViewport.width);
        canvas.height = Math.ceil(renderViewport.height);
        canvas.style.width = `${cssViewport.width}px`;
        canvas.style.height = `${cssViewport.height}px`;
        renderTask = page.render({
          canvasContext: context,
          viewport: renderViewport
        });
        return renderTask.promise.catch(() => {});
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      renderTask?.cancel();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [document, pageNumber]);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`Go to page ${pageNumber}`}
      aria-current={selected ? "page" : undefined}
      className="pdf-reader-thumbnail group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <span
        className="pdf-reader-thumbnail-page bg-background border-border flex h-28 w-20 shrink-0 items-center justify-center overflow-hidden rounded border shadow-xs"
        aria-hidden="true"
      >
        <canvas ref={canvasRef} />
      </span>
      <span className="text-muted-foreground text-xs tabular-nums">
        Page {pageNumber}
      </span>
    </button>
  );
}

function OutlineItems({ items, linkService, path = "outline" }) {
  return (
    <ul className="space-y-1">
      {items.map((item, index) => {
        const itemPath = `${path}-${index}`;
        const canNavigate = Boolean(item.dest);
        return (
          <li key={itemPath}>
            {canNavigate ? (
              <button
                type="button"
                className="text-foreground hover:bg-accent focus-visible:ring-ring w-full rounded-md px-2 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none"
                onClick={() => {
                  void linkService.goToDestination(item.dest).catch(() => {});
                }}
              >
                {item.title || "Untitled section"}
              </button>
            ) : (
              <span className="text-muted-foreground block px-2 py-2 text-sm">
                {item.title || "Untitled section"}
              </span>
            )}
            {item.items?.length ? (
              <div className="border-border ml-3 border-l pl-2">
                <OutlineItems
                  items={item.items}
                  linkService={linkService}
                  path={itemPath}
                />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function safePdfError(error) {
  if (error?.name === "PasswordException")
    return "A password is required to open this PDF.";
  if (error?.name === "InvalidPDFException")
    return "This PDF appears to be malformed or unsupported.";
  if (error?.name === "MissingPDFException")
    return "The PDF could not be found. Its private access may have expired.";
  return "The PDF could not be loaded. Refresh private access and try again.";
}

/** PDF.js display/viewer APIs provide text layers, search and visible-page rendering. */
export default function PdfDocumentReader({
  file,
  accessVersion,
  onRefreshAccess,
  refreshing
}) {
  const shellRef = useRef(null);
  const viewerContainerRef = useRef(null);
  const viewerElementRef = useRef(null);
  const thumbnailListRef = useRef(null);
  const searchInputRef = useRef(null);
  const pageInputRef = useRef(null);
  const viewerRef = useRef(null);
  const linkServiceRef = useRef(null);
  const documentRef = useRef(null);
  const savedViewRef = useRef(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(1);
  const [scrollMode, setScrollMode] = useState("continuous");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState("thumbnails");
  const [outline, setOutline] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [matchCount, setMatchCount] = useState({ current: 0, total: 0 });
  const [searchState, setSearchState] = useState(null);
  const [phase, setPhase] = useState("loading");
  const [loadProgress, setLoadProgress] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [passwordPrompt, setPasswordPrompt] = useState(null);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState("");
  const [retry, setRetry] = useState(0);

  // This small component intentionally owns the imperative virtualizer result.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: sidebarOpen && sidebarTab === "thumbnails" ? pageCount : 0,
    getScrollElement: () => thumbnailListRef.current,
    estimateSize: () => 148,
    overscan: 2
  });

  const dispatchFind = useCallback((query, type = "", findPrevious = false) => {
    const eventBus = viewerRef.current?.eventBus;
    if (!eventBus) return;
    eventBus.dispatch("find", {
      source: searchInputRef.current,
      type,
      query,
      phraseSearch: true,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious
    });
  }, []);

  useEffect(() => {
    const container = viewerContainerRef.current;
    const viewerElement = viewerElementRef.current;
    if (!container || !viewerElement || !file.url) return undefined;

    let cancelled = false;
    let loadingTask;
    const eventBus = new EventBus();
    const linkService = new PDFLinkService({
      eventBus,
      externalLinkTarget: LinkTarget.BLANK,
      externalLinkRel: "noopener noreferrer nofollow"
    });
    const findController = new PDFFindController({
      eventBus,
      linkService,
      updateMatchesCountOnProgress: true
    });
    const pdfViewer = new PDFViewer({
      container,
      viewer: viewerElement,
      eventBus,
      linkService,
      findController,
      textLayerMode: 1,
      enablePermissions: true,
      enableDetailCanvas: true,
      maxCanvasPixels: 16_777_216
    });
    linkService.setViewer(pdfViewer);
    viewerRef.current = pdfViewer;
    linkServiceRef.current = linkService;
    setPhase("loading");
    setErrorMessage("");
    setPasswordPrompt(null);
    setPasswordError(false);
    setLoadProgress(null);
    setSearchQuery("");
    setSearchState(null);
    setMatchCount({ current: 0, total: 0 });

    const onPageChanging = ({ pageNumber: nextPage }) => {
      setPageNumber(nextPage);
      if (document.activeElement !== pageInputRef.current)
        setPageInput(String(nextPage));
    };
    const onScaleChanging = ({ scale }) => setZoom(scale);
    const onFindMatchesCount = ({ matchesCount }) =>
      setMatchCount(matchesCount || { current: 0, total: 0 });
    const onFindControlState = ({ state }) => setSearchState(state);
    const onPagesInit = () => {
      const saved = savedViewRef.current;
      const total = pdfViewer.pagesCount;
      setPageCount(total);
      pdfViewer.scrollMode = saved?.scrollMode ?? ScrollMode.VERTICAL;
      pdfViewer.currentScaleValue = saved?.scale || "page-width";
      pdfViewer.currentPageNumber = Math.min(
        total,
        Math.max(1, saved?.page || 1)
      );
      setPageNumber(pdfViewer.currentPageNumber);
      setPageInput(String(pdfViewer.currentPageNumber));
      setPhase("ready");
    };

    eventBus.on("pagechanging", onPageChanging);
    eventBus.on("scalechanging", onScaleChanging);
    eventBus.on("updatefindmatchescount", onFindMatchesCount);
    eventBus.on("updatefindcontrolstate", onFindControlState);
    eventBus.on("pagesinit", onPagesInit);

    loadingTask = getDocument({
      url: file.url,
      withCredentials: false,
      isEvalSupported: false
    });
    loadingTask.onProgress = ({ loaded, total }) => {
      if (cancelled || !Number.isFinite(total) || total <= 0) return;
      setLoadProgress(Math.min(100, Math.round((loaded / total) * 100)));
    };
    loadingTask.onPassword = (updatePassword, reason) => {
      if (cancelled) return;
      setPasswordError(reason === PasswordResponses.INCORRECT_PASSWORD);
      setPasswordPrompt(() => updatePassword);
    };

    loadingTask.promise
      .then(async (pdfDocument) => {
        if (cancelled) {
          await pdfDocument.destroy();
          return;
        }
        documentRef.current = pdfDocument;
        linkService.setDocument(pdfDocument);
        pdfViewer.setDocument(pdfDocument);
        try {
          const nextOutline = await pdfDocument.getOutline();
          if (!cancelled) setOutline(nextOutline || []);
        } catch {
          if (!cancelled) setOutline([]);
        }
      })
      .catch((error) => {
        if (cancelled) return;
        setPhase("error");
        setErrorMessage(safePdfError(error));
      });

    return () => {
      cancelled = true;
      savedViewRef.current = {
        page: pdfViewer.currentPageNumber,
        scale: pdfViewer.currentScaleValue,
        scrollMode: pdfViewer.scrollMode
      };
      eventBus.off("pagechanging", onPageChanging);
      eventBus.off("scalechanging", onScaleChanging);
      eventBus.off("updatefindmatchescount", onFindMatchesCount);
      eventBus.off("updatefindcontrolstate", onFindControlState);
      eventBus.off("pagesinit", onPagesInit);
      pdfViewer.setDocument(null);
      pdfViewer.cleanup();
      documentRef.current = null;
      viewerRef.current = null;
      linkServiceRef.current = null;
      if (loadingTask) void loadingTask.destroy().catch(() => {});
    };
  }, [accessVersion, file.url, retry]);

  useEffect(() => {
    const onFullscreenChange = () =>
      setIsFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  function goToPage(value) {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > pageCount) {
      setPageInput(String(pageNumber));
      return;
    }
    if (viewerRef.current) viewerRef.current.currentPageNumber = parsed;
    setPageNumber(parsed);
    setPageInput(String(parsed));
  }

  function changeZoom(nextZoom) {
    const value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    if (viewerRef.current) viewerRef.current.currentScale = value;
    setZoom(value);
  }

  function chooseScrollMode(value) {
    const nextMode = value === "page" ? ScrollMode.PAGE : ScrollMode.VERTICAL;
    if (viewerRef.current) viewerRef.current.scrollMode = nextMode;
    setScrollMode(value);
  }

  async function toggleFullscreen() {
    setFullscreenMessage("");
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (shellRef.current?.requestFullscreen) {
        await shellRef.current.requestFullscreen();
      } else {
        setFullscreenMessage("Full screen is not available in this browser.");
      }
    } catch {
      setFullscreenMessage("Full screen is not available in this browser.");
    }
  }

  function handleReaderKeyDown(event) {
    const target = event.target;
    const isEditable =
      target instanceof HTMLElement &&
      (target.matches("input, textarea, select") ||
        target.isContentEditable ||
        target.closest("[contenteditable='true']"));

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
      event.preventDefault();
      event.stopPropagation();
      setSearchOpen(true);
      return;
    }
    if (event.key === "Escape" && searchOpen) {
      event.preventDefault();
      event.stopPropagation();
      setSearchOpen(false);
      searchInputRef.current?.blur();
      return;
    }
    if (isEditable) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    if (scrollMode === "continuous") return;

    if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (phase === "ready" && viewerRef.current)
        viewerRef.current.currentPageNumber = Math.min(
          pageCount,
          viewerRef.current.currentPageNumber + 1
        );
    } else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (phase === "ready" && viewerRef.current)
        viewerRef.current.currentPageNumber = Math.max(
          1,
          viewerRef.current.currentPageNumber - 1
        );
    } else if (event.key === "Home") {
      event.preventDefault();
      event.stopPropagation();
      if (phase === "ready" && viewerRef.current)
        viewerRef.current.currentPageNumber = 1;
    } else if (event.key === "End") {
      event.preventDefault();
      event.stopPropagation();
      if (phase === "ready" && viewerRef.current)
        viewerRef.current.currentPageNumber = pageCount;
    } else if (
      event.key === "+" ||
      event.key === "=" ||
      event.code === "NumpadAdd"
    ) {
      event.preventDefault();
      event.stopPropagation();
      changeZoom(zoom + 0.1);
    } else if (
      event.key === "-" ||
      event.key === "_" ||
      event.code === "NumpadSubtract"
    ) {
      event.preventDefault();
      event.stopPropagation();
      changeZoom(zoom - 0.1);
    } else if (event.key === "0") {
      event.preventDefault();
      event.stopPropagation();
      changeZoom(1);
    }
  }

  function submitPassword(event) {
    event.preventDefault();
    if (!password || !passwordPrompt) return;
    const submit = passwordPrompt;
    setPasswordPrompt(null);
    setPassword("");
    submit(password);
  }

  const visibleThumbnails = virtualizer.getVirtualItems();

  return (
    <section
      ref={shellRef}
      className="document-reader-shell border-border bg-card flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border"
      aria-label="PDF reader"
      onKeyDownCapture={handleReaderKeyDown}
    >
      <div className="document-reader-toolbar border-border flex flex-col gap-2 border-b p-2 sm:p-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            aria-label={
              sidebarOpen ? "Hide document sidebar" : "Show document sidebar"
            }
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <PanelLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Pages and contents</span>
          </Button>
          <span
            className="bg-border mx-0.5 hidden h-6 w-px sm:block"
            aria-hidden="true"
          />

          <form
            className="flex items-center gap-1"
            aria-label="PDF page navigation"
            onSubmit={(event) => {
              event.preventDefault();
              goToPage(pageInput);
            }}
          >
            <Button
              size="sm"
              variant="ghost"
              aria-label="Previous page"
              disabled={pageNumber <= 1 || phase !== "ready"}
              onClick={() => goToPage(pageNumber - 1)}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <span className="sr-only">Page number</span>
              <input
                ref={pageInputRef}
                aria-label="Page number"
                inputMode="numeric"
                pattern="[0-9]*"
                value={pageInput}
                onChange={(event) => setPageInput(event.target.value)}
                onBlur={() => goToPage(pageInput)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                disabled={phase !== "ready"}
                className="border-input bg-background text-foreground focus-visible:ring-ring h-9 w-12 rounded-md border text-center text-sm tabular-nums focus-visible:ring-2 focus-visible:outline-none"
              />
              <span aria-hidden="true">/</span>
              <span
                className="min-w-5 tabular-nums"
                aria-label={`of ${pageCount} pages`}
              >
                {pageCount || "—"}
              </span>
            </label>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Next page"
              disabled={pageNumber >= pageCount || phase !== "ready"}
              onClick={() => goToPage(pageNumber + 1)}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </form>

          <span
            className="bg-border mx-0.5 hidden h-6 w-px md:block"
            aria-hidden="true"
          />
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              aria-label="Zoom out"
              disabled={zoom <= MIN_ZOOM || phase !== "ready"}
              onClick={() => changeZoom(zoom - 0.1)}
            >
              <ZoomOut className="size-4" aria-hidden="true" />
            </Button>
            <span className="text-muted-foreground min-w-11 text-center text-xs tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Zoom in"
              disabled={zoom >= MAX_ZOOM || phase !== "ready"}
              onClick={() => changeZoom(zoom + 0.1)}
            >
              <ZoomIn className="size-4" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Reset zoom"
              disabled={phase !== "ready"}
              onClick={() => changeZoom(1)}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={phase !== "ready"}
              onClick={() => {
                if (viewerRef.current)
                  viewerRef.current.currentScaleValue = "page-width";
              }}
            >
              <span className="hidden sm:inline">Fit width</span>
              <span className="sm:hidden">Width</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={phase !== "ready"}
              onClick={() => {
                if (viewerRef.current)
                  viewerRef.current.currentScaleValue = "page-fit";
              }}
            >
              <span className="hidden sm:inline">Fit page</span>
              <span className="sm:hidden">Page</span>
            </Button>
          </div>

          <label className="sr-only" htmlFor="pdf-scroll-mode">
            Page scrolling mode
          </label>
          <select
            id="pdf-scroll-mode"
            value={scrollMode}
            disabled={phase !== "ready"}
            onChange={(event) => chooseScrollMode(event.target.value)}
            className="border-input bg-background text-foreground h-10 max-w-36 min-w-0 rounded-md border px-2 text-xs"
          >
            <option value="continuous">Continuous</option>
            <option value="page">Page by page</option>
          </select>

          <Button
            size="sm"
            variant={searchOpen ? "secondary" : "ghost"}
            aria-label={searchOpen ? "Close search" : "Search document"}
            aria-expanded={searchOpen}
            disabled={phase !== "ready"}
            onClick={() => setSearchOpen((open) => !open)}
          >
            {searchOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Search className="size-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Search</span>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={isFullscreen ? "Exit full screen" : "Enter full screen"}
            onClick={toggleFullscreen}
          >
            <Maximize className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {searchOpen ? (
          <div className="flex min-w-0 flex-wrap items-center gap-2 pl-1">
            <label className="sr-only" htmlFor="pdf-reader-search">
              Search within document
            </label>
            <input
              ref={searchInputRef}
              id="pdf-reader-search"
              type="search"
              value={searchQuery}
              onChange={(event) => {
                const value = event.target.value;
                setSearchQuery(value);
                setSearchState(value ? FindState.PENDING : null);
                setMatchCount({ current: 0, total: 0 });
                dispatchFind(value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  dispatchFind(searchQuery, "again", event.shiftKey);
                }
              }}
              placeholder="Search text in this PDF"
              className="border-input bg-background text-foreground focus-visible:ring-ring h-10 min-w-40 flex-1 rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none sm:max-w-sm"
            />
            <Button
              size="sm"
              variant="outline"
              aria-label="Previous search result"
              disabled={!searchQuery}
              onClick={() => dispatchFind(searchQuery, "again", true)}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              aria-label="Next search result"
              disabled={!searchQuery}
              onClick={() => dispatchFind(searchQuery, "again", false)}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
            <span
              className="text-muted-foreground min-w-16 text-xs tabular-nums"
              role="status"
              aria-live="polite"
            >
              {searchQuery
                ? searchState === FindState.PENDING
                  ? "Searching…"
                  : matchCount.total
                    ? `${matchCount.current} of ${matchCount.total}`
                    : searchState === FindState.NOT_FOUND
                      ? "No text matches"
                      : ""
                : ""}
            </span>
            <p className="text-muted-foreground pl-1 text-xs">
              Search covers selectable PDF text; image-only scans need OCR.
            </p>
          </div>
        ) : null}
      </div>

      {fullscreenMessage ? (
        <p
          className="bg-muted text-muted-foreground px-3 py-2 text-xs"
          role="status"
        >
          {fullscreenMessage}
        </p>
      ) : null}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen ? (
          <aside className="document-reader-sidebar border-border bg-card absolute inset-y-0 left-0 z-10 flex w-[min(18rem,86vw)] min-w-0 flex-col border-r shadow-xl lg:static lg:z-auto lg:w-64 lg:shrink-0 lg:shadow-none">
            <div className="border-border flex items-center justify-between border-b px-3 py-2">
              <div
                className="flex gap-1"
                role="tablist"
                aria-label="Document navigation"
              >
                <button
                  type="button"
                  role="tab"
                  id="pdf-pages-tab"
                  aria-controls="pdf-pages-panel"
                  aria-selected={sidebarTab === "thumbnails"}
                  className="document-reader-tab"
                  onClick={() => setSidebarTab("thumbnails")}
                >
                  Pages
                </button>
                <button
                  type="button"
                  role="tab"
                  id="pdf-outline-tab"
                  aria-controls="pdf-outline-panel"
                  aria-selected={sidebarTab === "outline"}
                  disabled={!outline.length}
                  className="document-reader-tab disabled:opacity-50"
                  onClick={() => setSidebarTab("outline")}
                >
                  Contents
                </button>
              </div>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Close document sidebar"
                onClick={() => setSidebarOpen(false)}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>

            {sidebarTab === "thumbnails" ? (
              <div
                ref={thumbnailListRef}
                id="pdf-pages-panel"
                className="min-h-0 flex-1 overflow-auto p-2"
                role="tabpanel"
                aria-labelledby="pdf-pages-tab"
                aria-label="Page thumbnails"
              >
                <div
                  style={{
                    height: `${virtualizer.getTotalSize()}px`,
                    position: "relative"
                  }}
                >
                  {visibleThumbnails.map((virtualPage) => {
                    const nextPage = virtualPage.index + 1;
                    return (
                      <div
                        key={virtualPage.key}
                        data-index={virtualPage.index}
                        ref={virtualizer.measureElement}
                        className="absolute top-0 left-0 w-full"
                        style={{
                          transform: `translateY(${virtualPage.start}px)`
                        }}
                      >
                        <PdfThumbnail
                          document={documentRef.current}
                          pageNumber={nextPage}
                          selected={pageNumber === nextPage}
                          onSelect={() => goToPage(nextPage)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div
                id="pdf-outline-panel"
                className="min-h-0 flex-1 overflow-auto p-2"
                role="tabpanel"
                aria-labelledby="pdf-outline-tab"
              >
                {outline.length ? (
                  <OutlineItems
                    items={outline}
                    linkService={linkServiceRef.current}
                  />
                ) : (
                  <p className="text-muted-foreground px-2 py-3 text-sm">
                    This PDF has no table of contents.
                  </p>
                )}
              </div>
            )}
          </aside>
        ) : null}

        <div className="document-reader-viewport">
          <div
            ref={viewerContainerRef}
            className="document-reader-scroll bg-muted/30"
            tabIndex={0}
            aria-label="PDF pages. Use arrow keys to move between pages."
            onPointerDown={(event) => {
              const clickedControl =
                event.target instanceof Element &&
                event.target.closest(
                  "a, button, input, select, textarea, [contenteditable='true']"
                );
              if (!clickedControl)
                event.currentTarget.focus({ preventScroll: true });
            }}
          >
            <div ref={viewerElementRef} className="pdfViewer" />
            {phase === "loading" ? (
              <div className="document-reader-overlay" role="status">
                <span className="document-reader-progress" aria-hidden="true">
                  {loadProgress === null ? "" : `${loadProgress}%`}
                </span>
                <span>Loading PDF…</span>
              </div>
            ) : null}
            {phase === "error" ? (
              <div className="document-reader-overlay" role="alert">
                <div className="max-w-md px-4 text-center">
                  <p className="font-semibold">Unable to open this PDF</p>
                  <p className="text-muted-foreground mt-1 text-sm leading-6">
                    {errorMessage}
                  </p>
                  <Button
                    className="mt-4"
                    size="sm"
                    variant="outline"
                    onClick={() => setRetry((value) => value + 1)}
                  >
                    Try loading again
                  </Button>
                  <Button
                    className="mt-4 ml-2"
                    size="sm"
                    variant="outline"
                    loading={refreshing}
                    onClick={onRefreshAccess}
                  >
                    Refresh access
                  </Button>
                </div>
              </div>
            ) : null}
            {passwordPrompt ? (
              <div className="document-reader-password border-border bg-card absolute inset-x-3 top-3 z-20 mx-auto max-w-md rounded-xl border p-4 shadow-lg sm:inset-x-8">
                <h2 className="text-sm font-semibold">
                  Password-protected PDF
                </h2>
                <p className="text-muted-foreground mt-1 text-xs">
                  Enter the document password to continue reading.
                </p>
                <form
                  className="mt-3 flex flex-wrap gap-2"
                  onSubmit={submitPassword}
                >
                  <label className="sr-only" htmlFor="pdf-document-password">
                    Document password
                  </label>
                  <input
                    id="pdf-document-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="border-input bg-background text-foreground focus-visible:ring-ring h-10 min-w-40 flex-1 rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                  />
                  <Button size="sm" type="submit" disabled={!password}>
                    Unlock PDF
                  </Button>
                </form>
                {passwordError ? (
                  <p className="text-destructive mt-2 text-xs" role="alert">
                    That password did not open the document. Try again.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <p className="text-muted-foreground flex items-center gap-2 px-3 py-2 text-xs sm:px-4">
        <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          Keyboard: arrow keys or Page Up/Down for pages, Home/End for first or
          last page, +/− to zoom, 0 to reset, Ctrl/⌘+F to search.
        </span>
      </p>
    </section>
  );
}
