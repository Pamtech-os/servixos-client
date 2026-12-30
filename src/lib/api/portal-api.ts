import { isLanguage, type Language } from '@/i18n/languages';
import { currentLanguage } from '@/i18n/I18nProvider';
import { fromMinorUnits } from '@/lib/money';
import {
  clientAuthApi,
  clientPortalApi,
  publicBookingApi,
  publicPayApi,
  ApiError,
  type ApiMeta,
  type ClientActivity,
  type ClientContract,
  type ClientConversation,
  type ClientConversationMessage,
  type ClientFile,
  type ClientInvoice,
  type ClientInvoiceFilter,
  type ClientJob,
  type ClientJobDetail,
  type ClientJobFilter,
  type ClientProfileDetails,
  type ClientProfileUpdateInput,
  type ClientEmailChangeRequestInput,
  type ClientReview,
  type ClientSubmitReviewInput,
  type ClientTwoFactorDisableInput,
  type ClientTwoFactorSetup,
  type ClientTwoFactorStatus,
  type ContractSignatureInput,
} from '@/lib/api/client-api';

export type {
  ClientInvoiceFilter,
  ClientJobFilter,
  ApiMeta,
  ClientProfileUpdateInput as PortalProfileUpdateInput,
  ClientEmailChangeRequestInput as PortalEmailChangeRequestInput,
} from '@/lib/api/client-api';
export type {
  ClientInvoiceDetail as PortalInvoiceDetail,
  PayableInvoice,
} from '@/lib/api/client-api';
export { SortOrder, ClientInvoiceSortBy } from '@/lib/api/client-api';

export interface PortalInvoice {
  id: string;
  invoiceNumber: string;
  issuedDate: string;
  dueDate: string;
  amount: number;
  /** ISO 4217 code the business bills in. */
  currency: string;
  status: 'paid' | 'partial' | 'unpaid';
}

export interface PortalFile {
  id: string;
  filename: string;
  format: 'pdf' | 'doc' | 'docx' | 'xlsx' | 'png' | 'jpg';
  filesize: string;
  generatedDate: string;
  paymentStatus?: 'pending' | 'partial' | 'paid';
  version?: number;
  latest?: boolean;
}

export interface PortalContract {
  id: string;
  name: string;
  dateSent: string;
  amount: number;
  /** ISO 4217 code the business bills in, e.g. "NGN". */
  currency: string;
  status: 'signed' | 'awaiting_signature' | 'expired' | 'cancelled';
  content: string;
}

export interface PortalMessageAttachment {
  url: string;
  fileName?: string;
  mimeType?: string;
}

export interface PortalMessage {
  id: string;
  sender: 'client' | 'business';
  senderName: string;
  content: string;
  attachments: PortalMessageAttachment[];
  timestamp: Date;
  providerId: string;
}

export interface PortalConversation {
  id: string;
  providerId: string;
  businessName: string;
  supportEmail: string;
  avatarInitials: string;
  lastMessageContent: string;
  lastMessageAt: Date | null;
  clientUnreadCount: number;
}

export interface ServiceProvider {
  id: string;
  businessName: string;
  supportEmail: string;
  phone: string;
  address: string;
}

export interface PortalActivity {
  id: string;
  description: string;
  date: string;
  type: 'invoice' | 'payment' | 'contract' | 'file' | 'message';
}

export interface PortalDashboardData {
  outstandingBalance: number;
  totalPaid: number;
  pendingContracts: number;
  activities: PortalActivity[];
}

export interface PortalJob {
  id: string;
  title: string;
  description?: string;
  scheduledDate: string;
  location?: string;
  price?: number;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
}

export interface PortalJobDetail extends PortalJob {
  notes?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface PortalReview {
  id: string;
  businessId: string;
  clientId: string;
  jobId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
}

// The dashboard totals carry no currency and the API still counts them as cents.
const fromDashboardMinorUnits = (amount: number): number => amount / 100;

const toDateLabel = (value: string | undefined): string => {
  if (!value) return '--';

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '--';

  return parsed.toISOString().slice(0, 10);
};

const toActivityLabel = (value: string): string => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toISOString().slice(0, 10);
};

