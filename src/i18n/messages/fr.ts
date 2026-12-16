import type { Messages } from './en';

export const FR_MESSAGES: Messages = {
  common: { tryAgain: 'Réessayer', client: 'Client' },
  language: {
    title: 'Langue',
    description:
      "Choisissez la langue de votre portail client. Elle s'applique à ce portail, à vos e-mails et aux réponses de l'IA, pour votre compte uniquement.",
    label: 'Langue du portail',
    updated: 'Langue mise à jour',
    failed: 'Impossible de changer la langue. Veuillez réessayer.',
  },
  nav: {
    dashboard: 'Tableau de bord',
    invoices: 'Factures',
    files: 'Fichiers',
    contracts: 'Contrats',
    jobs: 'Chantiers',
    messages: 'Messages',
    contacts: 'Contacts',
    profile: 'Profil',
    security: 'Sécurité',
  },
  sidebar: {
    portalName: 'Portail client',
    lightMode: 'Mode clair',
    darkMode: 'Mode sombre',
    signOut: 'Se déconnecter',
    openMenu: 'Ouvrir le menu',
    openMenuUnread: 'Ouvrir le menu, {count} messages non lus',
    unreadMessage: '{count} message non lu',
    unreadMessages: '{count} messages non lus',
  },
  header: { welcome: 'Bon retour !', clientAccount: 'Compte client' },
  profile: {
    title: 'Profil',
    subtitle: 'Gérez vos informations personnelles et votre mot de passe',
    loading: 'Chargement de votre profil...',
    loadFailed: 'Impossible de charger votre profil.',
    personalDetails: 'Informations personnelles',
    changePassword: 'Modifier le mot de passe',
    changePasswordDescription:
      'Changer votre mot de passe vous déconnecte de tous vos autres appareils.',
    passwordUpdated: 'Mot de passe mis à jour. Vous avez été déconnecté de vos autres appareils.',
  },
};
