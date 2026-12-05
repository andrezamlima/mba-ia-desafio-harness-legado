import { describe, expect, it } from 'vitest'
import { HealthService } from './health-service'

describe('HealthService', () => {
  it('diz se o banco responde', async () => {
    expect(await new HealthService({ pingDatabase: async () => {} }).isDatabaseUp()).toBe(true)
    const down = new HealthService({
      pingDatabase: async () => {
        throw new Error('fora')
      },
    })
    expect(await down.isDatabaseUp()).toBe(false)
  })
})
