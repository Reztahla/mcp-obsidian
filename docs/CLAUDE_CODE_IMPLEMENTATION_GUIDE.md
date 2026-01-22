# Obsidian MCP Server - Claude Code Implementation Guide

A comprehensive step-by-step guide for integrating the Obsidian MCP server with Claude Code CLI.

## Table of Contents

1. [Overview](#1-overview)
2. [Prerequisites](#2-prerequisites)
3. [Installation Methods](#3-installation-methods)
4. [Configuration](#4-configuration)
5. [Available Tools Reference](#5-available-tools-reference)
6. [Usage Examples](#6-usage-examples)
7. [Security Model](#7-security-model)
8. [Troubleshooting](#8-troubleshooting)
9. [Advanced Configuration](#9-advanced-configuration)
10. [Development & Customization](#10-development--customization)

---

## 1. Overview

### What is MCP?

The Model Context Protocol (MCP) is an open protocol that enables AI assistants like Claude to securely interact with external tools and data sources. MCP servers expose capabilities that Claude can use to perform actions on your behalf.

### What does this server do?

The Obsidian MCP server allows Claude Code to:

- **Read** notes from your Obsidian vault (or any markdown directory)
- **Search** for notes by filename or content
- **Create** new notes with automatic directory creation
- **Update** existing notes
- **Append** content to notes (great for journals/logs)
- **Delete** notes from the vault

### Architecture

```
┌─────────────────┐     stdio      ┌──────────────────┐     filesystem    ┌─────────────────┐
│   Claude Code   │◄──────────────►│  MCP Server      │◄─────────────────►│  Obsidian Vault │
│   (CLI Client)  │    JSON-RPC    │  (mcp-obsidian)  │    read/write     │  (Markdown dir) │
└─────────────────┘                └──────────────────┘                   └─────────────────┘
```

---

## 2. Prerequisites

### Required Software

| Software | Minimum Version | Check Command |
|----------|-----------------|---------------|
| Node.js | v18.0.0+ | `node --version` |
| npm | v8.0.0+ | `npm --version` |
| Claude Code CLI | Latest | `claude --version` |

### System Requirements

- **Operating System**: macOS, Linux, or Windows (with WSL recommended)
- **Disk Space**: ~50MB for dependencies
- **Network**: Internet access for initial npm package download

### Install Node.js (if not installed)

**macOS (using Homebrew):**
```bash
brew install node
```

**Ubuntu/Debian:**
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

**Windows:**
Download from https://nodejs.org/ or use:
```powershell
winget install OpenJS.NodeJS.LTS
```

---

## 3. Installation Methods

### Method A: NPX (Recommended - No Installation Required)

The simplest approach - npx downloads and runs the package automatically:

```bash
# Test that it works
npx -y mcp-obsidian ~/Documents/ObsidianVault
```

This method is used in the configuration files and requires no manual installation.

### Method B: Global Installation

Install the package globally for faster startup:

```bash
# Install globally
npm install -g mcp-obsidian

# Verify installation
which mcp-obsidian
mcp-obsidian --help
```

### Method C: Local Development Installation

For development or customization:

```bash
# Clone the repository
git clone https://github.com/Reztahla/mcp-obsidian.git
cd mcp-obsidian

# Install dependencies
npm install

# Build the TypeScript source
npm run build

# Test locally
node dist/index.js ~/Documents/ObsidianVault
```

---

## 4. Configuration

### Step 4.1: Locate Your Obsidian Vault

Find the path to your Obsidian vault:

```bash
# Common locations
~/Documents/ObsidianVault
~/Obsidian
~/Notes
~/.obsidian-vault

# List your home directory to find it
ls -la ~/Documents | grep -i obsidian
ls -la ~/ | grep -i obsidian
```

### Step 4.2: Choose Configuration Level

Claude Code supports two configuration levels:

| Level | File Location | Scope |
|-------|---------------|-------|
| Project | `.mcp.json` in project root | Current project only |
| User | `~/.claude/settings.json` | All Claude Code sessions |

### Step 4.3: Project-Level Configuration

Create `.mcp.json` in your project root:

```bash
# Navigate to your project
cd /path/to/your/project

# Create the configuration file
cat > .mcp.json << 'EOF'
{
  "mcpServers": {
    "obsidian": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian", "/absolute/path/to/your/vault"]
    }
  }
}
EOF
```

**Example with real path:**
```json
{
  "mcpServers": {
    "obsidian": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian", "/Users/john/Documents/ObsidianVault"]
    }
  }
}
```

### Step 4.4: User-Level Configuration

For system-wide access across all projects:

```bash
# Create Claude config directory if it doesn't exist
mkdir -p ~/.claude

# Create or edit settings.json
cat > ~/.claude/settings.json << 'EOF'
{
  "mcpServers": {
    "obsidian": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian", "~/Documents/ObsidianVault"]
    }
  }
}
EOF
```

**Note:** User-level config supports `~` for home directory expansion.

### Step 4.5: Using Global Installation

If you installed globally (Method B), use the direct command:

```json
{
  "mcpServers": {
    "obsidian": {
      "command": "mcp-obsidian",
      "args": ["/path/to/your/vault"]
    }
  }
}
```

### Step 4.6: Using Local Development Build

For local development:

```json
{
  "mcpServers": {
    "obsidian": {
      "command": "node",
      "args": ["/path/to/mcp-obsidian/dist/index.js", "/path/to/vault"]
    }
  }
}
```

### Step 4.7: Verify Configuration

Restart Claude Code and verify the MCP server is connected:

```bash
# Start Claude Code
claude

# In the Claude Code session, ask:
# "What MCP tools do you have available?"
# or
# "List my Obsidian notes"
```

---

## 5. Available Tools Reference

### 5.1 Read Operations

#### `read_notes`
Read the contents of one or more notes.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| paths | string[] | Yes | Array of note paths relative to vault root |

**Example Usage:**
```
"Read the notes at 'Daily/2024-01-15.md' and 'Projects/website-redesign.md'"
```

**Response Format:**
```
Daily/2024-01-15.md:
# Daily Note - January 15, 2024
Today's tasks...

---

Projects/website-redesign.md:
# Website Redesign Project
Status: In Progress...
```

---

#### `search_notes`
Search for notes by filename.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| query | string | Yes | Search query (case-insensitive, supports regex) |

**Example Usage:**
```
"Search for notes with 'meeting' in the filename"
"Find all notes matching the pattern 'Daily/2024-01-*'"
```

**Response Format:**
```
/Daily/2024-01-15.md
/Meetings/team-meeting-jan.md
/Projects/meeting-notes.md
```

---

#### `search_content`
Search for text within note contents.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| query | string | Yes | Text or regex pattern to search for |
| caseSensitive | boolean | No | Whether search is case-sensitive (default: false) |

**Example Usage:**
```
"Search my notes for any mention of 'TODO'"
"Find all notes containing 'project deadline' (case sensitive)"
```

**Response Format:**
```
/Projects/website.md:
  15: - TODO: Update homepage design
  42: - TODO: Fix mobile responsiveness

/Daily/2024-01-15.md:
  8: TODO: Review pull requests
```

---

#### `list_notes`
List all notes in the vault or a specific directory.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| directory | string | No | Directory to list (default: vault root) |
| recursive | boolean | No | List recursively (default: true) |

**Example Usage:**
```
"List all notes in my vault"
"Show me all notes in the 'Projects' folder"
"List only top-level notes (non-recursive)"
```

**Response Format:**
```
Found 42 notes:
/Daily/2024-01-15.md
/Daily/2024-01-14.md
/Projects/website-redesign.md
/Projects/mobile-app.md
...
```

---

### 5.2 Write Operations

#### `create_note`
Create a new note with specified content.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| path | string | Yes | Path for the new note (relative to vault root) |
| content | string | Yes | Content of the new note |

**Features:**
- Automatically adds `.md` extension if not provided
- Creates parent directories if they don't exist
- Fails if note already exists (prevents accidental overwrite)

**Example Usage:**
```
"Create a new note called 'Projects/new-feature.md' with a project template"
"Make a new daily note for today"
```

---

#### `update_note`
Replace the entire contents of an existing note.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| path | string | Yes | Path to the note to update |
| content | string | Yes | New content (replaces existing) |

**Example Usage:**
```
"Update 'Projects/website.md' with the revised project plan"
"Replace the content of my todo list"
```

---

#### `append_note`
Add content to the end of an existing note.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| path | string | Yes | Path to the note |
| content | string | Yes | Content to append |

**Example Usage:**
```
"Append today's meeting notes to 'Meetings/weekly-standup.md'"
"Add a new task to my todo list"
"Log this entry to my journal"
```

---

#### `delete_note`
Permanently delete a note from the vault.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| path | string | Yes | Path to the note to delete |

**Warning:** This action cannot be undone. The note is permanently removed.

**Example Usage:**
```
"Delete the note at 'Archive/old-project.md'"
```

---

## 6. Usage Examples

### 6.1 Daily Workflow Examples

**Morning Review:**
```
"Read my daily note from yesterday and today's calendar note"
```

**Quick Capture:**
```
"Append this idea to my 'Ideas/inbox.md' note:
- New feature concept: AI-powered search for the app"
```

**Task Management:**
```
"Search all my notes for 'TODO' items"
```

**Project Updates:**
```
"Create a new note 'Projects/Q1-2024-planning.md' with the following content:
# Q1 2024 Planning
## Goals
- Launch new feature
- Improve performance by 20%
## Timeline
..."
```

### 6.2 Research & Knowledge Management

**Find Related Notes:**
```
"Search my notes for anything mentioning 'machine learning'"
```

**Create Summary Note:**
```
"Read all notes in 'Research/papers/' and create a summary note"
```

**Link Discovery:**
```
"Find all notes that reference 'Project Alpha'"
```

### 6.3 Journaling & Logging

**Daily Journal Entry:**
```
"Create today's daily note with the standard template"
```

**Append to Journal:**
```
"Append to my journal: Had a productive meeting about the new initiative"
```

**Weekly Review:**
```
"Read all daily notes from this week"
```

### 6.4 Complex Workflows

**Project Documentation:**
```
"Read the project requirements note, then create a technical spec document based on it"
```

**Meeting Notes Pipeline:**
```
1. "Create a new meeting note for today's standup"
2. [After meeting] "Append the action items to the meeting note"
3. "Search for all notes with 'action item' and list them"
```

---

## 7. Security Model

### 7.1 Path Sandboxing

All file operations are restricted to the specified vault directory:

```
Vault Directory: /Users/john/Documents/ObsidianVault
                          │
                          ├── ✅ Allowed: /Users/john/Documents/ObsidianVault/notes/
                          ├── ✅ Allowed: /Users/john/Documents/ObsidianVault/projects/
                          ├── ❌ Blocked: /Users/john/Documents/
                          └── ❌ Blocked: /Users/john/.ssh/
```

### 7.2 Security Features

| Feature | Protection |
|---------|------------|
| Path Traversal Prevention | Blocks `../` sequences and absolute paths outside vault |
| Hidden File Protection | Blocks access to files/directories starting with `.` |
| Symlink Validation | Resolves symlinks and validates target is within vault |
| Input Validation | All inputs validated with Zod schemas |

### 7.3 Hidden Files

The server blocks access to hidden files and directories:

```
❌ .obsidian/           (Obsidian config - blocked)
❌ .git/                (Git directory - blocked)
❌ .env                 (Environment files - blocked)
✅ notes/              (Regular directory - allowed)
✅ my-note.md          (Regular file - allowed)
```

### 7.4 Tool Annotations

Tools include MCP annotations for client-side safety:

| Tool | readOnlyHint | destructiveHint |
|------|--------------|-----------------|
| read_notes | true | - |
| search_notes | true | - |
| search_content | true | - |
| list_notes | true | - |
| create_note | false | - |
| update_note | false | - |
| append_note | false | - |
| delete_note | false | true |

---

## 8. Troubleshooting

### 8.1 Common Issues

#### "MCP server not found"

**Symptom:** Claude Code doesn't recognize Obsidian tools

**Solutions:**
1. Verify configuration file location and syntax
2. Restart Claude Code after configuration changes
3. Check that the vault path exists and is accessible

```bash
# Verify vault path exists
ls -la /path/to/your/vault

# Test MCP server directly
npx -y mcp-obsidian /path/to/your/vault
# (Should show: "MCP Obsidian Server running on stdio")
```

#### "Access denied - path outside allowed directories"

**Symptom:** Error when trying to access notes

**Solutions:**
1. Ensure note paths are relative to vault root
2. Don't use absolute paths in tool calls
3. Check that symlinks resolve within the vault

#### "Note already exists"

**Symptom:** Cannot create a note

**Solution:** Use `update_note` instead of `create_note` for existing files

#### "No matches found"

**Symptom:** Search returns no results

**Solutions:**
1. Verify notes exist in the vault
2. Check for typos in search query
3. Try a broader search term
4. Use `list_notes` to see what's available

### 8.2 Debug Mode

Enable verbose logging:

```bash
# Run server with debug output
DEBUG=* npx -y mcp-obsidian /path/to/vault
```

### 8.3 Configuration Validation

Validate your JSON configuration:

```bash
# Check JSON syntax
cat .mcp.json | python3 -m json.tool

# Or use jq
cat .mcp.json | jq .
```

### 8.4 Permission Issues

```bash
# Check vault permissions
ls -la /path/to/vault

# Fix permissions if needed (macOS/Linux)
chmod -R u+rw /path/to/vault
```

---

## 9. Advanced Configuration

### 9.1 Multiple Vaults

Configure multiple Obsidian vaults:

```json
{
  "mcpServers": {
    "obsidian-personal": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian", "~/Documents/PersonalVault"]
    },
    "obsidian-work": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian", "~/Documents/WorkVault"]
    }
  }
}
```

### 9.2 Environment Variables

Use environment variables for dynamic paths:

```json
{
  "mcpServers": {
    "obsidian": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian"],
      "env": {
        "VAULT_PATH": "${HOME}/Documents/ObsidianVault"
      }
    }
  }
}
```

### 9.3 Docker Deployment

Run the MCP server in Docker:

```dockerfile
FROM node:18-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist/ ./dist/
ENTRYPOINT ["node", "dist/index.js"]
```

```bash
# Build and run
docker build -t mcp-obsidian .
docker run -v ~/Documents/ObsidianVault:/vault mcp-obsidian /vault
```

### 9.4 Combining with Other MCP Servers

```json
{
  "mcpServers": {
    "obsidian": {
      "command": "npx",
      "args": ["-y", "mcp-obsidian", "~/Documents/ObsidianVault"]
    },
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@anthropic/mcp-filesystem", "~/Projects"]
    },
    "github": {
      "command": "npx",
      "args": ["-y", "@anthropic/mcp-github"]
    }
  }
}
```

---

## 10. Development & Customization

### 10.1 Project Structure

```
mcp-obsidian/
├── index.ts              # Main server implementation
├── package.json          # Project configuration
├── tsconfig.json         # TypeScript configuration
├── dist/                 # Compiled JavaScript output
│   └── index.js
├── docs/                 # Documentation
│   └── CLAUDE_CODE_IMPLEMENTATION_GUIDE.md
├── mcp.json.example      # Example configuration
└── README.md             # Quick start guide
```

### 10.2 Adding New Tools

To add a new tool, follow this pattern in `index.ts`:

**1. Define the schema:**
```typescript
const MyNewToolArgsSchema = z.object({
  param1: z.string().describe("Description of param1"),
  param2: z.boolean().optional().default(false).describe("Optional param"),
})
```

**2. Register the tool:**
```typescript
// In ListToolsRequestSchema handler
{
  name: "my_new_tool",
  description: "Description of what the tool does",
  inputSchema: zodToJsonSchema(MyNewToolArgsSchema) as ToolInput,
  annotations: {
    title: "My New Tool",
    readOnlyHint: true,  // or false for write operations
  },
}
```

**3. Implement the handler:**
```typescript
// In CallToolRequestSchema handler
case "my_new_tool": {
  const parsed = MyNewToolArgsSchema.safeParse(args)
  if (!parsed.success) {
    throw new Error(`Invalid arguments: ${parsed.error}`)
  }

  // Implementation logic here
  const result = await doSomething(parsed.data.param1)

  return {
    content: [{ type: "text", text: result }],
  }
}
```

### 10.3 Building & Testing

```bash
# Install dependencies
npm install

# Build TypeScript
npm run build

# Watch for changes during development
npm run watch

# Test manually
node dist/index.js /path/to/test/vault
```

### 10.4 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run the build to ensure it compiles
5. Submit a pull request

---

## Quick Reference Card

### Configuration Files

| Location | Scope |
|----------|-------|
| `.mcp.json` | Project-level |
| `~/.claude/settings.json` | User-level |

### Tool Quick Reference

| Tool | Purpose | Read/Write |
|------|---------|------------|
| `read_notes` | Read note contents | Read |
| `search_notes` | Find by filename | Read |
| `search_content` | Find by content | Read |
| `list_notes` | List vault contents | Read |
| `create_note` | Create new note | Write |
| `update_note` | Replace note content | Write |
| `append_note` | Add to note | Write |
| `delete_note` | Remove note | Write (Destructive) |

### Common Prompts

```
"List all my notes"
"Search for notes about [topic]"
"Find all notes containing 'TODO'"
"Read [note-path]"
"Create a new note called [path] with [content]"
"Append [content] to [note-path]"
"Update [note-path] with [new-content]"
"Delete [note-path]"
```

---

## Support & Resources

- **Repository:** https://github.com/Reztahla/mcp-obsidian
- **Issues:** https://github.com/Reztahla/mcp-obsidian/issues
- **MCP Documentation:** https://modelcontextprotocol.io
- **Claude Code Documentation:** https://docs.anthropic.com/claude-code

---

*Last updated: January 2026 | Version 1.1.0*
