import { z } from '@/lib/schemas/zod'
import { playersResponseSchema } from '@/lib/schemas/players'

describe('shared zod module', () => {
  it('should turn on jitless mode', () => {
    expect(z.config().jitless).toBe(true)
  })

  it('should build schemas without calling the Function constructor', () => {
    const functionSpy = jest.spyOn(globalThis, 'Function')

    z.object({ name: z.string() }).loose().parse({ name: 'Test' })
    playersResponseSchema.safeParse({})

    expect(functionSpy).not.toHaveBeenCalled()
    functionSpy.mockRestore()
  })
})
