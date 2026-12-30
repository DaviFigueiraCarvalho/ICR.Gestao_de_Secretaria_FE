import { describe, expect, it } from 'vitest';
import { mensagemErroHttp } from './http-error';

describe('mensagemErroHttp', () => {
  it('só fala em senha inválida no 401', () => {
    expect(mensagemErroHttp(401)).toBe('Usuário ou senha inválidos.');
    expect(mensagemErroHttp(404)).toContain('não encontrado');
    expect(mensagemErroHttp(503)).toContain('503');
    expect(mensagemErroHttp(499)).toContain('499');
  });
});
