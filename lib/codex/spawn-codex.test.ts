import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { describe, expect, test } from 'vitest'
import {
  defaultDependencies,
  type EventSourceDependencies,
  spawnCodex,
} from './spawn-codex'

type EventListener = (...values: unknown[]) => void

function createMockDependencies(
  lines: string[],
  exitCode: number | null = 0,
  errorToThrow?: Error
): EventSourceDependencies {
  return {
    spawn: (() => {
      const listeners: Record<string, EventListener[]> = {}
      return {
        stdout: {},
        on(event: string, listener: EventListener) {
          listeners[event] = listeners[event] || []
          listeners[event].push(listener)
          if (event === 'close' && !errorToThrow) {
            setTimeout(() => listener(exitCode), 0)
          }
          if (event === 'error' && errorToThrow) {
            setTimeout(() => listener(errorToThrow), 0)
          }
          return this
        },
      }
    }) as unknown as typeof spawn,
    createInterface: (() => ({
      async *[Symbol.asyncIterator]() {
        for (const line of lines) {
          yield line
        }
      },
    })) as unknown as typeof createInterface,
  }
}

describe('spawnCodex', () => {
  test('defaultDependencies uses real node implementations', () => {
    expect(defaultDependencies.spawn).toBe(spawn)
    expect(defaultDependencies.createInterface).toBe(createInterface)
  })

  test('yields parsed JSON events', async () => {
    const dependencies = createMockDependencies([
      '{"type": "turn.started"}',
      '{"type": "response.completed", "response": {"status": "completed"}}',
    ])

    const events = []
    for await (const event of spawnCodex('test prompt', {}, dependencies)) {
      events.push(event)
    }

    expect(events).toEqual([
      { type: 'turn.started' },
      { type: 'response.completed', response: { status: 'completed' } },
    ])
  })

  test('skips empty lines', async () => {
    const dependencies = createMockDependencies([
      '{"type": "event1"}',
      '',
      '   ',
      '{"type": "event2"}',
    ])

    const events = []
    for await (const event of spawnCodex('test', {}, dependencies)) {
      events.push(event)
    }

    expect(events).toEqual([{ type: 'event1' }, { type: 'event2' }])
  })

  test('skips malformed JSON lines', async () => {
    const dependencies = createMockDependencies([
      '{"type": "valid"}',
      'not json',
      '{"type": "also valid"}',
    ])

    const events = []
    for await (const event of spawnCodex('test', {}, dependencies)) {
      events.push(event)
    }

    expect(events).toEqual([{ type: 'valid' }, { type: 'also valid' }])
  })

  test('rejects on non-zero exit code', async () => {
    const dependencies = createMockDependencies(['{"type": "event"}'], 1)

    const consume = async () => {
      for await (const _ of spawnCodex('test', {}, dependencies)) {
        // consume
      }
    }

    await expect(consume()).rejects.toThrow('codex exited with code 1')
  })

  test('passes options as CLI arguments', async () => {
    let capturedArguments: string[] = []

    const dependencies: EventSourceDependencies = {
      spawn: ((_cmd: string, spawnArguments: string[]) => {
        capturedArguments = spawnArguments
        return {
          stdout: {},
          on(event: string, listener: EventListener) {
            if (event === 'close') setTimeout(() => listener(0), 0)
            return this
          },
        }
      }) as unknown as typeof spawn,
      createInterface: (() => ({
        async *[Symbol.asyncIterator]() {
          // no lines
        },
      })) as unknown as typeof createInterface,
    }

    for await (const _ of spawnCodex(
      'my prompt',
      {
        model: 'o3-mini',
      },
      dependencies
    )) {
      // consume
    }

    expect(capturedArguments).toContain('exec')
    expect(capturedArguments).toContain('--json')
    expect(capturedArguments).toContain('--model')
    expect(capturedArguments).toContain('o3-mini')
    // Prompt should be the last argument
    expect(capturedArguments[capturedArguments.length - 1]).toBe('my prompt')
  })

  test('passes dangerously-bypass-approvals-and-sandbox flag when enabled', async () => {
    let capturedArguments: string[] = []

    const dependencies: EventSourceDependencies = {
      spawn: ((_cmd: string, spawnArguments: string[]) => {
        capturedArguments = spawnArguments
        return {
          stdout: {},
          on(event: string, listener: EventListener) {
            if (event === 'close') setTimeout(() => listener(0), 0)
            return this
          },
        }
      }) as unknown as typeof spawn,
      createInterface: (() => ({
        async *[Symbol.asyncIterator]() {
          // no lines
        },
      })) as unknown as typeof createInterface,
    }

    for await (const _ of spawnCodex(
      'test prompt',
      { dangerouslyBypassApprovals: true },
      dependencies
    )) {
      // consume
    }

    expect(capturedArguments).toContain(
      '--dangerously-bypass-approvals-and-sandbox'
    )
  })

  test('handles process error', async () => {
    const dependencies = createMockDependencies(
      [],
      0,
      new Error('spawn failed')
    )

    const consume = async () => {
      for await (const _ of spawnCodex('test', {}, dependencies)) {
        // consume
      }
    }

    await expect(consume()).rejects.toThrow('spawn failed')
  })

  test('throws if stdout is null', async () => {
    const dependencies: EventSourceDependencies = {
      spawn: (() => ({
        stdout: null,
        on: () => {},
      })) as unknown as typeof spawn,
      createInterface: (() => ({
        async *[Symbol.asyncIterator]() {},
      })) as unknown as typeof createInterface,
    }

    const consume = async () => {
      for await (const _ of spawnCodex('test', {}, dependencies)) {
        // consume
      }
    }

    await expect(consume()).rejects.toThrow(
      'Failed to get stdout from codex process'
    )
  })
})
