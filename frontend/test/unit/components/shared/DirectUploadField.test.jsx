import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DirectUploadField } from "@/components/shared/DirectUploadField.jsx";

afterEach(cleanup);
describe("bounded document uploads", () => {
  it("starts two files at a time and advances the queue after a confirmation finishes", async () => {
    const pending = [],
      complete = vi.fn();
    const createTask = vi.fn(() => ({
      run: vi.fn(() => new Promise((resolve) => pending.push(resolve)))
    }));
    render(
      <DirectUploadField
        label="Upload documents"
        createTask={createTask}
        onComplete={complete}
      />
    );
    const files = ["resume.pdf", "certificate.pdf", "reference.pdf"].map(
      (name) => new File(["test"], name, { type: "application/pdf" })
    );
    fireEvent.change(
      screen.getByLabelText("Upload documents", { selector: "input" }),
      { target: { files } }
    );
    expect(pending).toHaveLength(2);
    pending[0]({ id: "first" });
    await waitFor(() => expect(pending).toHaveLength(3));
    expect(complete).toHaveBeenCalledWith({ id: "first" });
    pending[1]({ id: "second" });
    pending[2]({ id: "third" });
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(3));
  });

  it("reports file validation errors without starting an upload", () => {
    const createTask = vi.fn();
    render(
      <DirectUploadField
        label="Upload documents"
        createTask={createTask}
        maxBytes={2}
      />
    );
    fireEvent.change(
      screen.getByLabelText("Upload documents", { selector: "input" }),
      { target: { files: [new File(["oversized"], "resume.pdf")] } }
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a non-empty file"
    );
    expect(createTask).not.toHaveBeenCalled();
  });

  it("keeps the completed upload visible until asynchronous list synchronization finishes", async () => {
    let finishSynchronization;
    const onComplete = vi.fn(
      () =>
        new Promise((resolve) => {
          finishSynchronization = resolve;
        })
    );
    render(
      <DirectUploadField
        label="Upload documents"
        createTask={() => ({
          run: vi.fn().mockResolvedValue({ id: "document-1" })
        })}
        onComplete={onComplete}
        clearCompletedOnSuccess
      />
    );

    fireEvent.change(
      screen.getByLabelText("Upload documents", { selector: "input" }),
      {
        target: {
          files: [new File(["test"], "registration.pdf")]
        }
      }
    );
    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(screen.getByText("registration.pdf")).toBeInTheDocument();

    finishSynchronization();
    await waitFor(() =>
      expect(screen.queryByText("registration.pdf")).not.toBeInTheDocument()
    );
  });
});
