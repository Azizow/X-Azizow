# X-Azizow WhatsApp bot

A minimal Node.js webhook bot using Meta's official WhatsApp Cloud API. It replies to incoming text messages with an X-Azizow-branded acknowledgment. It does not create or collect WhatsApp Web session IDs.

## Run locally

Requires Node.js 20 or newer. Set these environment variables before starting:

| Variable | Value |
| --- | --- |
| `WHATSAPP_TOKEN` | Meta-generated access token; keep it private |
| `WHATSAPP_PHONE_NUMBER_ID` | Phone Number ID from the WhatsApp API setup |
| `WHATSAPP_VERIFY_TOKEN` | A private string you choose for webhook verification |
| `META_APP_SECRET` | App Secret from your Meta app; used to verify webhook signatures |
| `GRAPH_API_VERSION` | A currently supported Graph API version, such as `vXX.0` |

Then run:

```sh
npm start
```

The health endpoint is `http://localhost:3000/healthz`. Meta must be able to reach `/webhook` over public HTTPS, so use a Render URL for webhook testing.

## Deploy to Render

1. In Render, choose **New → Web Service** and connect this repository.
2. Use **Node** as the runtime, `npm install` as the build command, and `npm start` as the start command.
3. In the service's **Environment** settings, add the five variables listed above. Do not put tokens in source code or commit them.
4. Deploy. Confirm `https://YOUR-SERVICE.onrender.com/healthz` returns `{"status":"ok","name":"X-Azizow"}`.

## Connect Meta webhooks

1. In Meta for Developers, create/configure a Meta app with the WhatsApp product and a WhatsApp Business phone number. Use the Cloud API test number first if you are testing.
2. In the app's WhatsApp webhook configuration, set the callback URL to `https://YOUR-SERVICE.onrender.com/webhook` and the verify token to the exact `WHATSAPP_VERIFY_TOKEN` value on Render.
3. Subscribe to the `messages` webhook field.
4. Set `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `META_APP_SECRET` in Render using values from your Meta app, then redeploy.
5. Send a test message to the configured business number. The bot only replies to text messages.

Meta may require app review, business verification, and an approved recipient before production messaging. Use Meta's official policies and messaging limits. The reply shown here is a starter behavior; customize it in `server.js`.
