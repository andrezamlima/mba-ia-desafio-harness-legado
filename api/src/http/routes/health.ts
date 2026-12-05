import { Router } from 'express'
import type { Services } from '../../container'

export default function healthRoutes(services: Services) {
  const router = Router()

  router.get('/', async (_req, res) => {
    if (await services.health.isDatabaseUp()) {
      res.json({ status: 'ok', db: 'ok' })
    } else {
      res.status(503).json({ error: 'db_unavailable', message: 'Banco de dados não responde' })
    }
  })

  return router
}
