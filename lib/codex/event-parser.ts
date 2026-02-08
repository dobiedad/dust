import type { CodexEvent, RawEvent } from './types'

export function* parseRawEvent(raw: RawEvent): Generator<CodexEvent> {
  if (raw.type === 'turn.started') {
    yield { type: 'turn_started' }
  } else if (raw.type === 'turn.completed') {
    yield { type: 'turn_completed' }
  } else if (raw.type === 'turn.failed') {
    const errorMessage =
      typeof raw.error === 'string'
        ? raw.error
        : typeof raw.message === 'string'
          ? raw.message
          : 'Unknown error'
    yield { type: 'error', message: errorMessage }
  } else if (raw.type === 'error') {
    const errorMessage =
      typeof raw.message === 'string' ? raw.message : 'Unknown error'
    yield { type: 'error', message: errorMessage }
  } else if (
    raw.type === 'item.created' ||
    raw.type === 'item.started' ||
    raw.type === 'item.completed'
  ) {
    const item = raw.item as
      | {
          type?: string
          id?: string
          role?: string
          content?: Array<{
            type?: string
            text?: string
            name?: string
            input?: string | Record<string, unknown>
            output?: string
          }>
          status?: string
          call_id?: string
          name?: string
          arguments?: string
          output?: string
          text?: string
          command?: string
          aggregated_output?: string
          exit_code?: number | null
        }
      | undefined

    if (!item) return

    if (item.type === 'command_execution') {
      if (raw.type === 'item.started' || raw.type === 'item.created') {
        yield {
          type: 'tool_use',
          id: item.id ?? '',
          name: 'command_execution',
          input: { command: item.command ?? '' },
        }
      } else {
        const output = item.aggregated_output ?? ''
        const exitInfo = item.exit_code
          ? `\n[exit code: ${item.exit_code}]`
          : ''
        yield {
          type: 'tool_result',
          toolUseId: item.id ?? '',
          content: output + exitInfo,
        }
      }
    } else if (item.type === 'reasoning' && item.text) {
      yield { type: 'text_delta', text: item.text }
    } else if (item.type === 'function_call' && item.name) {
      let input: Record<string, unknown> = {}
      if (typeof item.arguments === 'string') {
        try {
          input = JSON.parse(item.arguments)
        } catch {
          input = { raw: item.arguments }
        }
      }
      yield {
        type: 'tool_use',
        id: item.call_id ?? item.id ?? '',
        name: item.name,
        input,
      }
    } else if (
      item.type === 'function_call_output' &&
      item.output !== undefined
    ) {
      yield {
        type: 'tool_result',
        toolUseId: item.call_id ?? item.id ?? '',
        content:
          typeof item.output === 'string'
            ? item.output
            : JSON.stringify(item.output),
      }
    } else if (item.type === 'message' && item.content) {
      for (const block of item.content) {
        if (block.type === 'output_text' && block.text) {
          yield { type: 'text_delta', text: block.text }
        }
      }
    }
  } else if (raw.type === 'response.completed') {
    const response = raw.response as
      | {
          status?: string
          error?: { message?: string }
          output?: Array<{
            type?: string
            content?: Array<{ type?: string; text?: string }>
          }>
        }
      | undefined

    const status = response?.status
    const isError = status === 'failed' || status === 'cancelled'
    const errorMessage = response?.error?.message

    let resultText: string | undefined
    if (response?.output) {
      for (const item of response.output) {
        if (item.type === 'message' && item.content) {
          for (const block of item.content) {
            if (block.type === 'output_text' && block.text) {
              resultText = (resultText ?? '') + block.text
            }
          }
        }
      }
    }

    yield {
      type: 'result',
      subtype: isError ? 'error' : 'success',
      result: resultText,
      error: errorMessage,
    }
  }
}
