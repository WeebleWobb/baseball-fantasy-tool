/**
 * @jest-environment node
 */
describe('instrumentation register', () => {
  const originalEnv = process.env

  const validEnv = {
    NEXTAUTH_URL: 'https://localhost:3000',
    NEXTAUTH_SECRET: 'secret',
    YAHOO_CLIENT_ID: 'client-id',
    YAHOO_CLIENT_SECRET: 'client-secret',
    NODE_ENV: 'test' as const,
  }

  const loadRegister = async () => (await import('@/instrumentation')).register

  beforeEach(() => {
    jest.resetModules()
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('should throw a clear error when a required var is missing on the Node runtime', async () => {
    process.env = { ...validEnv, NEXT_RUNTIME: 'nodejs' }
    delete process.env.YAHOO_CLIENT_SECRET
    const register = await loadRegister()

    await expect(register()).rejects.toThrow(/YAHOO_CLIENT_SECRET/)
  })

  it('should pass when env is valid on the Node runtime', async () => {
    process.env = { ...validEnv, NEXT_RUNTIME: 'nodejs' }
    const register = await loadRegister()

    await expect(register()).resolves.toBeUndefined()
  })

  it('should skip validation on the edge runtime', async () => {
    process.env = { NODE_ENV: 'test', NEXT_RUNTIME: 'edge' }
    const register = await loadRegister()

    await expect(register()).resolves.toBeUndefined()
  })
})
