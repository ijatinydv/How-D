import { createServer } from "node:http";
import { once } from "node:events";
import { access } from "node:fs/promises";
import handler from "serve-handler";

// Use an ephemeral loopback port. No orphaned preview process on Windows.
export default async function preview() {
  await access("out/lessons/catalog.json");
  const server = createServer((req, res) => handler(req, res, { public: "out" }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.HOWD_TEST_URL = "http://127.0.0.1:" + server.address().port;
  return async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  };
}
