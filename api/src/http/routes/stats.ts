import { Router } from 'express'
import { requireAuth, requireRole } from '../middlewares/auth'
import type { Services } from '../../container'

export default function statsRoutes(services: Services) {
  const router = Router()

  router.get('/', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      res.json(await services.stats.getStats())
    } catch (err) {
      next(err)
    }
  })

  return router
}
