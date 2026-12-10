import { describe, expect, it } from 'vitest';
import { canAccessRoute, getHomeForRole, menuForRole } from './access';

describe('permissões por perfil — tasks 3078, 3081 e 3094', () => {
  it('exibe somente os menus autorizados para cada perfil web', () => {
    expect(menuForRole('Administrador').map((item) => item.path)).toEqual(['/usuarios', '/administracao/coordenadores']);
    expect(menuForRole('Pesquisador').map((item) => item.path)).toEqual(['/estudos', '/pesquisador/relatorios']);
    expect(menuForRole('Coordenador').map((item) => item.path)).toEqual([
      '/coordenador/painel', '/estudos', '/coordenador/candidatos', '/coordenador/participantes', '/coordenador/visitas',
      '/coordenador/reagendamentos', '/coordenador/relatorios',
    ]);
  });

  it('libera o relatório por estudo somente ao Pesquisador e ao Coordenador (RF22)', () => {
    expect(canAccessRoute('Pesquisador', '/pesquisador/relatorios')).toBe(true);
    expect(canAccessRoute('Coordenador', '/coordenador/relatorios')).toBe(true);
    expect(canAccessRoute('Coordenador', '/pesquisador/relatorios')).toBe(false);
    expect(canAccessRoute('Administrador', '/pesquisador/relatorios')).toBe(false);
    expect(canAccessRoute('Pesquisador', '/coordenador/relatorios')).toBe(false);
  });

  it('nega acesso cruzado entre os perfis', () => {
    expect(canAccessRoute('Pesquisador', '/usuarios')).toBe(false);
    expect(canAccessRoute('Administrador', '/estudos')).toBe(false);
    expect(canAccessRoute('Coordenador', '/administracao/coordenadores')).toBe(false);
    expect(canAccessRoute('Coordenador', '/usuarios')).toBe(false);
    expect(canAccessRoute('Administrador', '/coordenador/painel')).toBe(false);
    expect(canAccessRoute('Pesquisador', '/coordenador/painel')).toBe(false);
  });

  it('libera a consulta de estudos vinculados ao Coordenador sem abrir a gestão administrativa (S4-CONT-WEB1-01)', () => {
    expect(canAccessRoute('Coordenador', '/estudos')).toBe(true);
    expect(canAccessRoute('Pesquisador', '/estudos')).toBe(true);
    expect(canAccessRoute('Administrador', '/estudos')).toBe(false);
    expect(canAccessRoute('Coordenador', '/estudos/outro')).toBe(false);
    expect(menuForRole('Administrador').map((item) => item.path)).not.toContain('/estudos');
  });

  it('bloqueia quem não está autenticado ou tenta abrir rotas não definidas', () => {
    expect(canAccessRoute(undefined, '/usuarios')).toBe(false);
    expect(canAccessRoute('Pesquisador', '/')).toBe(false);
    expect(canAccessRoute('Coordenador', '/app/estudos')).toBe(false);
    expect(canAccessRoute('Pesquisador', '/app/protocolos')).toBe(false);
  });

  it('direciona cada perfil para uma página inicial disponível', () => {
    expect(getHomeForRole('Administrador')).toBe('/usuarios');
    expect(getHomeForRole('Pesquisador')).toBe('/estudos');
    expect(getHomeForRole('Coordenador')).toBe('/coordenador/painel');
  });

  it('autoriza somente o Coordenador na rota exata de cadastro de candidato', () => {
    const path = '/coordenador/candidatos/novo';
    expect(canAccessRoute('Coordenador', path)).toBe(true);
    expect(canAccessRoute('Administrador', path)).toBe(false);
    expect(canAccessRoute('Pesquisador', path)).toBe(false);
    expect(canAccessRoute(undefined, path)).toBe(false);
    expect(canAccessRoute('Coordenador', `${path}/nao-autorizado`)).toBe(false);
  });

  it('autoriza somente o Coordenador na tela de participantes incluídos, sem ampliar permissões', () => {
    const path = '/coordenador/participantes';
    expect(canAccessRoute('Coordenador', path)).toBe(true);
    expect(canAccessRoute('Administrador', path)).toBe(false);
    expect(canAccessRoute('Pesquisador', path)).toBe(false);
    expect(canAccessRoute(undefined, path)).toBe(false);
    expect(canAccessRoute('Coordenador', `${path}/outro`)).toBe(false);
    expect(menuForRole('Pesquisador').map((item) => item.path)).not.toContain(path);
    expect(menuForRole('Administrador').map((item) => item.path)).not.toContain(path);
  });

  it('restringe a gestão de Coordenadores dos estudos ao Administrador (RF01/V1)', () => {
    const path = '/administracao/coordenadores';
    expect(canAccessRoute('Administrador', path)).toBe(true);
    expect(canAccessRoute('Pesquisador', path)).toBe(false);
    expect(canAccessRoute('Coordenador', path)).toBe(false);
    expect(canAccessRoute(undefined, path)).toBe(false);
    expect(canAccessRoute('Administrador', `${path}/outro`)).toBe(false);
  });

  it.each(['/coordenador/visitas', '/coordenador/reagendamentos'] as const)('restringe %s ao Coordenador', (path) => {
    expect(canAccessRoute('Coordenador', path)).toBe(true);
    expect(canAccessRoute('Pesquisador', path)).toBe(false);
    expect(canAccessRoute('Administrador', path)).toBe(false);
    expect(canAccessRoute(undefined, path)).toBe(false);
  });
});
