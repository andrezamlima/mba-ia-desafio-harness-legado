// Erro de regra de negócio. Os serviços lançam AppError; a camada http
// (src/http/errors.ts) traduz para a resposta {"error": code, "message": message}.
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
