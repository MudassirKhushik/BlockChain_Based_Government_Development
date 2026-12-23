// Serves the web folder at http://localhost:5173
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const WEB = path.join(__dirname, "../web");
const ETHERS = path.join(__dirname, "../node_modules/ethers/dist/ethers.min.js");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };

http.createServer((req, res) => {
  const name = req.url.split("?")[0].slice(1) || "index.html";
  const file = name === "ethers.js" ? ETHERS : path.join(WEB, path.basename(name));
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end("Not found");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }).end(data);
  });
}).listen(5173, "127.0.0.1", () => console.log("http://localhost:5173"));
