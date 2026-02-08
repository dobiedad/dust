import { describe, expect, test } from 'vitest'
import { createStdoutSink, processEvent, streamEvents } from './streamer'
import type { OutputOp, OutputSink } from './types'

function createRecordingSink(): OutputSink & { operations: OutputOp[] } {
  const operations: OutputOp[] = []
  return {
    operations,
    write(text: string) {
      operations.push({ op: 'write', text })
    },
    line(text: string) {
      operations.push({ op: 'line', text })
    },
  }
}

describe('streamEvents', () => {
  test('processes raw events through parser and sink', async () => {
    const sink = createRecordingSink()
    const rawEvents = [
      {
        type: 'item.completed',
        item: {
          id: 'item_0',
          type: 'reasoning',
          text: 'Hello!',
        },
      },
      { type: 'turn.completed' },
    ]

    await streamEvents(
      (async function* () {
        for (const e of rawEvents) yield e
      })(),
      sink
    )

    const writeOps = sink.operations.filter(op => op.op === 'write')
    expect(writeOps).toHaveLength(1)
    expect(writeOps[0].text).toBe('Hello!')
  })

  test('calls onRawEvent for each raw event', async () => {
    const sink = createRecordingSink()
    const rawEvents: Record<string, unknown>[] = []
    const events = [{ type: 'turn.started' }, { type: 'turn.completed' }]

    await streamEvents(
      (async function* () {
        for (const e of events) yield e
      })(),
      sink,
      event => rawEvents.push(event)
    )

    expect(rawEvents).toHaveLength(2)
    expect(rawEvents[0]).toEqual({ type: 'turn.started' })
  })

  test('calls onRawEvent before processing event', async () => {
    const eventOrder: string[] = []
    const mockSink: OutputSink = {
      write: () => {
        eventOrder.push('sink.write')
      },
      line: () => {
        eventOrder.push('sink.line')
      },
    }
    const events = [
      {
        type: 'item.completed',
        item: {
          id: 'item_0',
          type: 'reasoning',
          text: 'Hello',
        },
      },
    ]

    await streamEvents(
      (async function* () {
        for (const e of events) yield e
      })(),
      mockSink,
      () => {
        eventOrder.push('onRawEvent')
      }
    )

    expect(eventOrder[0]).toBe('onRawEvent')
  })

  test('resets hadTextOutput after tool_use', async () => {
    const sink = createRecordingSink()
    const rawEvents = [
      {
        type: 'item.completed',
        item: { id: 'item_0', type: 'reasoning', text: 'Thinking...' },
      },
      {
        type: 'item.started',
        item: {
          id: 'item_1',
          type: 'command_execution',
          command: 'ls',
          status: 'in_progress',
        },
      },
    ]

    await streamEvents(
      (async function* () {
        for (const e of rawEvents) yield e
      })(),
      sink
    )

    const lineOps = sink.operations.filter(op => op.op === 'line')
    // Should have blank lines before tool_use since text came first
    expect(lineOps[0].text).toBe('')
    expect(lineOps[1].text).toBe('')
  })

  test('works without onRawEvent callback', async () => {
    const sink = createRecordingSink()
    const events = [{ type: 'turn.started' }]

    await streamEvents(
      (async function* () {
        for (const e of events) yield e
      })(),
      sink
    )

    // Should not throw
    expect(sink.operations).toHaveLength(0) // turn_started is skipped
  })
})

describe('processEvent', () => {
  test('writes text_delta as write op', () => {
    const sink = createRecordingSink()
    processEvent({ type: 'text_delta', text: 'Hello' }, sink, {
      hadTextOutput: false,
    })

    expect(sink.operations).toEqual([{ op: 'write', text: 'Hello' }])
  })

  test('formats tool_use with tool formatter', () => {
    const sink = createRecordingSink()
    processEvent(
      {
        type: 'tool_use',
        id: 'item_1',
        name: 'command_execution',
        input: { command: "/bin/zsh -lc 'ls -la'" },
      },
      sink,
      { hadTextOutput: false }
    )

    const lines = sink.operations.filter(op => op.op === 'line')
    expect(lines[0].text).toBe('🔧 Command: Run command')
    expect(lines[1].text).toBe("$ /bin/zsh -lc 'ls -la'")
  })

  test('adds blank lines before tool_use when had text output', () => {
    const sink = createRecordingSink()
    processEvent(
      {
        type: 'tool_use',
        id: 'item_1',
        name: 'command_execution',
        input: { command: 'ls' },
      },
      sink,
      { hadTextOutput: true }
    )

    expect(sink.operations[0]).toEqual({ op: 'line', text: '' })
    expect(sink.operations[1]).toEqual({ op: 'line', text: '' })
  })

  test('formats tool_result with dividers', () => {
    const sink = createRecordingSink()
    processEvent(
      {
        type: 'tool_result',
        toolUseId: 'item_1',
        content: 'file contents here',
      },
      sink,
      { hadTextOutput: false }
    )

    const texts = sink.operations.map(op => op.text)
    expect(texts).toContain('Result:')
    expect(texts).toContain('file contents here')
    expect(texts.filter(t => t.includes('────')).length).toBe(2)
  })

  test('formats result event', () => {
    const sink = createRecordingSink()
    processEvent({ type: 'result', subtype: 'success', result: 'Done' }, sink, {
      hadTextOutput: false,
    })

    const lines = sink.operations.filter(op => op.op === 'line')
    expect(lines.some(l => l.text.includes('Done: success'))).toBe(true)
  })

  test('formats error event', () => {
    const sink = createRecordingSink()
    processEvent({ type: 'error', message: 'Rate limit' }, sink, {
      hadTextOutput: false,
    })

    expect(sink.operations).toEqual([
      { op: 'line', text: '❌ Error: Rate limit' },
    ])
  })

  test('skips turn_started', () => {
    const sink = createRecordingSink()
    processEvent({ type: 'turn_started' }, sink, { hadTextOutput: false })
    expect(sink.operations).toHaveLength(0)
  })

  test('skips turn_completed', () => {
    const sink = createRecordingSink()
    processEvent({ type: 'turn_completed' }, sink, { hadTextOutput: false })
    expect(sink.operations).toHaveLength(0)
  })
})

describe('createStdoutSink', () => {
  test('write calls process.stdout.write', () => {
    const calls: string[] = []
    const originalWrite = process.stdout.write.bind(process.stdout)
    process.stdout.write = ((text: string) => {
      calls.push(text)
      return true
    }) as typeof process.stdout.write

    try {
      const sink = createStdoutSink()
      sink.write('hello')

      expect(calls).toContain('hello')
    } finally {
      process.stdout.write = originalWrite
    }
  })

  test('line calls console.log', () => {
    const calls: string[] = []
    const originalLog = console.log
    console.log = (text: string) => {
      calls.push(text)
    }

    try {
      const sink = createStdoutSink()
      sink.line('hello')

      expect(calls).toContain('hello')
    } finally {
      console.log = originalLog
    }
  })
})