const formatBytes = (bytes: number): string => {
  if (bytes <= 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  const fixed = size >= 10 ? size.toFixed(0) : size.toFixed(1);
  return `${fixed} ${units[unitIndex]}`;
};

const mapJob = (job: ClientJob): PortalJob => ({
  id: job.id,
  title: job.title,
  description: job.description,
  scheduledDate: toDateLabel(job.scheduledDate),
  location: job.location,
  // Jobs come in major units (unlike invoices and contracts).
  price: typeof job.price === 'number' ? job.price : undefined,
  status: job.status,
});

const mapJobDetail = (job: ClientJobDetail): PortalJobDetail => ({
  ...mapJob(job),
  notes: job.notes,
  startedAt: job.startedAt ? toDateLabel(job.startedAt) : undefined,
  completedAt: job.completedAt ? toDateLabel(job.completedAt) : undefined,
});

const mapReview = (review: ClientReview): PortalReview => ({
  id: review._id,
  businessId: review.businessId,
  clientId: review.clientId,
  jobId: review.jobId,
  rating: review.rating,
  comment: review.comment,
});

const defaultContractContent = (contractName: string) =>
  `${contractName}\n\nThe contract body was not returned in the list payload. Please contact your service provider for the detailed document.`;

const mapInvoice = (invoice: ClientInvoice): PortalInvoice => ({
  id: invoice.id,
  invoiceNumber: invoice.invoiceNumber,
  issuedDate: toDateLabel(invoice.issuedDate),
  dueDate: toDateLabel(invoice.dueDate),
  amount: fromMinorUnits(invoice.amount, invoice.currency),
  currency: invoice.currency,
  status: invoice.status,
});

const mapContract = (contract: ClientContract): PortalContract => ({
  id: contract.id,
  name: contract.name,
  dateSent: toDateLabel(contract.dateSent),
  amount: fromMinorUnits(contract.amount, contract.currency),
  currency: contract.currency,
  status: contract.status,
  content: contract.content?.trim() || defaultContractContent(contract.name),
});

const mapActivity = (activity: ClientActivity): PortalActivity => ({
  id: activity.id,
  description: activity.description,
  date: toActivityLabel(activity.date),
  type: activity.type,
});

const mapFile = (file: ClientFile): PortalFile => ({
  id: file.id,
  filename: file.filename,
  format: file.format,
  filesize: formatBytes(file.filesizeBytes),
  generatedDate: toDateLabel(file.generatedDate),
  paymentStatus: file.paymentStatus,
  version: file.version,
  latest: file.latest,
});

const mapConversationsToProviders = (conversations: ClientConversation[]): ServiceProvider[] => {
  const dedupe = new Map<string, ServiceProvider>();

  conversations.forEach((conversation) => {
    const provider = conversation.serviceProvider;
    const existing = dedupe.get(provider.id);

    if (existing) return;

    dedupe.set(provider.id, {
      id: provider.id,
      businessName: provider.businessName,
      supportEmail: provider.supportEmail ?? '',
      phone: '',
      address: '',
    });
  });

  return Array.from(dedupe.values());
};

const mapConversation = (conversation: ClientConversation): PortalConversation => {
  const lastMessageAt = conversation.lastMessageAt ? new Date(conversation.lastMessageAt) : null;

  return {
    id: conversation.id,
    providerId: conversation.serviceProvider.id,
    businessName: conversation.serviceProvider.businessName,
    supportEmail: conversation.serviceProvider.supportEmail ?? '',
    avatarInitials: conversation.serviceProvider.avatarInitials,
    lastMessageContent: conversation.lastMessageContent,
    lastMessageAt: lastMessageAt && !Number.isNaN(lastMessageAt.getTime()) ? lastMessageAt : null,
    clientUnreadCount: conversation.clientUnreadCount,
  };
};

const mapConversationMessages = (
  providerId: string,
  messages: ClientConversationMessage[]
): PortalMessage[] => {
  return messages.map((message) => ({
    id: message.id,
    sender: message.sender,
    senderName: message.senderName,
    content: message.content ?? '',
    attachments: message.attachments ?? [],
    timestamp: new Date(message.createdAt),
    providerId,
  }));
};

export const getPortalDashboard = async (): Promise<PortalDashboardData> => {
  const dashboard = await clientPortalApi.getDashboard();

  return {
    outstandingBalance: fromDashboardMinorUnits(dashboard.outstandingBalance),
    totalPaid: fromDashboardMinorUnits(dashboard.totalPaid),
    pendingContracts: dashboard.pendingContractsCount,
    activities: dashboard.recentActivities.map(mapActivity),
  };
};

export const getPortalInvoices = async (filter?: ClientInvoiceFilter): Promise<PortalInvoice[]> => {
  const invoices = await clientPortalApi.listInvoices(filter);
  return invoices.map(mapInvoice);
};

export const getPortalJobs = async (
  filter?: ClientJobFilter
): Promise<{ jobs: PortalJob[]; meta?: ApiMeta }> => {
  const { jobs, meta } = await clientPortalApi.listJobs(filter);
  return { jobs: jobs.map(mapJob), meta };
};

export const getPortalJob = async (jobId: string): Promise<PortalJobDetail> => {
  const job = await clientPortalApi.getJob(jobId);
  return mapJobDetail(job);
};

export const getPortalJobReview = async (jobId: string): Promise<PortalReview | null> => {
  try {
    const review = await clientPortalApi.getJobReview(jobId);
    return mapReview(review);
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) return null;
    throw error;
  }
};

