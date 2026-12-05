// Composição da API: liga repositórios, integrações e serviços.
// A camada http só recebe os serviços prontos (G4: rotas não importam repositórios).
import { env } from './config/env'
import { suggestReply } from './integrations/ai-client'
import { attachmentRepository } from './repositories/attachment-repository'
import { healthRepository } from './repositories/health-repository'
import { replyRepository } from './repositories/reply-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { userRepository } from './repositories/user-repository'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { HealthService } from './services/health-service'
import { StatsService } from './services/stats-service'
import { SuggestionService } from './services/suggestion-service'
import { TicketService } from './services/ticket-service'

const ticketService = new TicketService(ticketRepository, replyRepository)

export const services = {
  auth: new AuthService(userRepository),
  tickets: ticketService,
  attachments: new AttachmentService(attachmentRepository, ticketService, env.UPLOAD_DIR),
  stats: new StatsService(ticketRepository),
  health: new HealthService(healthRepository),
  suggestions: new SuggestionService(ticketService, userRepository, suggestReply),
}

export type Services = typeof services
