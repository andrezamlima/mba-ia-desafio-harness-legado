import { apiUrl, env } from './config/env'
import { services } from './container'
import { createApp } from './http/app'

createApp(services).listen(env.PORT, () => {
  console.log(`API rodando em ${apiUrl}`)
})
