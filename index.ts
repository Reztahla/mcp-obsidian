#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js"
import fs from "fs/promises"
import path from "path"
import os from "os"
import * as fsSync from "fs"
import { z } from "zod"
import { zodToJsonSchema } from "zod-to-json-schema"

// Maximum number of search results to return
const SEARCH_LIMIT = 200

// Command line argument parsing
const args = process.argv.slice(2)
if (args.length === 0) {
  console.error("Usage: mcp-obsidian <vault-directory>")
  process.exit(1)
}

// Normalize all paths consistently
function normalizePath(p: string): string {
  return path.normalize(p)
}

function expandHome(filepath: string): string {
  if (filepath.startsWith("~/") || filepath === "~") {
    return path.join(os.homedir(), filepath.slice(1))
  }
  return filepath
}

// Store allowed directories in normalized form
const initialDir   = normalizePath(path.resolve(expandHome(args[0])));
const canonicalDir = normalizePath(fsSync.realpathSync(initialDir));

const vaultDirectories =
  initialDir === canonicalDir
    ? [initialDir]                 // no symlink → single entry
    : [initialDir, canonicalDir];

// Validate that all directories exist and are accessible
await Promise.all(
  args.map(async (dir) => {
    try {
      const stats = await fs.stat(dir)
      if (!stats.isDirectory()) {
        console.error(`Error: ${dir} is not a directory`)
        process.exit(1)
      }
    } catch (error) {
      console.error(`Error accessing directory ${dir}:`, error)
      process.exit(1)
    }
  })
)

// Security utilities
async function validatePath(requestedPath: string): Promise<string> {
  // Ignore hidden files/directories starting with "."
  const pathParts = requestedPath.split(path.sep)
  if (pathParts.some((part) => part.startsWith("."))) {
    throw new Error("Access denied - hidden files/directories not allowed")
  }

  const expandedPath = expandHome(requestedPath)
  const absolute = path.isAbsolute(expandedPath)
    ? path.resolve(expandedPath)
    : path.resolve(process.cwd(), expandedPath)

  const normalizedRequested = normalizePath(absolute)

  // Check if path is within allowed directories
  const isAllowed = vaultDirectories.some((dir) =>
    normalizedRequested.startsWith(dir)
  )
  if (!isAllowed) {
    throw new Error(
      `Access denied - path outside allowed directories: ${absolute} not in ${vaultDirectories.join(
        ", "
      )}`
    )
  }

  // Handle symlinks by checking their real path
  try {
    const realPath = await fs.realpath(absolute)
    const normalizedReal = normalizePath(realPath)
    const isRealPathAllowed = vaultDirectories.some((dir) =>
      normalizedReal.startsWith(dir)
    )
    if (!isRealPathAllowed) {
      throw new Error(
        "Access denied - symlink target outside allowed directories"
      )
    }
    return realPath
  } catch (error) {
    // For new files that don't exist yet, verify parent directory
    const parentDir = path.dirname(absolute)
    try {
      const realParentPath = await fs.realpath(parentDir)
      const normalizedParent = normalizePath(realParentPath)
      const isParentAllowed = vaultDirectories.some((dir) =>
        normalizedParent.startsWith(dir)
      )
      if (!isParentAllowed) {
        throw new Error(
          "Access denied - parent directory outside allowed directories"
        )
      }
      return absolute
    } catch {
      throw new Error(`Parent directory does not exist: ${parentDir}`)
    }
  }
}

// Schema definitions
const ReadNotesArgsSchema = z.object({
  paths: z.array(z.string()).describe("Array of note paths relative to vault root"),
})

const SearchNotesArgsSchema = z.object({
  query: z.string().describe("Search query (case-insensitive, supports regex)"),
})

const SearchContentArgsSchema = z.object({
  query: z.string().describe("Text or regex pattern to search for within note contents"),
  caseSensitive: z.boolean().optional().default(false).describe("Whether the search should be case-sensitive"),
})

const CreateNoteArgsSchema = z.object({
  path: z.string().describe("Path for the new note (relative to vault root, should end with .md)"),
  content: z.string().describe("Content of the new note"),
})

const UpdateNoteArgsSchema = z.object({
  path: z.string().describe("Path to the note to update (relative to vault root)"),
  content: z.string().describe("New content for the note (replaces existing content)"),
})

