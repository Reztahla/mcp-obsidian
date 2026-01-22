# Obsidian Model Context Protocol

[![smithery badge](https://smithery.ai/badge/mcp-obsidian)](https://smithery.ai/server/mcp-obsidian)

This is a connector to allow Claude Desktop, Claude Code, VS Code, and any MCP client to read, search, and manage Markdown notes in any directory (such as an Obsidian vault).

## Features

- **Read notes** - Read single or multiple notes by path
- **Search by name** - Find notes by filename with regex support
- **Search content** - Search within note contents with regex support
- **List notes** - List all notes in the vault or specific directories
- **Create notes** - Create new notes with automatic directory creation
- **Update notes** - Replace note contents entirely
- **Append to notes** - Add content to existing notes (great for logs/journals)
- **Delete notes** - Remove notes from the vault

## Installation

Make sure `npm` is installed.

### Usage with Claude Code (CLI)

Add the MCP server to your Claude Code settings. You can configure it at the project level or user level.

**Project-level configuration** (`.mcp.json` in your project root):

```json
{
  "mcpServers": {
    "obsidian": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian", "/path/to/your/vault"]
    }
  }
}
```

**User-level configuration** (`~/.claude/settings.json`):

```json
{
  "mcpServers": {
    "obsidian": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian", "~/Documents/ObsidianVault"]
    }
  }
}
```

After configuration, restart Claude Code to activate the MCP server. You can verify the connection by asking Claude to list or search your notes.

### Installing via Smithery

To install Obsidian Model Context Protocol for Claude Desktop automatically via [Smithery](https://smithery.ai/server/mcp-obsidian):

```bash
npx -y @smithery/cli install mcp-obsidian --client claude
```

Then, restart Claude Desktop and you should see the following MCP tools listed:

![image](./images/mcp-tools.png)

### Usage with VS Code

For quick installation, use one of the one-click install buttons below:

[![Install with NPX in VS Code](https://img.shields.io/badge/VS_Code-NPM-0098FF?style=flat-square&logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=obsidian&inputs=%5B%7B%22type%22%3A%22promptString%22%2C%22id%22%3A%22vaultPath%22%2C%22description%22%3A%22Path%20to%20Obsidian%20vault%22%7D%5D&config=%7B%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22mcp-obsidian%22%2C%22%24%7Binput%3AvaultPath%7D%22%5D%7D) [![Install with NPX in VS Code Insiders](https://img.shields.io/badge/VS_Code_Insiders-NPM-24bfa5?style=flat-square&logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=obsidian&inputs=%5B%7B%22type%22%3A%22promptString%22%2C%22id%22%3A%22vaultPath%22%2C%22description%22%3A%22Path%20to%20Obsidian%20vault%22%7D%5D&config=%7B%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22mcp-obsidian%22%2C%22%24%7Binput%3AvaultPath%7D%22%5D%7D&quality=insiders)

For manual installation, add the following JSON block to your User Settings (JSON) file in VS Code. You can do this by pressing `Ctrl + Shift + P` and typing `Preferences: Open User Settings (JSON)`.

Optionally, you can add it to a file called `.vscode/mcp.json` in your workspace. This will allow you to share the configuration with others.

> Note that the `mcp` key is not needed in the `.vscode/mcp.json` file.

```json
{
  "mcp": {
    "inputs": [
      {
        "type": "promptString",
        "id": "vaultPath",
        "description": "Path to Obsidian vault"
      }
    ],
    "servers": {
      "obsidian": {
        "command": "npx",
        "args": ["-y", "mcp-obsidian", "${input:vaultPath}"]
      }
    }
  }
}
```

## Available Tools

### Read Operations

| Tool | Description |
|------|-------------|
| `read_notes` | Read the contents of one or more notes by path |
| `search_notes` | Search for notes by filename (supports regex) |
| `search_content` | Search within note contents (supports regex, case-sensitive option) |
| `list_notes` | List all notes in vault or specific directory |

### Write Operations

| Tool | Description |
|------|-------------|
| `create_note` | Create a new note (auto-creates parent directories) |
| `update_note` | Replace entire contents of an existing note |
| `append_note` | Append content to an existing note |
| `delete_note` | Permanently delete a note |

## Example Prompts

Here are some example prompts you can use with Claude:

- "List all my notes"
- "Search for notes about machine learning"
- "Find all notes containing the word 'TODO'"
- "Read my daily note from today"
- "Create a new note called 'Meeting Notes/2024-01-15' with today's meeting agenda"
- "Append a new task to my todo list"
- "Search for notes with 'project' in the filename"

## Security

- All file operations are sandboxed to the specified vault directory
- Hidden files and directories (starting with `.`) are blocked
- Symlinks are resolved and validated to prevent directory traversal
- Path validation prevents access to files outside the vault

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Watch for changes
npm run watch
```

## License

Apache 2.0
