const http = require("node:http");
const { createHmac, timingSafeEqual } = require("node:crypto");

const port = Number(process.env.PORT || 3000);
const maxBodyBytes = 1_000_000;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function sendJson(response, status, value) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(value));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBodyBytes) {
        reject(Object.assign(new Error("Request body too large"), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.on("error", reject);
  });
}

function hasValidSignature(body, signatureHeader, appSecret) {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const received = Buffer.from(signatureHeader.slice("sha256=".length), "hex");
  const expected = createHmac("sha256", appSecret).update(body).digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
}

async function sendTextMessage(to, text) {
  const apiVersion = requiredEnv("GRAPH_API_VERSION");
  const phoneNumberId = requiredEnv("WHATSAPP_PHONE_NUMBER_ID");
  const token = requiredEnv("WHATSAPP_TOKEN");

  const result = await fetch(
    `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { body: text },
      }),
    },
  );

  if (!result.ok) {
    const details = await result.text();
    throw new Error(`WhatsApp API returned ${result.status}: ${details}`);
  }
}

function getTextMessages(payload) {
  const messages = [];
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      for (const message of change.value?.messages || []) {
        if (message.type === "text" && message.text?.body && message.from) {
          messages.push({ from: message.from, text: message.text.body });
        }
      }
    }
  }
  return messages;
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

  if (request.method === "GET" && url.pathname === "/healthz") {
    return sendJson(response, 200, { status: "ok", name: "X-Azizow" });
  }

  if (request.method === "GET" && url.pathname === "/webhook") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN && challenge) {
      response.writeHead(200, { "content-type": "text/plain" });
      return response.end(challenge);
    }
    return sendJson(response, 403, { error: "Webhook verification failed" });
  }

  if (request.method === "POST" && url.pathname === "/webhook") {
    let body;
    try {
      body = await readBody(request);
    } catch (error) {
      if (!response.headersSent) sendJson(response, error.status || 400, { error: error.message });
      return;
    }

    let appSecret;
    try {
      appSecret = requiredEnv("META_APP_SECRET");
    } catch (error) {
      console.error(error.message);
      return sendJson(response, 500, { error: "Webhook is not configured" });
    }

    if (!hasValidSignature(body, request.headers["x-hub-signature-256"], appSecret)) {
      return sendJson(response, 401, { error: "Invalid webhook signature" });
    }

    let payload;
    try {
      payload = JSON.parse(body.toString("utf8"));
    } catch {
      return sendJson(response, 400, { error: "Invalid JSON" });
    }

    if (payload.object !== "whatsapp_business_account") {
      return sendJson(response, 404, { error: "Unsupported webhook object" });
    }

    const messages = getTextMessages(payload);
    sendJson(response, 200, { received: true });

    for (const message of messages) {
      try {
        await sendTextMessage(
          message.from,
          `X-Azizow received your message: ${message.text}`,
        );
      } catch (error) {
        console.error("Could not send WhatsApp reply:", error.message);
      }
    }
    return;
  }

  return sendJson(response, 404, { error: "Not found" });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`X-Azizow WhatsApp bot listening on port ${port}`);
});
