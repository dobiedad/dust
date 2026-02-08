/**
 * Human-friendly formatters for Codex tool invocations.
 *
 * Each formatter transforms a tool's input arguments into readable output lines.
 * Unknown tools fall back to JSON rendering.
 */

export type FormatterResult = string[]

type ToolFormatter = (input: Record<string, unknown>) => FormatterResult

const DIVIDER = '────────────────────────────────'

function formatCommandExecution(
  input: Record<string, unknown>
): FormatterResult {
  const command = input.command as string | undefined
  const others = getUnrecognizedArgs(input, ['command'])

  const lines: string[] = []
  lines.push('🔧 Command: Run command')
  if (command !== undefined) {
    lines.push(`$ ${command}`)
  }
  appendOtherArgs(lines, others)
  return lines
}

function formatShell(input: Record<string, unknown>): FormatterResult {
  const command = input.command as string | undefined
  const others = getUnrecognizedArgs(input, ['command'])

  const lines: string[] = []
  lines.push('🔧 Shell: Run command')
  if (command !== undefined) {
    lines.push(`$ ${command}`)
  }
  appendOtherArgs(lines, others)
  return lines
}

function formatWriteFile(input: Record<string, unknown>): FormatterResult {
  const filePath = input.path as string | undefined
  const content = input.content as string | undefined
  const others = getUnrecognizedArgs(input, ['path', 'content'])

  const lines: string[] = []
  lines.push(`🔧 WriteFile: ${filePath ?? '(unknown)'}`)
  lines.push(DIVIDER)
  if (content !== undefined) {
    for (const line of content.split('\n')) {
      lines.push(line)
    }
  }
  lines.push(DIVIDER)
  appendOtherArgs(lines, others)
  return lines
}

function formatReadFile(input: Record<string, unknown>): FormatterResult {
  const filePath = input.path as string | undefined
  const others = getUnrecognizedArgs(input, ['path'])

  const lines: string[] = []
  lines.push(`🔧 ReadFile: ${filePath ?? '(unknown)'}`)
  appendOtherArgs(lines, others)
  return lines
}

function formatFallback(
  name: string,
  input: Record<string, unknown>
): FormatterResult {
  const lines: string[] = []
  lines.push(`🔧 Tool: ${name}`)
  lines.push(`Input: ${JSON.stringify(input, null, 2)}`)
  return lines
}

const formatters: Record<string, ToolFormatter> = {
  command_execution: formatCommandExecution,
  shell: formatShell,
  write_file: formatWriteFile,
  read_file: formatReadFile,
}

/**
 * Format a tool invocation for human-readable output.
 * Returns an array of lines to display.
 */
export function formatToolUse(
  name: string,
  input: Record<string, unknown>
): FormatterResult {
  const formatter = formatters[name]
  if (formatter) {
    return formatter(input)
  }
  return formatFallback(name, input)
}

function getUnrecognizedArgs(
  input: Record<string, unknown>,
  knownKeys: string[]
): Record<string, unknown> {
  const others: Record<string, unknown> = {}
  for (const key of Object.keys(input)) {
    if (!knownKeys.includes(key)) {
      others[key] = input[key]
    }
  }
  return others
}

function appendOtherArgs(
  lines: string[],
  others: Record<string, unknown>
): void {
  if (Object.keys(others).length > 0) {
    lines.push('')
    lines.push(`(Other arguments: ${JSON.stringify(others)})`)
  }
}
