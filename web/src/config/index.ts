// Único lugar do front que lê import.meta.env (G5). VITE_API_URL vem do ./scripts/up.sh,
// que aponta cada cópia do Balcão para a API dela.
export const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:4000'
