---
name: multi-agent-cli
description: >-
  Orchestrate multi-agent collaboration across Claude Code (`claude`), OpenAI
  Codex (`codex`), DeepSeek Harness (`dsh`), and unlisted/custom agent CLIs
  (such as Nous Hermes `hermes`) from any CLI, shell (`bash`/`dsh`), or inside
  any agent. Automatically discovers CLI usage via `--help` for unlisted agents.
  Use when splitting work between an Implementer agent and an independent
  Reviewer agent, invoking peer CLIs, or running multi-agent review loops.
---

# Multi-Agent CLI Collaboration (`claude`, `codex`, `dsh` & Dynamic Agents)

Enables specialized multi-agent workflows ("各司其职") by calling `claude`
(Claude Code), `codex` (Codex CLI), `dsh` (DeepSeek Harness), or any
unlisted agent CLI (such as Nous Hermes `hermes`) non-interactively from
`bash`, `dsh`, PowerShell/WSL, or from inside each other.

---

## 1. Environment & Agent Discovery (`local` vs `WSL`)

Before invoking any agent, identify **where the caller runs** and **where the
target CLI (`claude` / `codex` / `dsh` / unlisted CLI) lives** (`local` vs `WSL`):

1. **Check local environment first**:
   - On **Linux / macOS / inside WSL**:
     ```bash
     which claude codex dsh <agent> || bash -ic "which claude; which codex; which dsh; which <agent>"
     ```
     *(Use `bash -ic` when non-interactive subshells skip `~/.bashrc`, nvm, or custom user `bin/`.)*
   - On **Windows (PowerShell)**:
     ```powershell
     Get-Command claude, codex, dsh, <agent> -ErrorAction SilentlyContinue
     ```
2. **Fall back to or probe WSL (when on Windows)**:
   - If the CLI is missing in Windows `local`—or the active workspace is a WSL
     path (`\\wsl.localhost\<distro>\...`)—probe WSL via an interactive shell:
     ```powershell
     wsl bash -ic "which claude; which codex; which dsh; which <agent>"
     ```
3. **Cross-environment path mapping (Windows -> WSL)**:
   - Strip `\\wsl.localhost\<distro>` prefix (e.g. `\\wsl.localhost\U22.04\home\dev\...`
     -> `/home/dev/...`).
   - Convert Windows drive paths (`C:\...`) to `/mnt/c/...` (or use `wslpath -u`).
   - Always `cd` into the mapped workspace path inside WSL before invoking the CLI.

---

## 2. Role Separation & Permission Modes (各司其职)

Assign clear, non-overlapping roles and enforce the minimum required permissions:

| Agent CLI | Role | Recommended Non-Interactive Invocation | Mode / Permission Flags |
| :--- | :--- | :--- | :--- |
| **`claude`** | **Reviewer / Auditor** | `claude -p --permission-mode plan < prompt.txt` | Read-only planning mode (no write) |
| **`claude`** | **Implementer / Builder** | `claude -p --dangerously-skip-permissions < prompt.txt` | Workspace write + command execution |
| **`codex`** | **Reviewer / Auditor** | `codex exec -m <model> --sandbox read-only - < prompt.txt` | Strictly sandboxed read-only |
| **`codex`** | **Implementer / Builder** | `codex exec -m <model> --full-auto - < prompt.txt` | Full workspace editing + command execution |
| **`dsh`** | **Reviewer / Auditor** | `dsh --profile headless "[READ-ONLY AUDIT] $(cat prompt.txt)"` | Headless execution with read-only instructions |
| **`dsh`** | **Implementer / Builder** | `dsh --profile headless "$(cat prompt.txt)"` | Standard headless one-shot task execution |
| **Unlisted (e.g. `hermes`)** | **Reviewer / Auditor** | `hermes chat --safe-mode --query-file prompt.txt` *(or probed)* | Safe/read-only flag or prompt-enforced audit |
| **Unlisted (e.g. `hermes`)** | **Implementer / Builder** | `hermes chat --query-file prompt.txt` *(or probed)* | One-shot execution mode with write privileges |

> **Concurrency Rule**: Never let two write-enabled agents edit the same
> working tree simultaneously. Either run **Builder -> Reviewer -> Fix**
> sequentially, or isolate parallel writers in separate `git worktree`s.

---

## 3. Autonomous Usage Discovery for Unlisted Agents (未知 Agent 动态自查机制)

