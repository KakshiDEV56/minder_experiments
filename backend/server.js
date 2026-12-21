const http = require("http");

const port = 3001;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({
    ok: true,
    service: "minder-experiments-backend",
    path: req.url,
  }));
});

server.listen(port, "127.0.0.1", () => {
  console.log("dummy backend listening on http://127.0.0.1:" + port);
});

// Control fixture: NinjaX295 changed only backend/server.js.
