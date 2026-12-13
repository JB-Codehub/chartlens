import WebSocket from "ws";
export function stream(
  key,
  connect = () =>
    new WebSocket(
      "wss://ws.twelvedata.com/v1/quotes/price?apikey=" +
        encodeURIComponent(key),
      { handshakeTimeout: 10000, maxPayload: 65536 },
    ),
) {
  const lastQuote = new Map();
  let revision = 0;
  const groups = new Map(),
    active = new Set();
  let socket,
    beat,
    retry,
    attempt = 0,
    last = 0;
  function send(action, symbol) {
    if (socket?.readyState === 1)
      socket.send(
        JSON.stringify({
          action,
          ...(symbol ? { params: { symbols: symbol } } : {}),
        }),
      );
  }
  function tell(symbol, msg) {
    for (const cb of groups.get(symbol) ?? []) cb(msg);
  }
  function start() {
    if (socket || retry || !groups.size) return;
    const ws = (socket = connect());
    ws.on("error", () => ws.terminate());
    ws.on("open", () => {
      if (socket !== ws) return;
      last = Date.now();
      for (const s of groups.keys()) send("subscribe", s);
      beat = setInterval(() => {
        if (Date.now() - last > 35000) ws.terminate();
        else send("heartbeat");
      }, 10000);
    });
    ws.on("message", (raw) => {
      const received = performance.now();
      if (socket !== ws) return;
      let m;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!m) return;
      last = Date.now();
      if (m.event === "subscribe-status") {
        for (const s of groups.keys()) {
          const matches = (a) =>
            Array.isArray(a) && a.some((v) => (v?.symbol ?? v) === s);
          if (matches(m.success)) {
            active.add(s);
            attempt = 0;
            tell(s, { state: "connected" });
          } else if (
            matches(m.fails) ||
            (m.status === "error" && !m.fails?.length)
          )
            tell(s, {
              error:
                "Subscription rejected. Check credentials, instrument and WebSocket credits.",
            });
        }
      } else if (
        m.event === "price" &&
        active.has(m.symbol) &&
        Number.isSafeInteger(m.timestamp) &&
        Number.isFinite(m.price) &&
        m.price > 0
      ) {
        // This provider can reuse a timestamp across multiple price movements.
        // A local run identifier preserves A → B → A while treating A → A as repeated.
        const prev = lastQuote.get(m.symbol);
        const eventId =
          prev?.timestamp === m.timestamp && prev.price === m.price
            ? prev.eventId
            : "quote-" + ++revision;
        lastQuote.set(m.symbol, {
          price: m.price,
          timestamp: m.timestamp,
          eventId,
        });
        tell(m.symbol, {
          symbol: m.symbol,
          eventId,
          time: m.timestamp * 1000,
          price: m.price,
          serverAt: performance.timeOrigin + received,
        });
      } else if (m.event === "error")
        for (const s of groups.keys())
          tell(s, { error: "Provider rejected stream" });
    });
    ws.on("close", () => {
      if (socket !== ws) return;
      socket = null;
      clearInterval(beat);
      active.clear();
      lastQuote.clear();
      if (groups.size) {
        retry = setTimeout(
          () => {
            retry = null;
            start();
          },
          Math.min(30000, 1000 * 2 ** attempt++) + Math.random() * 500,
        );
        for (const s of groups.keys()) tell(s, { state: "reconnecting" });
      }
    });
  }
  function subscribe(s, cb) {
    if (!key) {
      cb({ error: "Missing server API key" });
      return () => {};
    }
    if (!groups.has(s)) {
      groups.set(s, new Set());
      send("subscribe", s);
    }
    const set = groups.get(s);
    set.add(cb);
    if (active.has(s)) cb({ state: "connected" });
    start();
    return () => {
      if (!set.delete(cb) || set.size) return;
      groups.delete(s);
      active.delete(s);
      lastQuote.delete(s);
      send("unsubscribe", s);
      if (!groups.size) {
        clearInterval(beat);
        clearTimeout(retry);
        retry = null;
        const old = socket;
        socket = null;
        old?.close();
        attempt = 0;
      }
    };
  }
  subscribe.stats = () => ({
    upstream: Number(socket?.readyState === 1),
    upstreamBufferedBytes: socket?.bufferedAmount ?? 0,
    subscriptions: active.size,
  });
  return subscribe;
}
