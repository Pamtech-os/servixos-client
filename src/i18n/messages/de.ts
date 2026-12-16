import type { Messages } from './en';

export const DE_MESSAGES: Messages = {
  common: { tryAgain: 'Erneut versuchen', client: 'Kunde' },
  language: {
    title: 'Sprache',
    description:
      'Wähle die Sprache für dein Kundenportal. Sie gilt für dieses Portal, deine E-Mails und KI-Antworten – nur für dein Konto.',
    label: 'Portalsprache',
    updated: 'Sprache aktualisiert',
    failed: 'Die Sprache konnte nicht geändert werden. Bitte versuche es erneut.',
  },
  nav: {
    dashboard: 'Dashboard',
    invoices: 'Rechnungen',
    files: 'Dateien',
    contracts: 'Verträge',
    jobs: 'Aufträge',
    messages: 'Nachrichten',
    contacts: 'Kontakte',
    profile: 'Profil',
    security: 'Sicherheit',
  },
  sidebar: {
    portalName: 'Kundenportal',
    lightMode: 'Heller Modus',
    darkMode: 'Dunkler Modus',
    signOut: 'Abmelden',
    openMenu: 'Menü öffnen',
    openMenuUnread: 'Menü öffnen, {count} ungelesene Nachrichten',
    unreadMessage: '{count} ungelesene Nachricht',
    unreadMessages: '{count} ungelesene Nachrichten',
  },
  header: { welcome: 'Willkommen zurück!', clientAccount: 'Kundenkonto' },
  profile: {
    title: 'Profil',
    subtitle: 'Verwalte deine persönlichen Daten und dein Passwort',
    loading: 'Profil wird geladen...',
    loadFailed: 'Dein Profil konnte nicht geladen werden.',
    personalDetails: 'Persönliche Daten',
    changePassword: 'Passwort ändern',
    changePasswordDescription:
      'Wenn du dein Passwort änderst, wirst du auf allen anderen Geräten abgemeldet.',
    passwordUpdated: 'Passwort aktualisiert. Du wurdest auf deinen anderen Geräten abgemeldet.',
  },
};
