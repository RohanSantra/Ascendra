import {
  lazy,
  Suspense,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from "react";
import {
  Keyboard,
  RectangleHorizontal,
  Repeat2,
  X
} from "@/components/ui/icons.jsx";
import {
  Video,
  VideoPlayer as VideoJsPlayer,
  VideoSkin
} from "@videojs/react/video";
import "@videojs/react/video/skin.css";
import "./video-player.css";

const HlsVideo = lazy(() =>
  import("@videojs/react/media/hls-video").then((module) => ({
    default: module.HlsVideo
  }))
);

const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SHORTCUTS = [
  ["Space / K", "Play or pause"],
  ["Left / Right", "Skip back or forward 10 seconds"],
  ["Up / Down", "Adjust volume"],
  ["M", "Mute or unmute"],
  ["F", "Enter or exit fullscreen"],
  ["I", "Picture-in-picture"],
  ["C", "Toggle available captions"],
  ["0 - 9", "Jump to a position in the video"],
  ["< / >", "Change playback speed"]
];

/**
 * Video.js owns playback controls, gestures and accessible menus inside the video.
 * Native media refs and events retain the learning-progress contract; signed URL
 * refreshes preserve the last valid position and selected playback rate.
 */
export function VideoPlayer({
  src,
  title = "Video",
  mediaRef,
  poster,
  mimeType,
  tracks = [],
  onLoadedMetadata,
  onPlay,
  onTimeUpdate,
  onPause,
  onEnded,
  onError
}) {
  const ownRef = useRef(null);
  const ref = mediaRef ?? ownRef;
  const position = useRef(0);
  const rate = useRef(1);
  const playing = useRef(false);
  const hasLoaded = useRef(false);
  const changingSource = useRef(true);
  useLayoutEffect(() => {
    changingSource.current = true;
  }, [src]);
  const [loop, setLoop] = useState(false);
  const [theatre, setTheatre] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpButton = useRef(null);
  const helpId = useId();
  const isHls =
    /mpegurl/i.test(mimeType ?? "") || /\.m3u8(?:[?#]|$)/i.test(src ?? "");
  const Media = isHls ? HlsVideo : Video;

  function closeHelp() {
    setHelpOpen(false);
    helpButton.current?.focus();
  }

  return (
    <VideoJsPlayer poster={poster} defaultPlaybackRates={PLAYBACK_RATES}>
      <VideoSkin
        className={`ascendra-video-player ${theatre ? "ascendra-video-player--theatre" : ""}`}
        aria-label={`${title} video player`}
      >
        <Suspense
          fallback={
            <div
              className="ascendra-video-loading"
              role="status"
              aria-label="Loading video player"
              aria-busy="true"
            >
              <span className="sr-only">Loading video player</span>
              <span
                aria-hidden="true"
                className="size-14 animate-pulse rounded-full bg-white/15 ring-1 ring-white/20 motion-reduce:animate-none"
              />
              <span
                aria-hidden="true"
                className="absolute inset-x-4 bottom-4 h-9 animate-pulse rounded-lg bg-white/10 motion-reduce:animate-none"
              />
            </div>
          }
        >
          <Media
            ref={ref}
            src={src}
            aria-label={title}
            playsInline
            preload="metadata"
            loop={loop}
            fallback={null}
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;
              const refreshing = hasLoaded.current;
              const resume = refreshing && playing.current;
              const savedPosition = position.current;
              hasLoaded.current = true;
              changingSource.current = false;
              video.defaultPlaybackRate = rate.current;
              video.playbackRate = rate.current;
              onLoadedMetadata?.(event);
              // Initial load uses the server checkpoint. Source refresh uses the
              // latest local position, which can be newer than the last heartbeat.
              if (
                (refreshing || !onLoadedMetadata) &&
                savedPosition >= 0 &&
                savedPosition < video.duration
              )
                video.currentTime = savedPosition;
              position.current = video.currentTime;
              if (resume) void video.play().catch(() => {});
            }}
            onPlay={(event) => {
              playing.current = true;
              onPlay?.(event);
            }}
            onSeeking={(event) => {
              // A refresh can start before the next timeupdate after a keyboard seek.
              if (
                !changingSource.current &&
                event.currentTarget.readyState > 0
              ) {
                position.current = event.currentTarget.currentTime;
              }
            }}
            onTimeUpdate={(event) => {
              // Replacing a signed source can emit a reset before metadata is ready.
              if (
                changingSource.current ||
                event.currentTarget.readyState === 0
              )
                return;
              position.current = event.currentTarget.currentTime;
              onTimeUpdate?.(event);
            }}
            onRateChange={(event) => {
              if (
                changingSource.current ||
                event.currentTarget.readyState === 0
              )
                return;
              rate.current = event.currentTarget.playbackRate;
              event.currentTarget.defaultPlaybackRate = rate.current;
            }}
            onPause={(event) => {
              if (
                !changingSource.current &&
                event.currentTarget.readyState > 0
              ) {
                playing.current = false;
                onPause?.(event);
              }
            }}
            onEnded={onEnded}
            onError={onError}
          >
            {tracks.map(({ id, ...track }, index) => (
              <track
                key={id ?? `${track.kind}-${track.srcLang}-${index}`}
                {...track}
              />
            ))}
          </Media>
        </Suspense>
        <div
          className="ascendra-video-tools"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setHelpOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && helpOpen) {
              event.preventDefault();
              event.stopPropagation();
              closeHelp();
            }
          }}
        >
          <div className="ascendra-video-tool-buttons">
            <button
              type="button"
              className="ascendra-video-tool"
              aria-label="Loop video"
              title="Loop video"
              aria-pressed={loop}
              onClick={() => setLoop(!loop)}
            >
              <Repeat2 size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ascendra-video-tool ascendra-video-theatre-control"
              aria-label="Theatre mode"
              title="Theatre mode"
              aria-pressed={theatre}
              onClick={() => setTheatre(!theatre)}
            >
              <RectangleHorizontal size={18} aria-hidden="true" />
            </button>
            <button
              ref={helpButton}
              type="button"
              className="ascendra-video-tool"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts"
              aria-expanded={helpOpen}
              aria-controls={helpId}
              onClick={() => setHelpOpen(!helpOpen)}
            >
              <Keyboard size={18} aria-hidden="true" />
            </button>
          </div>
          {helpOpen && (
            <section
              id={helpId}
              role="region"
              aria-label="Video keyboard shortcuts"
              className="ascendra-video-help"
            >
              <div className="ascendra-video-help-heading">
                <h2>Keyboard shortcuts</h2>
                <button
                  type="button"
                  className="ascendra-video-tool"
                  aria-label="Close keyboard shortcuts"
                  onClick={closeHelp}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </div>
              <dl>
                {SHORTCUTS.map(([keys, action]) => (
                  <div key={keys}>
                    <dt>{keys}</dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </VideoSkin>
    </VideoJsPlayer>
  );
}
