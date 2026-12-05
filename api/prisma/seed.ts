import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

// Seed idempotente: pode rodar quantas vezes quiser no mesmo banco (o ./scripts/up.sh roda a
// cada subida). As contas são criadas ou atualizadas pelo e-mail, com as senhas de sempre;
// os chamados de exemplo só entram quando o cliente da seed ainda não tem nenhum chamado.
const prisma = new PrismaClient()

async function upsertUser(data: { name: string; email: string; password: string; role: 'admin' | 'agent' | 'customer' }) {
  const passwordHash = await bcrypt.hash(data.password, 10)
  return prisma.user.upsert({
    where: { email: data.email },
    update: { name: data.name, passwordHash, role: data.role },
    create: { name: data.name, email: data.email, passwordHash, role: data.role },
  })
}

async function main() {
  const admin = await upsertUser({ name: 'Admin', email: 'admin@balcao.dev', password: 'Admin@123', role: 'admin' })
  const agent = await upsertUser({ name: 'Ana Atendente', email: 'agente@balcao.dev', password: 'Agente@123', role: 'agent' })
  const customer = await upsertUser({
    name: 'Carlos Cliente',
    email: 'cliente@balcao.dev',
    password: 'Cliente@123',
    role: 'customer',
  })

  const existing = await prisma.ticket.count({ where: { customerId: customer.id } })
  if (existing > 0) {
    console.log(`seed ok (contas atualizadas, chamados de exemplo já existem): ${admin.email}, ${agent.email}, ${customer.email}`)
    return
  }

  await prisma.ticket.create({
    data: {
      title: 'Não consigo emitir a segunda via do boleto',
      description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
      customerId: customer.id,
    },
  })

  await prisma.ticket.create({
    data: {
      title: 'Erro ao salvar o perfil',
      description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
      status: 'in_progress',
      category: 'technical',
      priority: 'medium',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
      },
    },
  })

  await prisma.ticket.create({
    data: {
      title: 'Dúvida sobre troca de senha',
      description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
      status: 'resolved',
      category: 'account',
      priority: 'low',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [
          { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
          { authorId: customer.id, body: 'Obrigado!' },
        ],
      },
    },
  })

  console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