const DeleteNoteArgsSchema = z.object({
  path: z.string().describe("Path to the note to delete (relative to vault root)"),
})

const AppendNoteArgsSchema = z.object({
  path: z.string().describe("Path to the note (relative to vault root)"),
  content: z.string().describe("Content to append to the note"),
})

const ListNotesArgsSchema = z.object({
  directory: z.string().optional().default("").describe("Directory to list notes from (relative to vault root, empty for root)"),
  recursive: z.boolean().optional().default(true).describe("Whether to list notes recursively"),
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ToolInput = any

// Server setup
const server = new Server(
  {
    name: "mcp-obsidian",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
)

/**
 * Search for notes in the allowed directories that match the query.
 * @param query - The query to search for.
 * @returns An array of relative paths to the notes (from root) that match the query.
 */
async function searchNotes(query: string): Promise<string[]> {
  const results: string[] = []

  async function search(basePath: string, currentPath: string) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true })

    for (const entry of entries) {
      const fullPath = path.join(currentPath, entry.name)

      try {
        // Validate each path before processing
        await validatePath(fullPath)

        let matches = entry.name.toLowerCase().includes(query.toLowerCase())
        try {
          matches =
            matches ||
            new RegExp(query.replace(/[*]/g, ".*"), "i").test(entry.name)
        } catch {
          // Ignore invalid regex
        }

        if (entry.name.endsWith(".md") && matches) {
          // Turn into relative path
          results.push(fullPath.replace(basePath, ""))
        }

        if (entry.isDirectory()) {
          await search(basePath, fullPath)
        }
      } catch (error) {
        // Skip invalid paths during search
        continue
      }
    }
  }

  await Promise.all(vaultDirectories.map((dir) => search(dir, dir)))
  return results
}

/**
 * Search for content within notes.
 * @param query - The query to search for in note contents.
 * @param caseSensitive - Whether the search should be case-sensitive.
 * @returns An array of objects with path and matching lines.
 */
async function searchContent(
  query: string,
  caseSensitive: boolean = false
): Promise<Array<{ path: string; matches: string[] }>> {
  const results: Array<{ path: string; matches: string[] }> = []

  async function search(basePath: string, currentPath: string) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true })

    for (const entry of entries) {
      const fullPath = path.join(currentPath, entry.name)

      try {
        await validatePath(fullPath)

        if (entry.name.endsWith(".md")) {
          const content = await fs.readFile(fullPath, "utf-8")
          const lines = content.split("\n")
          const matchingLines: string[] = []

          let regex: RegExp
          try {
            regex = new RegExp(query, caseSensitive ? "g" : "gi")
          } catch {
            // If regex is invalid, fall back to literal string matching
            const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
            regex = new RegExp(escapedQuery, caseSensitive ? "g" : "gi")
          }

          lines.forEach((line, index) => {
            if (regex.test(line)) {
              matchingLines.push(`${index + 1}: ${line.trim()}`)
            }
          })

          if (matchingLines.length > 0) {
            results.push({
              path: fullPath.replace(basePath, ""),
              matches: matchingLines.slice(0, 10), // Limit matches per file
            })
          }
        }

        if (entry.isDirectory()) {
          await search(basePath, fullPath)
        }
      } catch {
        continue
      }
    }
  }

  await Promise.all(vaultDirectories.map((dir) => search(dir, dir)))
  return results.slice(0, SEARCH_LIMIT)
}

/**
 * List all notes in a directory.
 * @param directory - The directory to list notes from (relative to vault).
 * @param recursive - Whether to list recursively.
 * @returns An array of note paths.
 */
async function listNotes(
  directory: string = "",
  recursive: boolean = true
): Promise<string[]> {
  const results: string[] = []

  async function list(basePath: string, currentPath: string) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true })

    for (const entry of entries) {
      const fullPath = path.join(currentPath, entry.name)

      try {
        await validatePath(fullPath)

        if (entry.name.endsWith(".md")) {
          results.push(fullPath.replace(basePath, ""))
        }

        if (entry.isDirectory() && recursive) {
          await list(basePath, fullPath)
        }
      } catch {
        continue
      }
    }
  }

  const targetDir = directory
    ? path.join(vaultDirectories[0], directory)
    : vaultDirectories[0]

  await list(vaultDirectories[0], targetDir)
  return results
}

