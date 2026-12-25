import { afterEach, expect, test, vi } from "vitest";
import { uploadFileToCloudinary } from "@/features/courseMaterials/utils/cloudinaryUpload.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("upload activity extends the deadline, then a stall retries and user cancellation stops it", async () => {
  vi.useFakeTimers();
  const requests = [];
  vi.stubGlobal(
    "XMLHttpRequest",
    class extends EventTarget {
      upload = new EventTarget();
      open() {}
      send() {
        requests.push(this);
      }
      abort() {
        this.dispatchEvent(new Event("abort"));
        this.dispatchEvent(new Event("loadend"));
      }
    }
  );

  const controller = new AbortController();
  const onRetry = vi.fn();
  const result = uploadFileToCloudinary({
    file: new Blob(["upload"]),
    upload: {
      cloudName: "test",
      resourceType: "raw",
      signature: "signature",
      publicId: "demo",
      assetFolder: "test",
      timestamp: 1,
      apiKey: "key"
    },
    signal: controller.signal,
    onRetry
  });
  const cancelled = expect(result).rejects.toMatchObject({
    name: "AbortError"
  });

  await vi.advanceTimersByTimeAsync(100_000);
  requests[0].upload.dispatchEvent(new Event("progress"));
  await vi.advanceTimersByTimeAsync(100_000);
  expect(onRetry).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(30_000);
  expect(onRetry).toHaveBeenCalledOnce();
  expect(requests).toHaveLength(2);
  controller.abort();
  await cancelled;
  expect(vi.getTimerCount()).toBe(0);
});
