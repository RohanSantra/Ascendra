import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
  cleanup
} from "@testing-library/react";
import { StudyResource } from "@/features/enrollments/components/StudyResource.jsx";

const mocks = vi.hoisted(() => ({
  material: null,
  progress: null,
  update: null,
  access: null,
  exit: vi.fn()
}));
vi.mock("@/features/courseMaterials/hooks/useCourseMaterials.js", () => ({
  useCourseMaterial: () => mocks.material,
  useCourseMaterialAccess: () => mocks.access
}));
vi.mock("@/features/learningProgress/hooks/useLearningProgress.js", () => ({
  useMaterialProgress: () => mocks.progress,
  useUpdateMaterialProgress: () => mocks.update
}));
vi.mock("@/features/learningProgress/api/learningProgress.api.js", () => ({
  updateMaterialProgressOnExit: (...args) => mocks.exit(...args)
}));
const props = {
  organizationId: "org-a",
  courseId: "course-a",
  materialId: "video-a"
};
beforeEach(() => {
  mocks.material = {
    data: {
      title: "Video resource",
      materialType: "video",
      file: { durationSeconds: 100 }
    },
    isSuccess: true
  };
  mocks.progress = {
    data: { status: "in_progress", positionSeconds: 24, playbackRevision: 2 },
    refetch: vi.fn(async () => ({ data: mocks.progress.data }))
  };
  mocks.update = {
    mutateAsync: vi.fn(async () => ({
      status: "in_progress",
      playbackRevision: 3,
      positionSeconds: 24
    })),
    isPending: false
  };
  mocks.access = {
    mutateAsync: vi.fn(async () => ({
      access: { url: "https://media.example.test/protected.mp4" }
    }))
  };
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
async function openVideo(registerFlush) {
  const rendered = render(
    <StudyResource {...props} registerFlush={registerFlush} />
  );
  fireEvent.click(screen.getByRole("button", { name: "Open resource" }));
  await waitFor(() =>
    expect(rendered.container.querySelector("video")).not.toBeNull()
  );
  const video = rendered.container.querySelector("video");
  Object.defineProperty(video, "duration", { value: 100, configurable: true });
  Object.defineProperty(video, "readyState", { value: 4, configurable: true });
  fireEvent.loadedMetadata(video);
  return { ...rendered, video };
}
describe("StudyResource playback", () => {
  it("retains the player and position during a transient progress refetch failure", async () => {
    const rendered = await openVideo();
    rendered.video.currentTime = 27;
    mocks.progress.isError = true;
    mocks.progress.error = { status: 0, message: "Connection interrupted" };
    rendered.rerender(<StudyResource {...props} />);
    expect(rendered.container.querySelector("video")).toBe(rendered.video);
    expect(rendered.video.currentTime).toBe(27);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "last saved checkpoint"
    );
  });
  it("removes the protected player when progress access is revoked", async () => {
    const rendered = await openVideo();
    mocks.progress.isError = true;
    mocks.progress.error = { status: 403, message: "Membership is suspended." };
    rendered.rerender(<StudyResource {...props} />);
    expect(rendered.container.querySelector("video")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Membership is suspended"
    );
  });
  it("keeps an expired-media error visible when a final progress save succeeds", async () => {
    const { video } = await openVideo();
    fireEvent.error(video);
    fireEvent.pause(video);
    await screen.findByText(/Playback saved at/);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Playback failed or access expired"
    );
    mocks.access.mutateAsync.mockResolvedValueOnce({
      access: { url: "https://media.example.test/refreshed.mp4" }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Refresh resource access" })
    );
    await waitFor(() =>
      expect(video).toHaveAttribute(
        "src",
        "https://media.example.test/refreshed.mp4"
      )
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("restores the server position and uses server revisions without client completion claims", async () => {
    const { video } = await openVideo();
    expect(video.currentTime).toBe(24);
    expect(video).toHaveAttribute("playsinline");
    fireEvent.play(video);
    await waitFor(() =>
      expect(mocks.update.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          ...props,
          positionSeconds: 24,
          playbackRevision: 2,
          status: "in_progress"
        })
      )
    );
    await screen.findByText(/Playback saved at/);
    expect(
      screen.queryByRole("button", { name: /I have studied/ })
    ).not.toBeInTheDocument();
  });
  it("serializes a final navigation checkpoint after an in-flight heartbeat", async () => {
    let flush, resolve;
    const register = (callback) => {
      flush = callback;
      return () => {};
    };
    mocks.update.mutateAsync.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    const { video } = await openVideo(register);
    fireEvent.play(video);
    await waitFor(() =>
      expect(mocks.update.mutateAsync).toHaveBeenCalledTimes(1)
    );
    video.currentTime = 25;
    let finished;
    await act(async () => {
      finished = flush();
      resolve({
        status: "in_progress",
        positionSeconds: 24,
        playbackRevision: 3
      });
      await finished;
    });
    expect(mocks.update.mutateAsync).toHaveBeenCalledTimes(2);
    expect(mocks.update.mutateAsync.mock.calls[1][0]).toEqual(
      expect.objectContaining({ positionSeconds: 25, playbackRevision: 3 })
    );
  });
  it("surfaces failed playback saves and refetches the authoritative revision", async () => {
    const { video } = await openVideo();
    mocks.update.mutateAsync.mockRejectedValueOnce(
      new Error("Playback changed in another session.")
    );
    fireEvent.play(video);
    await screen.findByRole("alert");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Playback changed in another session"
    );
    expect(mocks.progress.refetch).toHaveBeenCalled();
    expect(
      screen.queryByText("Completed", { exact: true })
    ).not.toBeInTheDocument();
  });
  it("rejects insecure access URLs without creating a player", async () => {
    mocks.access.mutateAsync.mockResolvedValueOnce({
      access: { url: "http://media.example.test/file.mp4" }
    });
    const { container } = render(<StudyResource {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Open resource" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "secure resource URL"
    );
    expect(container.querySelector("video")).toBeNull();
  });
});
