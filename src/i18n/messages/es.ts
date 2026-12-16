import type { Messages } from './en';

export const ES_MESSAGES: Messages = {
  common: { tryAgain: 'Reintentar', client: 'Cliente' },
  language: {
    title: 'Idioma',
    description:
      'Elige el idioma de tu portal de cliente. Se aplica a este portal, a tus correos y a las respuestas de la IA, solo en tu cuenta.',
    label: 'Idioma del portal',
    updated: 'Idioma actualizado',
    failed: 'No se pudo cambiar el idioma. Inténtalo de nuevo.',
  },
  nav: {
    dashboard: 'Panel',
    invoices: 'Facturas',
    files: 'Archivos',
    contracts: 'Contratos',
    jobs: 'Trabajos',
    messages: 'Mensajes',
    contacts: 'Contactos',
    profile: 'Perfil',
    security: 'Seguridad',
  },
  sidebar: {
    portalName: 'Portal de clientes',
    lightMode: 'Modo claro',
    darkMode: 'Modo oscuro',
    signOut: 'Cerrar sesión',
    openMenu: 'Abrir menú',
    openMenuUnread: 'Abrir menú, {count} mensajes sin leer',
    unreadMessage: '{count} mensaje sin leer',
    unreadMessages: '{count} mensajes sin leer',
  },
  header: { welcome: '¡Bienvenido de nuevo!', clientAccount: 'Cuenta de cliente' },
  profile: {
    title: 'Perfil',
    subtitle: 'Gestiona tus datos personales y tu contraseña',
    loading: 'Cargando tu perfil...',
    loadFailed: 'No se pudo cargar tu perfil.',
    personalDetails: 'Datos personales',
    changePassword: 'Cambiar contraseña',
    changePasswordDescription:
      'Al cambiar tu contraseña se cerrará la sesión en tus otros dispositivos.',
    passwordUpdated: 'Contraseña actualizada. Se cerró la sesión en tus otros dispositivos.',
  },
};
