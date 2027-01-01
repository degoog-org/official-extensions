const TICK_MS = 1500;
const QUIET_MS = 4500;
const RENEW_MS = 60_000;

const HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  "X-Accel-Buffering": "no",
};

const _events = async function* (read, signal) {
  const end = Date.now() + RENEW_MS;
  let last;
  let spokeAt = 0;
  while (!signal.aborted && Date.now() < end) {
    const now = JSON.stringify(await read());
    if (now !== last || Date.now() - spokeAt >= QUIET_MS) {
      yield now === last ? ": keepalive\n\n" : `data: ${now}\n\n`;
      last = now;
      spokeAt = Date.now();
    }
    await Bun.sleep(TICK_MS);
  }
  yield "event: renew\ndata: {}\n\n";
};

export const streamOf = (read, signal) => {
  const events = _events(read, signal);
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    pull: async (controller) => {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
    cancel: () => void events.return(),
  });
  return new Response(body, { headers: HEADERS });
};