// Tool handlers
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "read_notes",
        description:
          "Read the contents of multiple notes. Each note's content is returned with its " +
          "path as a reference. Failed reads for individual notes won't stop " +
          "the entire operation. Reading too many at once may result in an error.",
        inputSchema: zodToJsonSchema(ReadNotesArgsSchema) as ToolInput,
        annotations: {
          title: "Read Notes",
          readOnlyHint: true,
        },
      },
      {
        name: "search_notes",
        description:
          "Searches for a note by its name. The search " +
          "is case-insensitive and matches partial names. " +
          "Queries can also be a valid regex. Returns paths of the notes " +
          "that match the query.",
        inputSchema: zodToJsonSchema(SearchNotesArgsSchema) as ToolInput,
        annotations: {
          title: "Search Notes",
          readOnlyHint: true,
        },
      },
      {
        name: "search_content",
        description:
          "Searches for text within the content of all notes. " +
          "Returns matching notes with line numbers and matching text snippets. " +
          "Supports regex patterns and case-sensitive search.",
        inputSchema: zodToJsonSchema(SearchContentArgsSchema) as ToolInput,
        annotations: {
          title: "Search Content",
          readOnlyHint: true,
        },
      },
      {
        name: "list_notes",
        description:
          "Lists all notes in the vault or a specific directory. " +
          "Can be recursive or limited to a single directory level.",
        inputSchema: zodToJsonSchema(ListNotesArgsSchema) as ToolInput,
        annotations: {
          title: "List Notes",
          readOnlyHint: true,
        },
      },
      {
        name: "create_note",
        description:
          "Creates a new note with the specified content. " +
          "The path should be relative to the vault root and end with .md. " +
          "Parent directories will be created if they don't exist.",
        inputSchema: zodToJsonSchema(CreateNoteArgsSchema) as ToolInput,
        annotations: {
          title: "Create Note",
          readOnlyHint: false,
        },
      },
      {
        name: "update_note",
        description:
          "Updates an existing note by replacing its entire content. " +
          "The path should be relative to the vault root.",
        inputSchema: zodToJsonSchema(UpdateNoteArgsSchema) as ToolInput,
        annotations: {
          title: "Update Note",
          readOnlyHint: false,
        },
      },
      {
        name: "append_note",
        description:
          "Appends content to an existing note. " +
          "Useful for adding to daily notes, logs, or journals.",
        inputSchema: zodToJsonSchema(AppendNoteArgsSchema) as ToolInput,
        annotations: {
          title: "Append to Note",
          readOnlyHint: false,
        },
      },
      {
        name: "delete_note",
        description:
          "Permanently deletes a note from the vault. " +
          "This action cannot be undone.",
        inputSchema: zodToJsonSchema(DeleteNoteArgsSchema) as ToolInput,
        annotations: {
          title: "Delete Note",
          readOnlyHint: false,
          destructiveHint: true,
        },
      },
    ],
  }
})

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    const { name, arguments: args } = request.params

    switch (name) {
      case "read_notes": {
        const parsed = ReadNotesArgsSchema.safeParse(args)
        if (!parsed.success) {
          throw new Error(`Invalid arguments for read_notes: ${parsed.error}`)
        }
        const results = await Promise.all(
          parsed.data.paths.map(async (filePath: string) => {
            try {
              const validPath = await validatePath(
                path.join(vaultDirectories[0], filePath)
              )
              const content = await fs.readFile(validPath, "utf-8")
              return `${filePath}:\n${content}\n`
            } catch (error) {
              const errorMessage =
                error instanceof Error ? error.message : String(error)
              return `${filePath}: Error - ${errorMessage}`
            }
          })
        )
        return {
          content: [{ type: "text", text: results.join("\n---\n") }],
        }
      }
      case "search_notes": {
        const parsed = SearchNotesArgsSchema.safeParse(args)
        if (!parsed.success) {
          throw new Error(`Invalid arguments for search_notes: ${parsed.error}`)
        }
        const results = await searchNotes(parsed.data.query)

        const limitedResults = results.slice(0, SEARCH_LIMIT)
        return {
          content: [
            {
              type: "text",
              text:
                (limitedResults.length > 0
                  ? limitedResults.join("\n")
                  : "No matches found") +
                (results.length > SEARCH_LIMIT
                  ? `\n\n... ${
                      results.length - SEARCH_LIMIT
                    } more results not shown.`
                  : ""),
            },
          ],
        }
      }

      case "search_content": {
        const parsed = SearchContentArgsSchema.safeParse(args)
        if (!parsed.success) {
          throw new Error(`Invalid arguments for search_content: ${parsed.error}`)
        }
        const results = await searchContent(
          parsed.data.query,
          parsed.data.caseSensitive
        )

        if (results.length === 0) {
          return {
            content: [{ type: "text", text: "No matches found" }],
          }
        }

        const formattedResults = results
          .map(
            (result) =>
              `${result.path}:\n${result.matches.map((m) => `  ${m}`).join("\n")}`
          )
          .join("\n\n")

        return {
          content: [
            {
              type: "text",
              text:
                formattedResults +
                (results.length >= SEARCH_LIMIT
                  ? `\n\n... Results limited to ${SEARCH_LIMIT} files.`
                  : ""),
            },
          ],
        }
      }

      case "list_notes": {
        const parsed = ListNotesArgsSchema.safeParse(args)
        if (!parsed.success) {
          throw new Error(`Invalid arguments for list_notes: ${parsed.error}`)
        }
        const results = await listNotes(
          parsed.data.directory,
          parsed.data.recursive
        )

        return {
          content: [
            {
              type: "text",
              text:
                results.length > 0
                  ? `Found ${results.length} notes:\n${results.join("\n")}`
                  : "No notes found",
            },
          ],
        }
      }

      case "create_note": {
        const parsed = CreateNoteArgsSchema.safeParse(args)
        if (!parsed.success) {
          throw new Error(`Invalid arguments for create_note: ${parsed.error}`)
        }

        const notePath = parsed.data.path.endsWith(".md")
          ? parsed.data.path
          : `${parsed.data.path}.md`

        const fullPath = path.join(vaultDirectories[0], notePath)
        const validPath = await validatePath(fullPath)

        // Check if file already exists
        try {
          await fs.access(validPath)
          throw new Error(`Note already exists at ${notePath}`)
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
            throw error
          }
        }

        // Create parent directories if they don't exist
        const parentDir = path.dirname(validPath)
        await fs.mkdir(parentDir, { recursive: true })

        await fs.writeFile(validPath, parsed.data.content, "utf-8")

        return {
          content: [{ type: "text", text: `Successfully created note: ${notePath}` }],
        }
      }

      case "update_note": {
        const parsed = UpdateNoteArgsSchema.safeParse(args)
        if (!parsed.success) {
          throw new Error(`Invalid arguments for update_note: ${parsed.error}`)
        }

        const fullPath = path.join(vaultDirectories[0], parsed.data.path)
        const validPath = await validatePath(fullPath)

        // Verify file exists
        await fs.access(validPath)

        await fs.writeFile(validPath, parsed.data.content, "utf-8")

        return {
          content: [
            { type: "text", text: `Successfully updated note: ${parsed.data.path}` },
          ],
        }
      }

      case "append_note": {
        const parsed = AppendNoteArgsSchema.safeParse(args)
        if (!parsed.success) {
          throw new Error(`Invalid arguments for append_note: ${parsed.error}`)
        }

        const fullPath = path.join(vaultDirectories[0], parsed.data.path)
        const validPath = await validatePath(fullPath)

        // Verify file exists
        await fs.access(validPath)

        await fs.appendFile(validPath, parsed.data.content, "utf-8")

        return {
          content: [
            { type: "text", text: `Successfully appended to note: ${parsed.data.path}` },
          ],
        }
      }

      case "delete_note": {
        const parsed = DeleteNoteArgsSchema.safeParse(args)
        if (!parsed.success) {
          throw new Error(`Invalid arguments for delete_note: ${parsed.error}`)
        }

        const fullPath = path.join(vaultDirectories[0], parsed.data.path)
        const validPath = await validatePath(fullPath)

        // Verify file exists
        await fs.access(validPath)

        await fs.unlink(validPath)

        return {
          content: [
            { type: "text", text: `Successfully deleted note: ${parsed.data.path}` },
          ],
        }
      }

      default:
        throw new Error(`Unknown tool: ${name}`)
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    return {
      content: [{ type: "text", text: `Error: ${errorMessage}` }],
      isError: true,
    }
  }
})

// Start server
async function runServer() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error("MCP Obsidian Server running on stdio")
  console.error("Allowed directories:", vaultDirectories)
}

runServer().catch((error) => {
  console.error("Fatal error running server:", error)
  process.exit(1)
})
