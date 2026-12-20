# Kavra Study

> Working name.

**A study memory for university students.** Add it to the AI app you already use. It knows your syllabus, asks you questions from your own textbook, remembers what you got wrong, and brings topics back before you forget them.

- **It leads the session.** It tells you the plan, waits for your "yes", and goes one step at a time.
- **It teaches before it tests.** A new week starts with a study page: the logic, how to think, a worked example, what to write in the exam.
- **It gets you ready for an exam.** In the last three days: a quick check, work on your weak topics only, then a short mock quiz.
- **It remembers.** You see what is Solid, what is Shaky and what you have not touched.
- **Your files stay with you.** Your textbook, slides and notes are never copied into Kavra Study, and nothing is sent to us.

## Install

You need an AI app that can run a local MCP server, on a Mac, Windows or Linux computer. It does not work in a browser or on a phone yet.

### Claude Desktop (one file, nothing else to install)

1. Download `kavra-study.mcpb` from the [latest release](https://github.com/Kavra-Labs/kavra-study/releases/latest).
2. Double-click it, or drag it into Claude Desktop under Settings → Extensions, and choose Install.

### Claude Code

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
claude mcp add --scope user kavra-study -- npx -y https://github.com/Kavra-Labs/kavra-study/releases/download/v0.1.1/kavra-study.tgz
```

### Other MCP apps

Needs [Node.js](https://nodejs.org) 20 or newer. Add this to the app's MCP settings:

```json
{
  "mcpServers": {
    "kavra-study": {
      "command": "npx",
      "args": ["-y", "https://github.com/Kavra-Labs/kavra-study/releases/download/v0.1.1/kavra-study.tgz"]
    }
  }
}
```

The command names one version, so nothing changes on your computer unless you change it. To update, use the address from the [latest release](https://github.com/Kavra-Labs/kavra-study/releases/latest).

So far we have tried it only with Claude.

## Start

1. Make a project (or open a folder) with your syllabus and textbook in it. If the book is very large or scanned, add only the chapters you need.
2. Say: **"Add my course from the syllabus."**
3. Say: **"study"**.

It speaks English by default. Write in your own language and it answers in it.

## What you can say

A normal sentence works too.

| Say | What happens |
| --- | --- |
| `study` | A session on what you need most today |
| `learn` | A new topic: the plan, a study page, then three questions from easy to hard |
| `challenge` | Test yourself on the weeks you choose, without hints |
| `solve` | Work through a homework problem, with the answer or step by step |
| `progress` | Where you stand, week by week |

## Your data

Everything is in one folder on your computer, `~/.kavra-study` (set `KAVRA_STUDY_DIR` to change it):

```text
map.json        your courses: weeks, topics, where they are in your book
profile.json    how you like things explained
log.jsonl       one line per question you answered
sessions.json   the session you are in
```

To delete your data, delete that folder (on a Mac, in Finder choose Go → Go to Folder and type `~/.kavra-study`; on Windows, type `%USERPROFILE%\.kavra-study` in the Explorer address bar). Removing the extension does not delete it.

With Node.js installed you can also move it to another computer or delete it from the command line:

```bash
npx -y https://github.com/Kavra-Labs/kavra-study/releases/download/v0.1.1/kavra-study.tgz export my-data.json
npx -y https://github.com/Kavra-Labs/kavra-study/releases/download/v0.1.1/kavra-study.tgz import my-data.json   # into an empty data folder
npx -y https://github.com/Kavra-Labs/kavra-study/releases/download/v0.1.1/kavra-study.tgz delete --yes          # deletes all your Kavra Study data
```

Kavra Study itself makes no network connections. What you type and upload goes to your AI app as usual, under that app's privacy terms.

## For developers

```bash
npm install
npm run build
npm test
npm run build:extension   # build/kavra-study.mcpb
npm run smoke             # install the packed package and run it, as a user would
```

The design documents are in Turkish: [product](docs/product.md), [tool contract](docs/tool-contract.md), [data schema](docs/data-schema.md) (JSON Schemas in [schemas/](schemas/)), [hosted version](docs/hosting-decision.md) and [roadmap](docs/roadmap.md).

## License

MIT
