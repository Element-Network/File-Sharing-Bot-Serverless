<div align="center">

# 📁 File-Sharing-Bot-Serverless

**A Telegram file sharing bot that runs on Telegram Serverless. No server to rent.**

![Platform](https://img.shields.io/badge/Telegram-Serverless-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20modules-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white)

[![Stars](https://img.shields.io/github/stars/Element-Network/File-Sharing-Bot-Serverless?style=flat-square&logo=github)](https://github.com/Element-Network/File-Sharing-Bot-Serverless/stargazers)
[![Forks](https://img.shields.io/github/forks/Element-Network/File-Sharing-Bot-Serverless?style=flat-square&logo=github)](https://github.com/Element-Network/File-Sharing-Bot-Serverless/forks)
[![Element Network](https://img.shields.io/badge/Channel-Element%20Network-26A5E4?style=flat-square&logo=telegram&logoColor=white)](https://t.me/element_network)
[![Element Bots](https://img.shields.io/badge/Channel-Element%20Bots-26A5E4?style=flat-square&logo=telegram&logoColor=white)](https://t.me/element_bots)
[![Wizard Bots](https://img.shields.io/badge/Channel-Wizard%20Bots-26A5E4?style=flat-square&logo=telegram&logoColor=white)](https://t.me/Wizard_Bots)

[Features](#-features) • [Clone](#-clone) • [Deploy](#-cli-deployment) • [Configuration](#-configuration) • [Commands](#-commands) • [Credits](#-credits)

</div>

---

## ✨ Features

|                  |                                                                    |
| ---------------- | ------------------------------------------------------------------ |
| 🔗 **Links**     | Single, batch and quality-grouped links, from one or many channels |
| 🔒 **Access**    | Force join, join requests, shortener, credits, verification        |
| 💎 **Premium**   | Plans, QR payments, manual approval, expiry tracking               |
| 📢 **Broadcast** | Albums, pin, forward, timed delete, cancel                         |
| 📱 **Mini App**  | Account page and media playback inside Telegram                    |
| 🧰 **Tools**     | Image upload, fancy fonts, channel request links                   |
| ⚙️ **Admin**     | Settings in chat, admins, uploaders, channels, error logs          |

---

## ⚡ Quick Start

```bash
git clone [https://github.com/Element-Network/File-Sharing-Bot-Serverless.git](https://github.com/Element-Network/File-Sharing-Bot-Serverless.git)
cd File-Sharing-Bot-Serverless
npm install
# edit tgcloud/lib/env.js before going on
npx tgcloud login
npx tgcloud push
npx tgcloud migrate
```

New to Telegram Serverless? Follow the [step-by-step guide](#-cli-deployment) below.

---

## 📦 Clone

**HTTPS**

```bash
git clone [https://github.com/Element-Network/File-Sharing-Bot-Serverless.git](https://github.com/Element-Network/File-Sharing-Bot-Serverless.git)
```

**SSH**

```bash
git clone git@github.com:Element-Network/File-Sharing-Bot-Serverless.git
```

**GitHub CLI**

```bash
gh repo clone Element-Network/File-Sharing-Bot-Serverless
```

**Latest commit only**

```bash
git clone --depth 1 [https://github.com/Element-Network/File-Sharing-Bot-Serverless.git](https://github.com/Element-Network/File-Sharing-Bot-Serverless.git)
```

---

## 🚀 CLI Deployment

### Requirements

- [Node.js](https://nodejs.org) 18 or newer
- [Git](https://git-scm.com)
- A bot created with [@BotFather](https://t.me/BotFather)

### 1. Enable Serverless 

In [@BotFather](https://t.me/BotFather), open your bot → **Serverless** → turn it on.

### 2. Clone and install

```bash
git clone [https://github.com/Element-Network/File-Sharing-Bot-Serverless.git](https://github.com/Element-Network/File-Sharing-Bot-Serverless.git)
cd File-Sharing-Bot-Serverless
npm install
```

This installs the `tgcloud` CLI inside the project, so no global install is needed.

### 3. Configure

Open `tgcloud/lib/env.js` and replace the values with your own. See [Configuration](#-configuration).

> [!IMPORTANT]
> Change `OWNER_ID` before you deploy. Whoever holds that ID has full control of the bot.

### 4. Log in

```bash
npx tgcloud login
```

Paste the access token from **@BotFather → your bot → Serverless → CLI Access → Access token**.
This is not the same as your bot's API token.

### 5. Deploy

```bash
npx tgcloud push       # upload the code and Mini App
npx tgcloud migrate    # create the database tables
```

`push` never changes the database, so run `migrate` on the first deploy and after any change to `tgcloud/schema.js`.

`push` also prints your Mini App URL. Put it in `MINIAPP_URL` inside `env.js`, then run `npx tgcloud push` once more.

### 6. Finish in Telegram

1. Make the bot an **admin** in every channel it uses.
2. Send `/settings` and set the **DB Channel**.
3. Send `/setcommands` to publish the command menu.

---

## 🔄 Updating

```bash
git stash              # set your env.js edits aside
git pull
git stash pop          # bring them back
npm install
npx tgcloud push
npx tgcloud migrate
```

---

## 🧭 CLI Reference

| Command                    | What it does                                     |
| -------------------------- | ------------------------------------------------ |
| `npx tgcloud login`        | Link the project to your bot                     |
| `npx tgcloud status`       | Show what differs between local and cloud        |
| `npx tgcloud diff`         | Show the changes in detail                       |
| `npx tgcloud push`         | Deploy code, schedules and the Mini App          |
| `npx tgcloud migrate`      | Apply `schema.js` changes to the database        |
| `npx tgcloud pull`         | Bring the local project in line with the cloud   |
| `npx tgcloud run <module>` | Run a handler, endpoint or task on the server    |
| `npx tgcloud tasks`        | Show the task queue and schedules                |
| `npx tgcloud webhook`      | Check the webhook                                |
| `npx tgcloud webhook sync` | Repair the webhook                               |

Shortcuts: `npm run deploy` (push) and `npm run status`.
More in [Telegram's Serverless docs](https://core.telegram.org/bots/serverless).

---

## 🔧 Configuration

All values live in `tgcloud/lib/env.js`.

| Variable              | Required | Description                                  |
| --------------------- | :------: | -------------------------------------------- |
| `OWNER_ID`            |    ✅    | Your Telegram user ID (number)               |
| `SECRET_KEY`          |    ✅    | Your own long, random, private string        |
| `DB_CHANNEL`          |    ✅    | Storage channel ID (also set in `/settings`) |
| `ERROR_DB_CHANNEL_ID` |    ✅    | Log channel ID                               |
| `MINIAPP_URL`         |    ✅    | URL printed by `npx tgcloud push`            |
| `Tutorial`            |    ➖    | Link to your how-to post                     |
| `ADMIN_KEY`           |    ➖    | Shortener admin key                          |
| `BYPASS_URL`          |    ➖    | Shortener anti-bypass URL                    |
| `IMGBB_API_KEY`       |    ➖    | ImgBB image uploads                          |
| `FREEIMAGE_API_KEY`   |    ➖    | Freeimage uploads                            |
| `CATBOX_USERHASH`     |    ➖    | Catbox account hash                          |

---

## 🤖 Commands

<details open>
<summary><b>👤 Everyone</b></summary>

| Command    | Description                          |
| ---------- | ------------------------------------ |
| `/start`   | Start the bot                        |
| `/premium` | View premium plans                   |
| `/info`    | Your account and plan                |
| `/style`   | Turn text into fancy fonts           |
| `/req`     | Create a channel request link        |
| `/app`     | Open the Mini App                    |
| `/img`     | Reply to an image to upload it       |

</details>

<details>
<summary><b>📤 Uploaders</b></summary>

| Command    | Description                |
| ---------- | -------------------------- |
| `/genlink` | Link for one post          |
| `/batch`   | Link for a range of posts  |
| `/flink`   | Links grouped by quality   |
| `/cancel`  | Cancel the current step    |

</details>

<details>
<summary><b>👑 Admins</b></summary>

| Command                  | Description                          |
| ------------------------ | ------------------------------------ |
| `/settings`              | Bot settings                         |
| `/admins`                | Admin list (only the owner can edit) |
| `/uploaders`             | Manage uploaders                     |
| `/channels`              | Manage channels                      |
| `/premium_users`         | Premium user list                    |
| `/addpremium <id> <time>`| Give premium                         |
| `/rm_premium <id>`       | Remove premium                       |
| `/b`                     | Broadcast the replied message        |
| `/users`                 | User stats and live check            |
| `/stream`                | Play replied media in the Mini App   |
| `/errors`                | Error logs                           |
| `/setcommands`           | Refresh the command menu             |

</details>

---

## 🗂 Layout

```
.
├── miniapp/           Mini App front-end
├── tgcloud/
│   ├── schema.js      database tables
│   ├── handlers/      one file per Telegram update
│   ├── endpoints/     Mini App API
│   ├── tasks/         background jobs
│   └── lib/           plugins, helpers and env.js
└── tgcloud.jsonc      project config
```

---

## 🔐 Security

> [!WARNING]
> `tgcloud/lib/env.js` is tracked by git. Once you add real keys, **do not commit or push it** to a public repo or fork.

Never share your bot token, CLI access token or API keys. If one was ever pushed, replace it.

---

## 🙌 Credits

<div align="center">

[![Element Network](https://img.shields.io/badge/Telegram-Element%20Network-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/element_network)
[![Element Bots](https://img.shields.io/badge/Telegram-Element%20Bots-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/element_bots)
[![Wizard Bots](https://img.shields.io/badge/Telegram-Wizard%20Bots-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/Wizard_Bots)

[![animeze](https://img.shields.io/badge/GitHub-animeze-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/animeze)
[![Element-Network](https://img.shields.io/badge/GitHub-Element--Network-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Element-Network)

**⭐ If this project helped you, give it a star!**

</div>
