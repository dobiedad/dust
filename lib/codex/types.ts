export type RawEvent = Record<string, unknown>

export type TextDeltaEvent = { type: 'text_delta'; text: string }
export type ToolUseEvent = {
  type: 'tool_use'
  id: string
  name: string
  input: Record<string, unknown>
}
export type ToolResultEvent = {
  type: 'tool_result'
  toolUseId: string
  content: string
}
export type TurnStartedEvent = { type: 'turn_started' }
export type TurnCompletedEvent = { type: 'turn_completed' }
export type ErrorEvent = { type: 'error'; message: string }
export type ResultEvent = {
  type: 'result'
  subtype: 'success' | 'error'
  result?: string
  error?: string
}

export type CodexEvent =
  | TextDeltaEvent
  | ToolUseEvent
  | ToolResultEvent
  | TurnStartedEvent
  | TurnCompletedEvent
  | ErrorEvent
  | ResultEvent

export type WriteOp = { op: 'write'; text: string }
export type LineOp = { op: 'line'; text: string }
export type OutputOp = WriteOp | LineOp

export interface OutputSink {
  write(text: string): void
  line(text: string): void
}

export interface SpawnOptions {
  cwd?: string
  model?: string
  dangerouslyBypassApprovals?: boolean
  env?: Record<string, string>
}

export type RawEventCallback = (event: RawEvent) => void
