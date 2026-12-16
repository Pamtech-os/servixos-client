type Stringify<T> = { [K in keyof T]: T[K] extends string ? string : Stringify<T[K]> };

/** English is the source of truth: every other language must match its shape. */
export const EN_MESSAGES = {
  common: {
    tryAgain: 'Try again',
    client: 'Client',
  },
  language: {
    title: 'Language',
    description:
      'Choose the language for your client portal. It applies to this portal, your emails and AI replies, for your account only.',
    label: 'Portal language',
    updated: 'Language updated',
    failed: 'Couldn’t change the language. Please try again.',
  },
  nav: {
    dashboard: 'Dashboard',
    invoices: 'Invoices',
    files: 'Files',
    contracts: 'Contracts',
    jobs: 'Jobs',
    messages: 'Messages',
    contacts: 'Contacts',
    profile: 'Profile',
    security: 'Security',
  },
  sidebar: {
    portalName: 'Client Portal',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    signOut: 'Sign Out',
    openMenu: 'Open menu',
    openMenuUnread: 'Open menu, {count} unread messages',
    unreadMessage: '{count} unread message',
    unreadMessages: '{count} unread messages',
  },
  header: {
    welcome: 'Welcome back!',
    clientAccount: 'Client Account',
  },
  profile: {
    title: 'Profile',
    subtitle: 'Manage your personal details and password',
    loading: 'Loading your profile...',
    loadFailed: 'Couldn’t load your profile.',
    personalDetails: 'Personal details',
    changePassword: 'Change password',
    changePasswordDescription: 'Changing your password signs you out on all your other devices.',
    passwordUpdated: 'Password updated. You’ve been signed out on your other devices.',
  },
};

export type Messages = Stringify<typeof EN_MESSAGES>;