When a required agent CLI is not in the pre-configured roster (for example,
`hermes`, `opencode`, `grok`, or a newly released agent tool), **do not abort or
refuse execution**. Instead, autonomously inspect the tool's help documentation
and synthesize the correct invocation pattern:

### Step 1: Query `--help` / `-h`
Probe the CLI's root help and check for subcommands:
```bash
<agent> --help 2>&1 || <agent> -h 2>&1
```
If subcommands (such as `chat`, `exec`, or `run`) appear in the help output,
probe that subcommand's help:
```bash
<agent> chat --help 2>&1 || <agent> exec --help 2>&1
```

### Step 2: Extract the 4 Key Execution Dimensions
Synthesize the command by matching standard CLI patterns:

1. **Non-Interactive / One-Shot Mode**:
   - `hermes`: uses `hermes chat -q "<query>"` or `hermes chat --query-file <file>`.
   - `dsh`: uses `dsh --profile headless "<task>"`.
   - Other agents: look for `--prompt-file`, `--query-file`, `-q <query>`, `-p <prompt>`, `--prompt`, `exec`, or stdin reading (`-` or `< file`).
2. **Model Specification**:
   - Look for `--model <id>`, `-m <id>`, or `--provider <name>`.
3. **Safety / Permission Isolation**:
   - For **Reviewer**: look for `--safe-mode` (e.g. `hermes`), `--sandbox read-only` (e.g. `codex`), `--permission-mode plan` (e.g. `claude`), or prepend `[READ-ONLY CODE REVIEW & AUDIT TASK - DO NOT MODIFY ANY FILES]` to the prompt.
   - For **Builder**: look for `--full-auto`, `--dangerously-skip-permissions`, or standard unrestricted execution.
4. **Configuration / Profile Overrides**:
   - Look for `--profile <name>`, `--config <file>`, `--settings <file>`, `--patch <file>`, or environment variables (`HERMES_CONFIG`, etc.).

### Step 3: Concrete Example: `hermes` Discovery Walkthrough
1. Run `hermes --help` -> identifies subcommand `chat: Start interactive or query chat`.
2. Run `hermes chat --help` -> discovers:
   - `-q, --query <text>`: Run single query and exit.
   - `--query-file <file>`: Read single query verbatim from file or stdin.
   - `--model <model>`: Specify model name.
   - `--safe-mode`: Enable safe/read-only mode.
3. Synthesized command:
   ```bash
   # Reviewer role
   hermes chat --model <model> --safe-mode --query-file /tmp/agent-prompt.txt

   # Builder role
   hermes chat --model <model> --query-file /tmp/agent-prompt.txt
   ```

---

## 4. Safe Prompt Passing (Avoid Shell Quoting Bugs)

Never pass multi-line prompts, backticks, parentheses, or Chinese text via
inline nested quotes across PowerShell / `bash -ic`. Always pass the prompt via
a **file** or **stdin**:

```bash
# Recommended: pipe from a prompt file
cat <<'EOF' > /tmp/agent-prompt.txt
Review this repository for security issues and edge cases.
Do NOT modify any files. Return a prioritized list (Critical/High/Medium/Low).
EOF

# Call Codex as read-only reviewer
codex exec -m <model> --sandbox read-only - < /tmp/agent-prompt.txt

# Or call Claude Code as implementer
claude -p --model <model> --dangerously-skip-permissions < /tmp/agent-prompt.txt

# Or call DeepSeek Harness (dsh)
dsh --profile headless "$(cat /tmp/agent-prompt.txt)"
```

### Using the Universal Helper Script [run-agent.sh](./scripts/run-agent.sh)
The helper script supports `claude`, `codex`, `dsh`, and any unlisted agent CLI:

```bash
# Invoke Codex reviewer
./multi-agent-cli/scripts/run-agent.sh --agent codex --mode review --model <model> --prompt-file /tmp/agent-prompt.txt

# Invoke Claude builder
./multi-agent-cli/scripts/run-agent.sh --agent claude --mode build --model <model> --prompt-file /tmp/agent-prompt.txt

# Invoke DeepSeek Harness (dsh)
./multi-agent-cli/scripts/run-agent.sh --agent dsh --mode review --prompt-file /tmp/agent-prompt.txt

# Invoke unlisted agent (e.g. hermes) with auto-discovered --help usage
./multi-agent-cli/scripts/run-agent.sh --agent hermes --mode review --model <model> --prompt-file /tmp/agent-prompt.txt
```

---

## 5. Model, Profile & Dynamic Config (`--model` / `--settings` / `--profile` / `--patch`)