export const submitPortalJobReview = async (
  jobId: string,
  input: ClientSubmitReviewInput
): Promise<PortalReview> => {
  const review = await clientPortalApi.submitJobReview(jobId, input);
  return mapReview(review);
};

export const getPortalNotifications = () => clientPortalApi.listNotifications();

export const markPortalNotificationRead = (id: string) => clientPortalApi.markNotificationRead(id);

export const markAllPortalNotificationsRead = () => clientPortalApi.markAllNotificationsRead();

export const getPortalPendingReviews = () => clientPortalApi.listPendingReviews();

export const getPortalFiles = async (): Promise<PortalFile[]> => {
  const files = await clientPortalApi.listFiles();
  return files.map(mapFile);
};

export const getPortalFileDownloadUrl = async (fileId: string): Promise<string> => {
  const data = await clientPortalApi.getFileDownloadUrl(fileId);
  return data.downloadUrl;
};

export const getPortalContracts = async (): Promise<PortalContract[]> => {
  const contracts = await clientPortalApi.listContracts();
  return contracts.map(mapContract);
};

/** One contract with its full body, for reading before signing. */
export const getPortalContract = async (contractId: string): Promise<PortalContract> => {
  return mapContract(await clientPortalApi.getContract(contractId));
};

/** "NGN 450,000.00", in the business's own currency. */
export const formatContractAmount = (amount: number, currency: string): string => {
  try {
    return new Intl.NumberFormat(currentLanguage(), { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString(currentLanguage(), { minimumFractionDigits: 2 })}`;
  }
};

export const signPortalContract = async (
  contractId: string,
  signature: ContractSignatureInput
): Promise<{ id: string; status: 'signed'; signedAt: string }> => {
  return clientPortalApi.signContract(contractId, signature);
};

export const getPortalConversations = async (): Promise<PortalConversation[]> => {
  const conversations = await clientPortalApi.listConversations();
  return conversations.map(mapConversation);
};

export const getPortalMessages = async (): Promise<PortalMessage[]> => {
  const conversations = await clientPortalApi.listConversations();

  const messageResults = await Promise.all(
    conversations.map(async (conversation) => {
      const rows = await clientPortalApi.listConversationMessages(conversation.serviceProvider.id);
      return mapConversationMessages(conversation.serviceProvider.id, rows);
    })
  );

  return messageResults.flat();
};

export const getServiceProviders = async (): Promise<ServiceProvider[]> => {
  try {
    const contacts = await clientPortalApi.listContacts();

    return contacts.map((contact) => ({
      id: contact.id,
      businessName: contact.businessName,
      supportEmail: contact.supportEmail ?? '',
      phone: contact.phone ?? '',
      address: contact.address ?? '',
    }));
  } catch {
    const conversations = await clientPortalApi.listConversations();
    return mapConversationsToProviders(conversations);
  }
};

export const getPortalActivities = async (): Promise<PortalActivity[]> => {
  const activities = await clientPortalApi.listActivities();
  return activities.map(mapActivity);
};

export const markConversationRead = async (providerId: string): Promise<void> => {
  await clientPortalApi.markConversationRead(providerId);
};

export type PortalTwoFactorStatus = ClientTwoFactorStatus;
export type PortalTwoFactorSetup = ClientTwoFactorSetup;

export const getPortalTwoFactorStatus = (): Promise<PortalTwoFactorStatus> =>
  clientAuthApi.getTwoFactorStatus();

export const startPortalTwoFactorSetup = (password: string): Promise<PortalTwoFactorSetup> =>
  clientAuthApi.setupTwoFactor(password);

export const enablePortalTwoFactor = (code: string): Promise<string[]> =>
  clientAuthApi.enableTwoFactor(code);

export const disablePortalTwoFactor = (input: ClientTwoFactorDisableInput): Promise<void> =>
  clientAuthApi.disableTwoFactor(input);

export const regeneratePortalRecoveryCodes = (code: string): Promise<string[]> =>
  clientAuthApi.regenerateRecoveryCodes(code);

export interface PortalProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  /** E.164, or null when the client has none. */
  phone: string | null;
  avatarUrl: string | null;
  isEmailVerified: boolean;
  /** Localised date and time, or null when the client has never signed in. */
  lastLoginAt: string | null;
  serviceProvider: { id: string; businessName: string };
  language: Language | null;
}

const toDateTimeLabel = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? null
    : parsed.toLocaleString(currentLanguage(), { dateStyle: 'medium', timeStyle: 'short' });
};

const mapProfile = (profile: ClientProfileDetails): PortalProfile => {
  const firstName = profile.firstName ?? '';
  const lastName = profile.lastName ?? '';

  return {
    id: profile.id,
    email: profile.email,
    firstName,
    lastName,
    fullName: [firstName, lastName].filter(Boolean).join(' '),
    phone: profile.phone?.trim() || null,
    avatarUrl: profile.avatarUrl ?? null,
    isEmailVerified: Boolean(profile.isEmailVerified),
    lastLoginAt: toDateTimeLabel(profile.lastLoginAt),
    serviceProvider: {
      id: profile.serviceProvider?.id ?? '',
      businessName: profile.serviceProvider?.businessName ?? '',
    },
    language: isLanguage(profile.language) ? profile.language : null,
  };
};

/** Saves the client's own language. */
export const updatePortalLanguage = (language: Language) =>
  clientPortalApi.updateLanguage(language);

export const getPortalProfile = async (): Promise<PortalProfile> =>
  mapProfile(await clientPortalApi.getProfile());

export const updatePortalProfile = async (
  input: ClientProfileUpdateInput
): Promise<PortalProfile> => mapProfile(await clientPortalApi.updateProfile(input));

export const requestPortalEmailChange = (input: ClientEmailChangeRequestInput): Promise<void> =>
  clientPortalApi.requestEmailChange(input);

export const confirmPortalEmailChange = async (code: string): Promise<PortalProfile> =>
  mapProfile(await clientPortalApi.confirmEmailChange(code));

export interface PortalBookingConfirmation {
  businessName: string;
  service: string;
  /** Localised date and time, or null when the server sent none. */
  requestedDate: string | null;
  clientEmail: string;
  hasAccount: boolean;
}

// Invoice detail and payments keep minor units; format them with `formatMinorAmount`.

export const getPortalInvoice = (id: string) => clientPortalApi.getInvoice(id);

/** Returns the Stripe Checkout URL. `amount` is in minor units; omitted pays the whole balance. */
export const startPortalInvoicePayment = async (id: string, amount?: number): Promise<string> =>
  (await clientPortalApi.payInvoice(id, amount)).url;

export const getPayableInvoice = (token: string) => publicPayApi.get(token);

/** After Stripe's return: records the payment without waiting for the webhook. */
export const confirmPayLinkPayment = (token: string, sessionId: string) =>
  publicPayApi.confirm(token, sessionId);

/** After Stripe's return to a portal invoice: records the payment without waiting for the webhook. */
export const confirmPortalInvoicePayment = (id: string, sessionId: string) =>
  clientPortalApi.confirmInvoicePayment(id, sessionId);

/** Returns the Stripe Checkout URL. `amount` is in minor units; omitted pays the whole balance. */
export const startPayLinkCheckout = async (token: string, amount?: number): Promise<string> =>
  (await publicPayApi.checkout(token, amount)).url;

export const confirmBookingEmail = async (token: string): Promise<PortalBookingConfirmation> => {
  const result = await publicBookingApi.confirmEmail(token);
  return {
    businessName: result.businessName ?? '',
    service: result.service ?? '',
    requestedDate: toDateTimeLabel(result.requestedDate),
    clientEmail: result.clientEmail ?? '',
    hasAccount: result.hasAccount === true,
  };
};
