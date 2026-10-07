export const ENV = {
  isProduction: process.env.NODE_ENV === "production",
  // URL base da API ICR — em Docker, aponta para o container na mesma rede
  // Ex: http://icr-api:8080  (nome do serviço no docker-compose)
  // Fallback para a URL pública de desenvolvimento
  icrApiUrl: process.env.ICR_API_URL ?? "http://localhost:8080",
};
