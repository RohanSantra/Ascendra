import { createRoot } from "react-dom/client";
import { VideoPlayer } from "../../../src/components/shared/VideoPlayer.jsx";
import "../../../src/styles/index.css";

// Browser-only component fixture; this HTML is not an application build entry.
createRoot(document.getElementById("root")).render(
  <div className="mx-auto max-w-4xl p-5">
    <VideoPlayer
      src="https://media.example.test/lesson.mp4"
      title="Captioned training"
      tracks={[
        {
          id: "captions",
          kind: "captions",
          src: "/__video-test__/captions.vtt",
          srcLang: "en",
          label: "English",
          default: true
        }
      ]}
    />
    <label className="mt-5 block">
      Lesson notes
      <input aria-label="Lesson notes" />
    </label>
  </div>
);
