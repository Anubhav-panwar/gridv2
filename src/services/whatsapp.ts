import { request } from '../lib/api';

export interface WhatsappTemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS';
  format?: string;
  text?: string;
}

export interface WhatsappTemplate {
  id: string;
  name: string;
  language: string;
  category: string;
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | string;
  components?: WhatsappTemplateComponent[];
  rejectedReason?: string | null;
  syncedAt?: string | null;
}

export interface WhatsappConversation {
  id: string;
  contactId?: string;
  contactName?: string;
  phoneNumber?: string;
  status?: 'open' | 'resolved' | string;
  unreadCount?: number;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  serviceWindowExpiresAt?: string;
  assignedTo?: string | null;
  linkedLeadId?: string | null;
}

export interface WhatsappMessage {
  id: string;
  conversationId?: string;
  direction: 'inbound' | 'outbound';
  messageType?: string;
  content?: string;
  templateName?: string;
  status?: 'queued' | 'accepted' | 'sent' | 'delivered' | 'read' | 'failed' | string;
  failureReason?: string | null;
  createdAt?: string;
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  phoneNumber?: string;
  contactName?: string;
  media?: { filename?: string; mimeType?: string } | null;
}

export interface WhatsappContact {
  id: string;
  displayName?: string;
  profileName?: string;
  phoneNumber?: string;
  phoneDigits?: string;
  consentStatus?: 'opted_in' | 'opted_out' | 'unknown' | string;
  optedOut?: boolean;
  linkedLeadId?: string | null;
  updatedAt?: string;
}

export async function listWhatsappConversations(params: {
  search?: string;
  filter?: string;
  limit?: number;
  page?: number;
} = {}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.filter) qs.set('filter', params.filter);
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.page) qs.set('page', String(params.page));
  const q = qs.toString();
  return request<{
    items: WhatsappConversation[];
    total: number;
    totalUnread: number;
    showInSidebar?: boolean;
  }>(`/whatsapp/conversations${q ? `?${q}` : ''}`);
}

export async function getWhatsappConversation(id: string) {
  return request<{
    conversation: WhatsappConversation;
    contact: WhatsappContact | null;
    messages: WhatsappMessage[];
  }>(`/whatsapp/conversations/${encodeURIComponent(id)}`);
}

export async function markWhatsappConversationRead(id: string) {
  return request(`/whatsapp/conversations/${encodeURIComponent(id)}/read`, { method: 'POST' });
}

export async function updateWhatsappConversation(id: string, body: Record<string, unknown>) {
  return request(`/whatsapp/conversations/${encodeURIComponent(id)}`, { method: 'PATCH', body });
}

export async function sendWhatsappConversationMessage(
  conversationId: string,
  body:
    | { type: 'text'; textBody: string }
    | { type: 'template'; templateName: string; languageCode?: string; components?: unknown[] },
) {
  return request(`/whatsapp/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    body,
  });
}

export async function sendWhatsappDirectMessage(body: {
  to: string;
  type: 'text' | 'template';
  textBody?: string;
  templateName?: string;
  languageCode?: string;
  components?: unknown[];
  sourceModule?: string;
  relatedEntityId?: string | null;
  relatedEntityType?: string | null;
}) {
  return request<{ status?: string; messageId?: string; providerMessageId?: string }>('/whatsapp/messages/send', {
    method: 'POST',
    body,
  });
}

export async function retryWhatsappMessage(messageId: string) {
  return request(`/whatsapp/messages/${encodeURIComponent(messageId)}/retry`, { method: 'POST' });
}

export async function listWhatsappContacts(params: { search?: string; consentStatus?: string } = {}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.consentStatus) qs.set('consentStatus', params.consentStatus);
  const q = qs.toString();
  return request<{ items: WhatsappContact[] }>(`/whatsapp/contacts${q ? `?${q}` : ''}`);
}

export async function upsertWhatsappContact(body: {
  displayName?: string;
  phone: string;
  consentStatus?: string;
  optedOut?: boolean;
}) {
  return request('/whatsapp/contacts', { method: 'POST', body });
}

export async function listWhatsappTemplates() {
  return request<{ items: WhatsappTemplate[] }>('/whatsapp/templates');
}

export async function syncWhatsappTemplates() {
  return request<{ synced?: number }>('/whatsapp/templates/sync', { method: 'POST' });
}

export async function listWhatsappHistory(params: { search?: string; direction?: string; status?: string } = {}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.direction) qs.set('direction', params.direction);
  if (params.status) qs.set('status', params.status);
  const q = qs.toString();
  return request<{ items: WhatsappMessage[] }>(`/whatsapp/history${q ? `?${q}` : ''}`);
}
