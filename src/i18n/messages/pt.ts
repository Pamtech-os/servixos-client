import type { Messages } from './en';

export const PT_MESSAGES: Messages = {
  common: { tryAgain: 'Tentar novamente', client: 'Cliente' },
  language: {
    title: 'Idioma',
    description:
      'Escolha o idioma do seu portal do cliente. Ele vale para este portal, seus e-mails e as respostas da IA, somente na sua conta.',
    label: 'Idioma do portal',
    updated: 'Idioma atualizado',
    failed: 'Não foi possível mudar o idioma. Tente novamente.',
  },
  nav: {
    dashboard: 'Painel',
    invoices: 'Faturas',
    files: 'Arquivos',
    contracts: 'Contratos',
    jobs: 'Serviços',
    messages: 'Mensagens',
    contacts: 'Contatos',
    profile: 'Perfil',
    security: 'Segurança',
  },
  sidebar: {
    portalName: 'Portal do cliente',
    lightMode: 'Modo claro',
    darkMode: 'Modo escuro',
    signOut: 'Sair',
    openMenu: 'Abrir menu',
    openMenuUnread: 'Abrir menu, {count} mensagens não lidas',
    unreadMessage: '{count} mensagem não lida',
    unreadMessages: '{count} mensagens não lidas',
  },
  header: { welcome: 'Bem-vindo de volta!', clientAccount: 'Conta de cliente' },
  profile: {
    title: 'Perfil',
    subtitle: 'Gerencie seus dados pessoais e sua senha',
    loading: 'Carregando seu perfil...',
    loadFailed: 'Não foi possível carregar seu perfil.',
    personalDetails: 'Dados pessoais',
    changePassword: 'Alterar senha',
    changePasswordDescription:
      'Alterar sua senha encerra a sessão em todos os seus outros dispositivos.',
    passwordUpdated: 'Senha atualizada. A sessão foi encerrada nos seus outros dispositivos.',
  },
};
