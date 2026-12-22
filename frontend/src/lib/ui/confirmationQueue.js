let queue = [];
let nextId = 1;
const listeners = new Set();

function publish() {
  listeners.forEach((listener) => listener());
}

export function requestConfirmation({
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false
}) {
  return new Promise((resolve) => {
    queue = [
      ...queue,
      {
        id: nextId++,
        title,
        description,
        confirmLabel,
        cancelLabel,
        destructive,
        resolve
      }
    ];
    publish();
  });
}

export function confirmAction(
  description,
  {
    title = "Please confirm",
    confirmLabel = "Continue",
    destructive = false
  } = {}
) {
  return requestConfirmation({ title, description, confirmLabel, destructive });
}

export function subscribeConfirmations(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPendingConfirmation() {
  return queue[0] ?? null;
}

export function resolveConfirmation(id, accepted) {
  const [current, ...remaining] = queue;
  if (!current || current.id !== id) return;
  queue = remaining;
  current.resolve(accepted);
  publish();
}
