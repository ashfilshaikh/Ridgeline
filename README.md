# Ridgeline

**A local coding workspace where two Ollama models share seven development roles.**

How much can you build on a laptop with 4 GB of VRAM if you let a couple of models take turns? Ridgeline is an experiment in finding out.

Give Ridgeline a task, like adding search to a notes app. The manager breaks it down, the specialists work through the details, and one of them drafts the files. You get a diff to review. Click **Apply changes** to write the files to your project, then open **Preview** to try the result.

The little robots on the home screen are shortcuts. Click one to change its model, context window, temperature, output limit, or instructions.

[Quick start](#quick-start) · [First build](#build-a-sticky-notes-app) · [Meet the team](#meet-the-team) · [Benchmarks](#how-much-context-should-i-use) · [Troubleshooting](#troubleshooting)

## Quick start

You'll need [Python 3.10 or newer](https://www.python.org/downloads/) and [Ollama](https://ollama.com/download). Ridgeline uses the Python standard library and a bundled browser interface. There's no package installation or frontend build step.

1. Clone this repository or download and extract the ZIP. Open a terminal in the folder containing `launch.py`.
2. Start Ollama and pull the recommended models. Skip any you already have.

   ```powershell
   ollama pull deepseek-r1:7b
   ollama pull qwen3:8b
   ```

3. On Windows, double-click **`start.bat`**. You can also launch from the terminal.

   ```powershell
   python launch.py
   ```

4. Keep the terminal open. If the browser doesn't open automatically, visit the address printed in the terminal, usually [http://127.0.0.1:8790](http://127.0.0.1:8790).
5. Check the **Ollama** indicator in the top bar. Open **Model library → Installed** to see your models.

Prefer a different model? Choose **Model library → Add by tag** to download it, or use **Command** to copy its `ollama pull` command. Pick the worker in the prompt box and configure the manager under **AI team**.

## Build a sticky notes app

Open **Projects → New project**, name it `StickyNotes`, and choose **Build** in the prompt box. Try this as your first task.

> Build a sticky notes app using only index.html, styles.css, and app.js at the project root. Let me create, edit, search, and delete notes. Give me ten seconds to undo a deletion. Save notes in localStorage. Use plain JavaScript without modules or external dependencies.

Watch the team work, then expand **View activity** to see which steps ran. Select **Review changes**, inspect the diff, then choose **Apply changes**. The **Files** tab shows what landed on disk.

Open **Preview** and try deleting a note while a search filter is active. Does Undo bring it back in the right place? If it doesn't, switch to **Debug** and describe what happened.

> [!TIP]
> **Chat** gives you an answer. **Build** and **Debug** propose file changes. Use **Shift + Enter** for a new line and **Enter** to send.

The built-in preview works best with a root `index.html` and local CSS and JavaScript. Preview storage is temporary. Check persistence in a regular browser. For a trusted framework app, start its development server separately and choose **Connect local dev server**.

## Choose a mode

| Mode | When to use it |
| --- | --- |
| **Chat** | Ask the worker a question or talk through a design decision. |
| **Plan** | Get a breakdown of the work and acceptance criteria from the manager. |
| **Build** | Create files or add a focused feature to an existing project. |
| **Debug** | Describe a failure and review a proposed fix. |
| **Review** | Inspect selected source files for bugs and missing checks without changing them. |

## Meet the team

The seven roles run **sequentially**. The default setup uses DeepSeek R1 7B for the manager and shares Qwen3 8B across the six specialists. You can assign different models per role without changing the code.

| Role | Responsibility |
| --- | --- |
| Manager | Plans the task and gives a final recommendation after review. |
| Architect | Defines which files change and how the parts fit together. |
| Frontend | Leads interface work, including layout and interactions. |
| Backend | Leads other implementation work, including application logic and APIs. |
| Database | Advises on schemas, queries, and persistence when relevant. |
| QA | Proposes test cases and acceptance criteria. |
| Reviewer | Examines the proposed files and check results for gaps. |

For each build, Ridgeline chooses a Frontend or Backend lead and asks relevant specialists for input. The lead produces one set of changes. If validation fails, Ridgeline can pass the error back for up to three repair attempts.

Ridgeline selects up to **12 source files** for context and accepts up to **6 changed files** per proposal. Larger projects work best one feature at a time. Start with note creation and editing, for example, then add search and undo in a second pass.

## How much context should I use?

**16K** is a good starting point for Qwen3 8B on the laptop used during development. These measurements came from a GTX 1650 laptop with 4 GB of VRAM and 16 GB of RAM. DeepSeek R1 7B stayed loaded on the CPU at 2K context.

| Qwen3 8B context | Total Qwen memory | GPU portion | Generation speed |
| --- | ---: | ---: | ---: |
| 8K | 6.15 GiB | 2.20 GiB | 7.60 tokens/s |
| 16K | 7.30 GiB | 2.04 GiB | 6.95 tokens/s |
| 32K | 9.62 GiB | 2.13 GiB | 5.53 tokens/s |

These are short-prompt measurements. They exclude model loading and long-file processing. The GPU portion is already included in total Qwen memory. The manager's memory is separate.

Use **More → Benchmarks** to compare settings on your own hardware. If memory is tight, try 8K or enable **Settings → Release each model after use**. Releasing models saves memory but can add loading time between steps.

## Working with existing code

- **Import** copies supported UTF-8 files into a new project. Your original folder stays untouched. Import up to 500 files totaling less than 10 MB.
- **Git** initializes a repository for new projects when installed. You can inspect status, diff statistics, and recent commits. You control commits and pushes.
- **History** stores checkpoints of supported text files. Restoring a checkpoint can remove files added later. Use Git or a full backup for anything you need to keep.
- **Memory** stores project-specific or global notes. Search uses keywords by default, with optional retrieval through a local embedding model.
- **Attachments** let you add text files or images to a prompt. Images require a vision-capable model.
- **ZIP export** includes supported source files. It skips Git history, hidden files, dependencies, binary assets, and files larger than 200 KB.

## Local data and privacy

With downloaded local models, you can work offline without an API key. Downloading models and refreshing the public Ollama catalog require internet access.

Ridgeline connects to Ollama at `127.0.0.1:11434` and serves the interface on the loopback address. It's designed for one person on one computer. Keep the server off public networks.

| Default path | Contents |
| --- | --- |
| `data/projects/` | Project folders and files |
| `data/workspace.db` | Chats, settings, activity, memory, and checkpoints |
| `data/backups/` | Workspace backups |

The local database is unencrypted. The included `.gitignore` excludes `data/`. Keep this folder out of cloud sync if you want it to stay on the device. Press **Ctrl + C** in the terminal to stop Ridgeline before backing up the whole directory. Set `RIDGELINE_HOME` before launch to choose a different data folder.

## Tests

Run the offline checks from the repository root.

```powershell
python test_studio.py
```

The eight checks use a temporary workspace and simulated Ollama responses. Install Node.js to include the home-screen rendering check and enable JavaScript syntax checks on generated files.

To run tests in a generated Python project, install Docker Desktop and pull the test image once.

```powershell
docker pull python:3.12-slim
```

Enable **Run Python tests during builds in Docker** in Settings for Python `unittest` projects. Leave it off for the sticky notes example. Commands run in disposable containers with networking disabled and a read-only copy of the source. Review generated code before running it.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| `ollama serve` says port 11434 is in use | Run `ollama list`. If it lists your models, launch Ridgeline directly. It reuses the running service. |
| Ollama shows offline | Open Ollama, click the status indicator, and select **Refresh**. |
| The model answers with code but no files appear | Open a project, select **Build**, then review and apply the proposal. |
| A generation ends early | Ask for fewer changes or increase the worker context if memory allows. |
| The home screen is blank after an update | Replace the complete `web/` folder, restart Ridgeline, and press **Ctrl + Shift + R**. |
| The preview is empty | Apply the changes and check that `index.html` is at the project root. |

## A quick tour of the code

| File | What lives here |
| --- | --- |
| [launch.py](launch.py) | Ollama startup and browser launch |
| [server.py](server.py) | Local API, task queue, model calls, and team coordination |
| [workspace.py](workspace.py) | File selection, edit validation, and generated-code checks |
| [services.py](services.py) | Hardware readings, model catalog, Git, and Docker integration |
| [web/](web/) | Browser interface, pixel art, and project preview |

Ridgeline bundles [Inter](Inter-OFL.txt) and [Lucide](Lucide-LICENSE.txt). Model weights are downloaded separately through Ollama.
