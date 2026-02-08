import { describe, expect, test } from 'vitest'
import { formatToolUse } from './tool-formatters'

describe('formatToolUse', () => {
  describe('command_execution formatter', () => {
    test('formats command', () => {
      const lines = formatToolUse('command_execution', {
        command: "/bin/zsh -lc 'ls -la'",
      })

      expect(lines[0]).toBe('🔧 Command: Run command')
      expect(lines[1]).toBe("$ /bin/zsh -lc 'ls -la'")
    })

    test('handles missing command', () => {
      const lines = formatToolUse('command_execution', {})

      expect(lines).toEqual(['🔧 Command: Run command'])
    })

    test('shows unrecognized arguments', () => {
      const lines = formatToolUse('command_execution', {
        command: 'ls -la',
        unknown_arg: 'value',
      })

      expect(lines.join('\n')).toContain('(Other arguments:')
      expect(lines.join('\n')).toContain('unknown_arg')
    })
  })

  describe('shell formatter', () => {
    test('formats command', () => {
      const lines = formatToolUse('shell', {
        command: 'ls -la',
      })

      expect(lines[0]).toBe('🔧 Shell: Run command')
      expect(lines[1]).toBe('$ ls -la')
    })

    test('handles missing command', () => {
      const lines = formatToolUse('shell', {})

      expect(lines).toEqual(['🔧 Shell: Run command'])
    })

    test('shows unrecognized arguments', () => {
      const lines = formatToolUse('shell', {
        command: 'ls -la',
        unknown_arg: 'value',
      })

      expect(lines.join('\n')).toContain('(Other arguments:')
      expect(lines.join('\n')).toContain('unknown_arg')
    })
  })

  describe('write_file formatter', () => {
    test('formats file path and content', () => {
      const lines = formatToolUse('write_file', {
        path: '/path/to/file.txt',
        content: 'Hello World',
      })

      expect(lines[0]).toBe('🔧 WriteFile: /path/to/file.txt')
      expect(lines[1]).toContain('────')
      expect(lines[2]).toBe('Hello World')
      expect(lines[3]).toContain('────')
    })

    test('handles multiline content', () => {
      const lines = formatToolUse('write_file', {
        path: '/path/to/file.txt',
        content: 'Line 1\nLine 2\nLine 3',
      })

      expect(lines).toContain('Line 1')
      expect(lines).toContain('Line 2')
      expect(lines).toContain('Line 3')
    })

    test('handles missing path', () => {
      const lines = formatToolUse('write_file', {
        content: 'test',
      })

      expect(lines[0]).toBe('🔧 WriteFile: (unknown)')
    })

    test('handles missing content', () => {
      const lines = formatToolUse('write_file', {
        path: '/path/to/file.txt',
      })

      expect(lines[0]).toBe('🔧 WriteFile: /path/to/file.txt')
      expect(lines[1]).toContain('────')
      expect(lines[2]).toContain('────')
    })

    test('shows unrecognized arguments', () => {
      const lines = formatToolUse('write_file', {
        path: '/path/to/file.txt',
        content: 'Hello',
        unknown_arg: 'value',
      })

      expect(lines.join('\n')).toContain('(Other arguments:')
      expect(lines.join('\n')).toContain('unknown_arg')
    })
  })

  describe('read_file formatter', () => {
    test('formats file path', () => {
      const lines = formatToolUse('read_file', {
        path: '/path/to/file.ts',
      })

      expect(lines).toEqual(['🔧 ReadFile: /path/to/file.ts'])
    })

    test('handles missing path', () => {
      const lines = formatToolUse('read_file', {})

      expect(lines[0]).toBe('🔧 ReadFile: (unknown)')
    })

    test('shows unrecognized arguments', () => {
      const lines = formatToolUse('read_file', {
        path: '/path/to/file.ts',
        unknown_arg: 'value',
      })

      expect(lines.join('\n')).toContain('(Other arguments:')
      expect(lines.join('\n')).toContain('unknown_arg')
    })
  })

  describe('Fallback formatter', () => {
    test('formats unknown tools as JSON', () => {
      const lines = formatToolUse('unknown_tool', {
        foo: 'bar',
        baz: 123,
      })

      expect(lines[0]).toBe('🔧 Tool: unknown_tool')
      expect(lines[1]).toContain('Input:')
      expect(lines[1]).toContain('"foo"')
      expect(lines[1]).toContain('"bar"')
    })
  })
})
