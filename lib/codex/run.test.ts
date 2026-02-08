import { describe, expect, test } from 'vitest'
import { defaultRunnerDependencies, type RunnerDependencies, run } from './run'
import { spawnCodex } from './spawn-codex'
import { createStdoutSink, streamEvents } from './streamer'
import type { RawEventCallback } from './types'

describe('defaultRunnerDependencies', () => {
  test('uses real implementations', () => {
    expect(defaultRunnerDependencies.spawnCodex).toBe(spawnCodex)
    expect(defaultRunnerDependencies.createStdoutSink).toBe(createStdoutSink)
    expect(defaultRunnerDependencies.streamEvents).toBe(streamEvents)
  })
})

describe('run', () => {
  test('calls spawnCodex with prompt and options', async () => {
    let capturedPrompt = ''
    let capturedOptions = {}

    const dependencies: RunnerDependencies = {
      spawnCodex: (prompt, options) => {
        capturedPrompt = prompt
        capturedOptions = options ?? {}
        return (async function* () {})()
      },
      createStdoutSink: () => ({ write: () => {}, line: () => {} }),
      streamEvents: async () => {},
    }

    await run('test prompt', { model: 'o3-mini' }, dependencies)

    expect(capturedPrompt).toBe('test prompt')
    expect(capturedOptions).toEqual({ model: 'o3-mini' })
  })

  test('streams events to stdout sink', async () => {
    const streamedEvents: unknown[] = []
    let usedSink: unknown = null

    const fakeSink = { write: () => {}, line: () => {} }

    const dependencies: RunnerDependencies = {
      spawnCodex: () =>
        (async function* () {
          yield { type: 'event1' }
          yield { type: 'event2' }
        })(),
      createStdoutSink: () => fakeSink,
      streamEvents: async (events, sink) => {
        usedSink = sink
        for await (const e of events) {
          streamedEvents.push(e)
        }
      },
    }

    await run('test', {}, dependencies)

    expect(usedSink).toBe(fakeSink)
    expect(streamedEvents).toEqual([{ type: 'event1' }, { type: 'event2' }])
  })

  test('passes onRawEvent callback to streamEvents when using RunOptions', async () => {
    let capturedCallback: RawEventCallback | undefined

    const fakeSink = { write: () => {}, line: () => {} }
    const onRawEvent: RawEventCallback = () => {}

    const dependencies: RunnerDependencies = {
      spawnCodex: () => (async function* () {})(),
      createStdoutSink: () => fakeSink,
      streamEvents: async (_events, _sink, callback) => {
        capturedCallback = callback
      },
    }

    await run(
      'test',
      { spawnOptions: { model: 'o3-mini' }, onRawEvent },
      dependencies
    )

    expect(capturedCallback).toBe(onRawEvent)
  })

  test('extracts spawnOptions from RunOptions', async () => {
    let capturedOptions = {}

    const dependencies: RunnerDependencies = {
      spawnCodex: (_prompt, options) => {
        capturedOptions = options ?? {}
        return (async function* () {})()
      },
      createStdoutSink: () => ({ write: () => {}, line: () => {} }),
      streamEvents: async () => {},
    }

    await run(
      'test',
      { spawnOptions: { model: 'o3-mini', cwd: '/test' } },
      dependencies
    )

    expect(capturedOptions).toEqual({ model: 'o3-mini', cwd: '/test' })
  })

  test('uses empty spawnOptions when RunOptions has only onRawEvent', async () => {
    let capturedOptions = {}

    const dependencies: RunnerDependencies = {
      spawnCodex: (_prompt, options) => {
        capturedOptions = options ?? {}
        return (async function* () {})()
      },
      createStdoutSink: () => ({ write: () => {}, line: () => {} }),
      streamEvents: async () => {},
    }

    await run('test', { onRawEvent: () => {} }, dependencies)

    expect(capturedOptions).toEqual({})
  })

  test('passes undefined callback when using legacy SpawnOptions', async () => {
    let capturedCallback: RawEventCallback | undefined = () => {}

    const dependencies: RunnerDependencies = {
      spawnCodex: () => (async function* () {})(),
      createStdoutSink: () => ({ write: () => {}, line: () => {} }),
      streamEvents: async (_events, _sink, callback) => {
        capturedCallback = callback
      },
    }

    await run('test', { model: 'o3-mini' }, dependencies)

    expect(capturedCallback).toBeUndefined()
  })
})
