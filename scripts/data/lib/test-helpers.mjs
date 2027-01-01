// Shared test helpers for the data-pipeline kernel's unit tests (A5,
// refactor/a5-pipeline-kernel). Test-only code: nothing under scripts/ that
// a builder runs may import this file.
import http from "node:http";

/**
 * A one-shot local http stub: replies to the first N requests with the
 * scripted bodies (then repeats the last forever, so a runaway loop still
 * ends the test with a request-count assertion failure rather than
 * hanging). A body is either a JSON value (200 + JSON) or a bare number
 * (that HTTP status with no body). Returns { server, requests, url } —
 * `requests` is the list of received request paths for URL-shape
 * assertions; the base URL is also attached as `server.url`.
 */
export function arcgisStubServer(bodies) {
	return new Promise((resolve) => {
		const requests = [];
		let cursor = 0;
		const server = http.createServer((req, res) => {
			requests.push(req.url);
			const body = bodies[Math.min(cursor, bodies.length - 1)];
			cursor++;
			if (typeof body === "number") {
				res.writeHead(body);
				res.end();
			} else {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(JSON.stringify(body));
			}
		});
		server.listen(0, "127.0.0.1", () => {
			server.url = `http://127.0.0.1:${server.address().port}`;
			resolve({
				server,
				requests,
				url: server.url,
			});
		});
	});
}
