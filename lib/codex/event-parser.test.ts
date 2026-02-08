import { describe, expect, test } from 'vitest'
import { parseRawEvent } from './event-parser'

describe('parseRawEvent', () => {
  test('parses turn.started', () => {
    const events = [...parseRawEvent({ type: 'turn.started' })]
    expect(events).toEqual([{ type: 'turn_started' }])
  })

  test('parses turn.completed', () => {
    const events = [...parseRawEvent({ type: 'turn.completed' })]
    expect(events).toEqual([{ type: 'turn_completed' }])
  })

  test('parses turn.failed as error', () => {
    const events = [
      ...parseRawEvent({ type: 'turn.failed', error: 'Rate limit exceeded' }),
    ]
    expect(events).toEqual([{ type: 'error', message: 'Rate limit exceeded' }])
  })

  test('parses turn.failed with message field', () => {
    const events = [
      ...parseRawEvent({ type: 'turn.failed', message: 'Something broke' }),
    ]
    expect(events).toEqual([{ type: 'error', message: 'Something broke' }])
  })

  test('parses turn.failed with no error details', () => {
    const events = [...parseRawEvent({ type: 'turn.failed' })]
    expect(events).toEqual([{ type: 'error', message: 'Unknown error' }])
  })

  test('parses error event', () => {
    const events = [
      ...parseRawEvent({ type: 'error', message: 'Connection failed' }),
    ]
    expect(events).toEqual([{ type: 'error', message: 'Connection failed' }])
  })

  test('parses error event with no message', () => {
    const events = [...parseRawEvent({ type: 'error' })]
    expect(events).toEqual([{ type: 'error', message: 'Unknown error' }])
  })

  test('parses item.started with command_execution as tool_use', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.started',
        item: {
          id: 'item_1',
          type: 'command_execution',
          command: "/bin/zsh -lc 'ls -la'",
          aggregated_output: '',
          exit_code: null,
          status: 'in_progress',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_use',
        id: 'item_1',
        name: 'command_execution',
        input: { command: "/bin/zsh -lc 'ls -la'" },
      },
    ])
  })

  test('parses item.completed with command_execution as tool_result', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          id: 'item_1',
          type: 'command_execution',
          command: "/bin/zsh -lc 'ls -la'",
          aggregated_output: 'file1.txt\nfile2.txt\n',
          exit_code: 0,
          status: 'completed',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_result',
        toolUseId: 'item_1',
        content: 'file1.txt\nfile2.txt\n',
      },
    ])
  })

  test('parses failed command_execution with non-zero exit code', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          id: 'item_1',
          type: 'command_execution',
          command: "/bin/zsh -lc 'bun install'",
          aggregated_output: 'zsh:1: command not found: bun\n',
          exit_code: 127,
          status: 'failed',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_result',
        toolUseId: 'item_1',
        content: 'zsh:1: command not found: bun\n\n[exit code: 127]',
      },
    ])
  })

  test('parses command_execution with null exit code', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          id: 'item_1',
          type: 'command_execution',
          command: "/bin/zsh -lc 'ls'",
          aggregated_output: 'output\n',
          exit_code: null,
          status: 'completed',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_result',
        toolUseId: 'item_1',
        content: 'output\n',
      },
    ])
  })

  test('parses item.completed with reasoning as text_delta', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          id: 'item_0',
          type: 'reasoning',
          text: '**Preparing to run install and agent commands**',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'text_delta',
        text: '**Preparing to run install and agent commands**',
      },
    ])
  })

  test('skips reasoning with no text', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          id: 'item_0',
          type: 'reasoning',
        },
      }),
    ]

    expect(events).toEqual([])
  })

  test('parses item.created with command_execution as tool_use', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.created',
        item: {
          id: 'item_2',
          type: 'command_execution',
          command: 'echo hi',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_use',
        id: 'item_2',
        name: 'command_execution',
        input: { command: 'echo hi' },
      },
    ])
  })

  test('handles command_execution with missing fields', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.started',
        item: {
          type: 'command_execution',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_use',
        id: '',
        name: 'command_execution',
        input: { command: '' },
      },
    ])
  })

  test('handles command_execution completed with missing fields', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          type: 'command_execution',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_result',
        toolUseId: '',
        content: '',
      },
    ])
  })

  test('handles function_call with no arguments', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.created',
        item: {
          type: 'function_call',
          name: 'shell',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_use',
        id: '',
        name: 'shell',
        input: {},
      },
    ])
  })

  test('handles function_call_output with id fallback', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          type: 'function_call_output',
          id: 'item_789',
          output: 'result',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_result',
        toolUseId: 'item_789',
        content: 'result',
      },
    ])
  })

  test('handles function_call_output with no call_id or id', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          type: 'function_call_output',
          output: 'result',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_result',
        toolUseId: '',
        content: 'result',
      },
    ])
  })

  test('skips thread.started', () => {
    const events = [
      ...parseRawEvent({
        type: 'thread.started',
        thread_id: '019c3be1-cdd4-7860-b352-7852f349439b',
      }),
    ]
    expect(events).toEqual([])
  })

  test('parses item.created with function_call', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.created',
        item: {
          type: 'function_call',
          call_id: 'call_123',
          name: 'shell',
          arguments: '{"command":"ls -la"}',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_use',
        id: 'call_123',
        name: 'shell',
        input: { command: 'ls -la' },
      },
    ])
  })

  test('parses item.created with function_call and invalid JSON arguments', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.created',
        item: {
          type: 'function_call',
          call_id: 'call_123',
          name: 'shell',
          arguments: 'not valid json',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_use',
        id: 'call_123',
        name: 'shell',
        input: { raw: 'not valid json' },
      },
    ])
  })

  test('parses item.completed with function_call_output', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          type: 'function_call_output',
          call_id: 'call_123',
          output: 'total 42\ndrwxr-xr-x  5 user  staff  160 Jan  1 00:00 .',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_result',
        toolUseId: 'call_123',
        content: 'total 42\ndrwxr-xr-x  5 user  staff  160 Jan  1 00:00 .',
      },
    ])
  })

  test('parses item.created with message containing text', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.created',
        item: {
          type: 'message',
          content: [{ type: 'output_text', text: 'Hello from Codex!' }],
        },
      }),
    ]

    expect(events).toEqual([{ type: 'text_delta', text: 'Hello from Codex!' }])
  })

  test('skips non-output_text blocks in message', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.created',
        item: {
          type: 'message',
          content: [
            { type: 'other', text: 'ignored' },
            { type: 'output_text', text: 'included' },
          ],
        },
      }),
    ]

    expect(events).toEqual([{ type: 'text_delta', text: 'included' }])
  })

  test('parses response.completed as result (success)', () => {
    const events = [
      ...parseRawEvent({
        type: 'response.completed',
        response: {
          status: 'completed',
          output: [
            {
              type: 'message',
              content: [{ type: 'output_text', text: 'All done!' }],
            },
          ],
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'result',
        subtype: 'success',
        result: 'All done!',
        error: undefined,
      },
    ])
  })

  test('parses response.completed as result (failed)', () => {
    const events = [
      ...parseRawEvent({
        type: 'response.completed',
        response: {
          status: 'failed',
          error: { message: 'Rate limit hit' },
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'result',
        subtype: 'error',
        result: undefined,
        error: 'Rate limit hit',
      },
    ])
  })

  test('parses response.completed as result (cancelled)', () => {
    const events = [
      ...parseRawEvent({
        type: 'response.completed',
        response: {
          status: 'cancelled',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'result',
        subtype: 'error',
        result: undefined,
        error: undefined,
      },
    ])
  })

  test('parses function_call_output with non-string output', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.completed',
        item: {
          type: 'function_call_output',
          call_id: 'call_123',
          output: { result: 'data' },
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_result',
        toolUseId: 'call_123',
        content: '{"result":"data"}',
      },
    ])
  })

  test('parses response.completed with multiple output messages', () => {
    const events = [
      ...parseRawEvent({
        type: 'response.completed',
        response: {
          status: 'completed',
          output: [
            {
              type: 'message',
              content: [
                { type: 'output_text', text: 'First ' },
                { type: 'output_text', text: 'Second' },
              ],
            },
            { type: 'other' },
            {
              type: 'message',
              content: [{ type: 'other_block' }],
            },
          ],
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'result',
        subtype: 'success',
        result: 'First Second',
        error: undefined,
      },
    ])
  })

  test('handles item.created with no item', () => {
    const events = [...parseRawEvent({ type: 'item.created' })]
    expect(events).toEqual([])
  })

  test('returns empty for unknown event types', () => {
    const events = [...parseRawEvent({ type: 'unknown', data: 'whatever' })]
    expect(events).toEqual([])
  })

  test('handles function_call with id fallback', () => {
    const events = [
      ...parseRawEvent({
        type: 'item.created',
        item: {
          type: 'function_call',
          id: 'item_456',
          name: 'read_file',
          arguments: '{"path":"/tmp/test.txt"}',
        },
      }),
    ]

    expect(events).toEqual([
      {
        type: 'tool_use',
        id: 'item_456',
        name: 'read_file',
        input: { path: '/tmp/test.txt' },
      },
    ])
  })
})
