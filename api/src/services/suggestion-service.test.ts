import { describe, expect, it } from 'vitest'
import { SuggestionService } from './suggestion-service'
import { AppError } from '../domain/errors'
import { Ticket, User } from '../domain/ticket'

const ticket = { id: 't1', customerId: 'c1', title: 'Erro no login', description: 'Não entra' } as Ticket
const customer = { id: 'c1', name: 'Maria' } as User

function service(users: User[] = [customer]) {
  return new SuggestionService(
    { getById: async () => ticket },
    { findById: async (id) => users.find((u) => u.id === id) || null },
    async ({ customerName, title }) => `${customerName}: ${title}`,
  )
}

describe('SuggestionService', () => {
  it('recusa cliente', async () => {
    const err = await service()
      .suggest({ id: 'c1', role: 'customer' }, 't1')
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AppError)
    expect(err).toMatchObject({ status: 403, code: 'forbidden' })
  })

  it('usa o nome do cliente e cai para "cliente" quando não acha', async () => {
    expect(await service().suggest({ id: 'a1', role: 'agent' }, 't1')).toBe('Maria: Erro no login')
    expect(await service([]).suggest({ id: 'a1', role: 'agent' }, 't1')).toBe('cliente: Erro no login')
  })
})
