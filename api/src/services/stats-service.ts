import { TicketCounts } from '../repositories/ticket-repository'

type CountsSource = { counts(): Promise<TicketCounts> }

function fill(base: Record<string, number>, rows: TicketCounts['byStatus']) {
  const result = { ...base }
  for (const row of rows) {
    result[row.key || 'untriaged'] = row.count
  }
  return result
}

export class StatsService {
  constructor(private tickets: CountsSource) {}

  async getStats() {
    const counts = await this.tickets.counts()
    return {
      byStatus: fill({ open: 0, in_progress: 0, resolved: 0 }, counts.byStatus),
      byCategory: fill({ billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }, counts.byCategory),
      byPriority: fill({ low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }, counts.byPriority),
    }
  }
}
