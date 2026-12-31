import type { ContextFormed } from '@deepseek-ai/dsh-llm'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'status-bar': { kind: 'status-bar' } & ContextFormed
  }
}
