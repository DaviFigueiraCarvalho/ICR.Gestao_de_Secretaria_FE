const MENSAGENS: Record<number, string> = {
  400: 'Dados inválidos. Confira o usuário e a senha.',
  401: 'Usuário ou senha inválidos.',
  402: 'Pagamento necessário para continuar.',
  403: 'Você não tem permissão para acessar.',
  404: 'Serviço não encontrado. O servidor pode estar fora do ar.',
  405: 'Operação não permitida pelo servidor.',
  406: 'O servidor não consegue responder no formato pedido.',
  407: 'O proxy da sua rede exige autenticação.',
  408: 'O envio demorou demais. Tente novamente.',
  409: 'Conflito com os dados atuais. Atualize a página e tente novamente.',
  410: 'Este recurso não existe mais.',
  411: 'Requisição incompleta (tamanho não informado).',
  412: 'Os dados mudaram. Atualize a página e tente novamente.',
  413: 'Os dados enviados são grandes demais.',
  414: 'O endereço acessado é longo demais.',
  415: 'Formato de dados não aceito pelo servidor.',
  416: 'O intervalo pedido não existe.',
  417: 'O servidor não atendeu uma exigência da requisição.',
  418: 'O servidor se recusou a atender a requisição.',
  421: 'Requisição enviada ao servidor errado.',
  422: 'Não foi possível processar os dados informados.',
  423: 'Este recurso está bloqueado.',
  424: 'Falhou porque uma operação anterior não foi concluída.',
  425: 'Cedo demais para repetir. Tente novamente em instantes.',
  426: 'Atualize o navegador para continuar.',
  428: 'Atualize a página e tente novamente.',
  429: 'Muitas tentativas. Aguarde um minuto e tente novamente.',
  431: 'Cabeçalhos grandes demais. Limpe os cookies e tente novamente.',
  451: 'Acesso bloqueado por motivo legal.',
};

export function mensagemErroHttp(status: number): string {
  if (MENSAGENS[status]) return MENSAGENS[status];
  if (status >= 500) return `Servidor indisponível (erro ${status}). Tente novamente em instantes.`;
  return `Não foi possível concluir (erro ${status}).`;
}
