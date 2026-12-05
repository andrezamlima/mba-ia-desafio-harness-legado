#!/usr/bin/env node
// Utilitários do up.sh/down.sh em Node, para não depender de lsof, curl ou do sed de cada SO.
//
//   node scripts/lib/ambiente.mjs porta-livre <preferida> [porta-a-evitar...]
//   node scripts/lib/ambiente.mjs porta-ocupada <porta>          (sai 0 se ocupada)
//   node scripts/lib/ambiente.mjs esperar-http <url> <segundos>  (sai 0 quando responder 2xx)
//   node scripts/lib/ambiente.mjs definir-env <arquivo> CHAVE=valor [CHAVE=valor...]
//   node scripts/lib/ambiente.mjs iniciar <pidfile> <log> <pasta> -- <comando> [args...]
import { spawn } from 'node:child_process'
import { existsSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import net from 'node:net'

const [cmd, ...args] = process.argv.slice(2)

function canListen(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', (err) => resolve(err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT'))
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)))
  })
}

function answers(port, host) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host })
    socket.setTimeout(500)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => resolve(false))
  })
}

async function isFree(port) {
  for (const host of ['127.0.0.1', '::1']) {
    if (await answers(port, host)) return false
  }
  for (const host of [undefined, '0.0.0.0', '127.0.0.1', '::', '::1']) {
    if (!(await canListen(port, host))) return false
  }
  return true
}

if (cmd === 'porta-livre') {
  const preferred = Number(args[0])
  const avoid = new Set(args.slice(1).map(Number))
  for (let port = preferred; port < preferred + 200; port++) {
    if (avoid.has(port) || port === 3000) continue
    if (await isFree(port)) {
      console.log(port)
      process.exit(0)
    }
  }
  console.error(`nenhuma porta livre entre ${preferred} e ${preferred + 199}`)
  process.exit(1)
} else if (cmd === 'porta-ocupada') {
  process.exit((await isFree(Number(args[0]))) ? 1 : 0)
} else if (cmd === 'esperar-http') {
  const [url, seconds] = args
  const deadline = Date.now() + Number(seconds) * 1000
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) })
      if (res.ok) process.exit(0)
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  process.exit(1)
} else if (cmd === 'iniciar') {
  // Processo em segundo plano, numa sessão própria (setsid) e sem herdar o terminal nem
  // pipes de quem chamou: só o arquivo de log. Assim o up.sh termina e o processo segue.
  const [pidFile, logFile, cwd, sep, command, ...commandArgs] = args
  if (sep !== '--') {
    console.error('uso: iniciar <pidfile> <log> <pasta> -- <comando> [args...]')
    process.exit(2)
  }
  const out = openSync(logFile, 'a')
  const child = spawn(command, commandArgs, { cwd, detached: true, stdio: ['ignore', out, out] })
  writeFileSync(pidFile, `${child.pid}\n`)
  child.unref()
} else if (cmd === 'definir-env') {
  const [file, ...pairs] = args
  let text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  for (const pair of pairs) {
    const i = pair.indexOf('=')
    const key = pair.slice(0, i)
    const line = `${key}=${pair.slice(i + 1)}`
    const re = new RegExp(`^${key}=.*$`, 'm')
    if (re.test(text)) text = text.replace(re, line)
    else text = `${text}${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`
  }
  writeFileSync(file, text)
} else {
  console.error(`comando desconhecido: ${cmd}`)
  process.exit(2)
}
