import { spawn as nodeSpawn } from 'node:child_process'
import { createInterface as nodeCreateInterface } from 'node:readline'
import type { RawEvent, SpawnOptions } from './types'

export interface EventSourceDependencies {
  spawn: typeof nodeSpawn
  createInterface: typeof nodeCreateInterface
}

export const defaultDependencies: EventSourceDependencies = {
  spawn: nodeSpawn,
  createInterface: nodeCreateInterface,
}

export async function* spawnCodex(
  prompt: string,
  options: SpawnOptions = {},
  dependencies: EventSourceDependencies = defaultDependencies
): AsyncGenerator<RawEvent> {
  const { cwd, model, dangerouslyBypassApprovals, env } = options

  const codexArguments = ['exec', '--json']

  if (model) {
    codexArguments.push('--model', model)
  }
  if (dangerouslyBypassApprovals) {
    codexArguments.push('--dangerously-bypass-approvals-and-sandbox')
  }

  codexArguments.push(prompt)

  const proc = dependencies.spawn('codex', codexArguments, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  })

  if (!proc.stdout) {
    throw new Error('Failed to get stdout from codex process')
  }

  const rl = dependencies.createInterface({ input: proc.stdout })

  for await (const line of rl) {
    if (!line.trim()) continue

    try {
      yield JSON.parse(line) as RawEvent
    } catch {
      // Skip malformed JSON lines
    }
  }

  await new Promise<void>((resolve, reject) => {
    proc.on('close', code => {
      if (code === 0 || code === null) resolve()
      else reject(new Error(`codex exited with code ${code}`))
    })
    proc.on('error', reject)
  })
}