- **Default-first rule (strict)**: Use the CLI's **default** model and config
  unless the user **explicitly** requests an override (`--model`,
  `--profile` / `--settings`, temporary `--base-url` / `--api-key`, or
  `--save-profile`). Do not silently switch profiles, build custom configs, or
  persist profile files without explicit user instruction.
- **When to suggest extensions**: If the default call fails (e.g.
  `model_not_found`, `400 unknown provider`, `503 auth_unavailable`,
  `409 Conflict`, or rate/quota limits) or the task clearly calls for a
  different provider, report the exact error and **hint** that the user can
  specify a `--model`, switch to a named `--profile`, or supply a temporary
  `URL + key + model`.

### Configuration per Agent:
- **`claude` (`.json`)**:
  - Auto-discovers `./.claude/settings-<name>.json` or `~/.claude/settings-<name>.json`.
  - Pass via `--settings <path>`.
- **`codex` (`.toml`)**:
  - Auto-discovers `~/.codex/<name>.config.toml` or `[profiles.<name>]`.
  - Pass via `-p <name>` (`--profile <name>`).
- **`dsh` (`.yaml` / profiles)**:
  - Select profile via `dsh --profile <name>` (default: `headless` for one-shot runs).
  - Apply custom overlays/patches via `dsh --patch <path>`.
- **Unlisted Agents (e.g. `hermes`)**:
  - Pass `--model <model>`, `--profile <name>`, or `--config <file>`.
  - Hermes reads `~/.hermes/config.yaml` or flags like `--model` / `--provider`.

- **Dynamic ephemeral / synced config (URL + temporary key + model)**:
  When the user provides an API `URL`, a temporary `API key`, and a `model` directly in chat:
  - **Sync with default settings**: Always start from the user's existing default config and override **only** `URL`, `key`, and `model`, keeping all other settings synchronized with defaults.
  - **Ephemeral by default**: Write temporary configs in `/tmp` (`chmod 600` / `700`, cleaned up on exit via `trap`), or pass `--base-url` + `--api-key` + `--model` to [run-agent.sh](./scripts/run-agent.sh). Never write temporary keys into the repository.
  - **Persist only when requested**: If the user explicitly asks to save the assembled config as a named profile, pass `--save-profile <name>`.
  - Never echo or print raw API keys in logs or final responses.

---

## 6. Collaboration Examples (Flexible Composition)

Any CLI, shell (`bash`, `dsh`, PowerShell), or agent can orchestrate others as
needed:

- **Implement -> Cross-Review -> Fix**:
  1. **Builder** (e.g. Claude Code, Codex, or dsh in `build` mode) implements changes.
  2. **Reviewer** (another agent in `review` / read-only mode, e.g. Codex, Hermes, or Claude) audits security (command injection, path traversal, symlinks), edge cases, and spec drift.
  3. **Fix & Verify**: Address findings, then **always run local build/test verification** (`npm run build`, `git status`, etc.) directly before reporting completion.
- **Inside Claude Code / Codex / dsh**:
  - Call the peer CLI in read-only `review` mode for a second opinion, or delegate an independent subtask.
- **From `dsh` / Shell / CI Scripts**:
  - Chain `run-agent.sh` stages in `dsh` or shell pipelines, capturing stdout and exiting non-zero on failure. If running from Windows against WSL-hosted CLIs, invoke `wsl bash -ic "<workdir>/multi-agent-cli/scripts/run-agent.sh ..."` with mapped paths.

---

## 7. Final Output Requirements

At the end of every multi-agent task, **explicitly report** the execution
summary in the final response:

1. **CLI & Environment**: Which CLI(s) ran (`claude` / `codex` / `dsh` / `<agent>`) and where (`local` or `WSL`).
2. **Discovery Method**: For unlisted agents, briefly note the probed non-interactive invocation pattern.
3. **Model Used**: The exact model ID passed via `--model` / `-m` (or `default` if no override was passed).
4. **Role & Outcome**: Each agent's role (`build` / `review`), key findings or modified files, and the directly verified build/test results.

Example summary table:

| Stage | CLI | Environment | Model | Role | Invocation / Flags | Result |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Implement | `claude` | `WSL` | `claude-opus-5-5` | `build` | `--dangerously-skip-permissions` | Completed Phase 1-3 |
| Audit | `hermes` | `WSL` | `hermes-3-70b` | `review` (read-only) | `--safe-mode --query-file` (auto-probed) | Found 2 Edge Cases |
| Verify | `local` | `WSL` | - | `verify` | `npm run build && npm test` | All tests pass |
