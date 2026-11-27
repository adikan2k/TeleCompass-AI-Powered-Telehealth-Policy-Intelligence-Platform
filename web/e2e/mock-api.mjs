// A stand-in for the TeleCompass API, for end-to-end tests only. The site's server asks the API
// for two things the browser cannot be mocked for: the sources date in the page layout, and a
// stored answer at /d/[id]. Everything here is invented; it answers one stored id and 404s the rest.
// The browser's own calls to /api/* are still mocked per test with page.route.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const port = Number(process.env.MOCK_API_PORT ?? 8765);
const stored = JSON.parse(readFileSync(new URL("./stored-answer.json", import.meta.url), "utf8"));

function send(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  if (path === "/health") return send(response, 200, { ok: true, notice: stored.notice });
  if (path === `/decisions/${stored.id}`) return send(response, 200, stored);
  if (path.startsWith("/decisions/")) return send(response, 404, { error: "No answer with that id." });
  return send(response, 404, { error: "Not part of the test API." });
}).listen(port, "127.0.0.1", () => console.log(`mock API on http://127.0.0.1:${port}`));
