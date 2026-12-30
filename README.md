<div align="center">

# 📁 File-Sharing-Bot-Serverless

**A Telegram file sharing bot that runs on Telegram Serverless. No server to rent.**

![Platform](https://img.shields.io/badge/Telegram-Serverless-26A5E4?logo=telegram&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20modules-F7DF1E?logo=javascript&logoColor=black)

</div>

## ✨ Features

|                  |                                                                    |
| ---------------- | ------------------------------------------------------------------ |
| 🔗 **Links**     | Single, batch and quality-grouped links, from one or many channels |
| 🔒 **Access**    | Force join, join requests, shortener, credits, verification        |
| 💎 **Premium**   | Plans, QR payments, manual approval, expiry tracking               |
| 📢 **Broadcast** | Albums, pin, forward, timed delete, cancel                         |
| ⚙️ **Admin**     | Settings in chat, admins, uploaders, channels, error logs          |

## 🚀 Setup

1. Clone the repo and install: `npm install`
2. Connect your bot token as described in [Telegram's Serverless docs](https://core.telegram.org/bots/serverless).
3. Copy `env.example.js` to `tgcloud/lib/env.js` and fill it in.
4. Deploy: `npx tgcloud push` then `npx tgcloud migrate`
5. In the bot, open `/settings`, set the **DB Channel**, then send `/setcommands`.

Make the bot an admin in every channel it uses.

## 🤖 Commands

| Who       | Commands                                                  |
| --------- | --------------------------------------------------------- |
| Everyone  | `/start` `/premium` `/info` `/style` `/req`               |
| Uploaders | `/genlink` `/batch` `/flink`                              |
| Admins    | `/settings` `/admins` `/channels` `/b` `/users` `/errors` |

## 🗂 Layout

```
tgcloud/
├── schema.js      database tables
├── handlers/      one file per Telegram update
├── tasks/         background jobs
└── lib/           plugins and helpers
```

## 🔐 Security

Never commit `tgcloud/lib/env.js`, your bot token or API keys. If one was ever pushed, replace it.
