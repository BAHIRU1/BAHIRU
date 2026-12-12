const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export class GmailAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GmailAuthError';
    this.status = status;
  }
}

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId: string;
}

export interface GmailLabel {
  id: string;
  name: string;
  type: 'system' | 'user';
  messagesTotal?: number;
  messagesUnread?: number;
}

export interface GmailMessage {
  id: string;
  threadId: string;
  labelIds: string[];
  snippet: string;
  internalDate: string;
  subject: string;
  from: string;
  to: string;
  dateHeader: string;
  messageIdHeader: string;
  textBody: string;
  htmlBody: string;
  isUnread: boolean;
  isStarred: boolean;
}

export interface GmailDraft {
  id: string;
  message: GmailMessage;
}

export interface GmailVacationSettings {
  enableAutoReply: boolean;
  responseSubject?: string;
  responseBodyPlainText?: string;
  restrictToContacts?: boolean;
  restrictToDomain?: boolean;
}

function decodeBase64UrlUtf8(data?: string): string {
  if (!data) return '';
  try {
    const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeRfc2047Subject(subject: string): string {
  if (/^[\x20-\x7E]*$/.test(subject)) {
    return subject;
  }
  const bytes = new TextEncoder().encode(subject);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function sanitizeHeaderValue(val: string): string {
  return val.replace(/[\r\n]+/g, ' ').trim();
}

function buildRawMimeEmail(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
  inReplyTo?: string;
  references?: string;
}): string {
  const headers: string[] = [
    `To: ${sanitizeHeaderValue(params.to)}`,
    ...(params.cc?.trim() ? [`Cc: ${sanitizeHeaderValue(params.cc)}`] : []),
    `Subject: ${encodeRfc2047Subject(sanitizeHeaderValue(params.subject))}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];

  if (params.inReplyTo?.trim()) {
    headers.push(`In-Reply-To: ${sanitizeHeaderValue(params.inReplyTo)}`);
  }
  if (params.references?.trim()) {
    headers.push(`References: ${sanitizeHeaderValue(params.references)}`);
  }

  const raw = `${headers.join('\r\n')}\r\n\r\n${params.body}`;
  return encodeBase64UrlUtf8(raw);
}

interface RawGmailPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: RawGmailPart[];
}

interface RawGmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: Array<{ name: string; value: string }>;
    mimeType?: string;
    body?: { data?: string };
    parts?: RawGmailPart[];
  };
}

function extractPartBodies(
  part: RawGmailPart | undefined,
  acc: { text: string[]; html: string[] }
): void {
  if (!part) return;
  if (part.mimeType === 'text/plain' && part.body?.data) {
    acc.text.push(decodeBase64UrlUtf8(part.body.data));
  } else if (part.mimeType === 'text/html' && part.body?.data) {
    acc.html.push(decodeBase64UrlUtf8(part.body.data));
  }
  if (part.parts) {
    for (const child of part.parts) {
      extractPartBodies(child, acc);
    }
  }
}

function parseRawGmailMessage(raw: RawGmailMessage): GmailMessage {
  const headers = raw.payload?.headers ?? [];
  const getHeader = (target: string) =>
    headers.find((h) => h.name.toLowerCase() === target.toLowerCase())?.value ?? '';

  const bodies = { text: [] as string[], html: [] as string[] };
  extractPartBodies(raw.payload, bodies);

  const labelIds = raw.labelIds ?? [];
  const textBody = bodies.text.join('\n').trim();
  const htmlBody = bodies.html.join('\n').trim();

  return {
    id: raw.id,
    threadId: raw.threadId,
    labelIds,
    snippet: raw.snippet ?? '',
    internalDate: raw.internalDate ?? '',
    subject: getHeader('Subject') || '(No Subject)',
    from: getHeader('From') || '—',
    to: getHeader('To') || '—',
    dateHeader: getHeader('Date') || '',
    messageIdHeader: getHeader('Message-ID') || '',
    textBody: textBody || (htmlBody ? htmlBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : raw.snippet ?? ''),
    htmlBody,
    isUnread: labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
  };
}

async function gmailFetch<T>(
  accessToken: string,
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    const errText = await res.text().catch(() => 'Authorization error');
    throw new GmailAuthError(errText, res.status);
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const msg =
      errBody?.error?.message || `Gmail API request failed (${res.status})`;
    throw new Error(msg);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export async function getGmailProfile(accessToken: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>(accessToken, '/profile');
}

export async function listGmailLabels(accessToken: string): Promise<GmailLabel[]> {
  const data = await gmailFetch<{ labels?: Array<{ id: string; name: string; type: 'system' | 'user' }> }>(
    accessToken,
    '/labels'
  );
  const rawLabels = data.labels ?? [];
  const priorityIds = ['INBOX', 'STARRED', 'SENT', 'DRAFT', 'TRASH'];
  const priority = rawLabels.filter((l) => priorityIds.includes(l.id));
  const userLabels = rawLabels.filter((l) => l.type === 'user').slice(0, 12);
  const combined = [...priority, ...userLabels];

  const detailed = await Promise.all(
    combined.map(async (lbl) => {
      try {
        return await gmailFetch<GmailLabel>(accessToken, `/labels/${encodeURIComponent(lbl.id)}`);
      } catch {
        return lbl as GmailLabel;
      }
    })
  );

  return detailed;
}

export async function createGmailLabel(accessToken: string, name: string): Promise<GmailLabel> {
  return gmailFetch<GmailLabel>(accessToken, '/labels', {
    method: 'POST',
    body: JSON.stringify({
      name: name.trim(),
      labelListVisibility: 'labelShow',
      messageListVisibility: 'show',
    }),
  });
}

export async function listGmailMessages(
  accessToken: string,
  params: { labelId?: string; query?: string; maxResults?: number } = {}
): Promise<GmailMessage[]> {
  const qs = new URLSearchParams();
  qs.set('maxResults', String(params.maxResults ?? 20));
  if (params.labelId && params.labelId !== 'ALL') {
    qs.append('labelIds', params.labelId);
  }
  if (params.query?.trim()) {
    qs.set('q', params.query.trim());
  }

  const list = await gmailFetch<{ messages?: Array<{ id: string; threadId: string }> }>(
    accessToken,
    `/messages?${qs.toString()}`
  );

  const refs = list.messages ?? [];
  if (refs.length === 0) return [];

  const fullMessages = await Promise.all(
    refs.map((ref) =>
      gmailFetch<RawGmailMessage>(accessToken, `/messages/${encodeURIComponent(ref.id)}?format=full`)
    )
  );

  return fullMessages.map(parseRawGmailMessage);
}

export async function listGmailDrafts(accessToken: string): Promise<GmailDraft[]> {
  const list = await gmailFetch<{ drafts?: Array<{ id: string; message: { id: string } }> }>(
    accessToken,
    '/drafts?maxResults=15'
  );
  const refs = list.drafts ?? [];
  if (refs.length === 0) return [];

  const detailed = await Promise.all(
    refs.map((ref) =>
      gmailFetch<{ id: string; message: RawGmailMessage }>(
        accessToken,
        `/drafts/${encodeURIComponent(ref.id)}?format=full`
      )
    )
  );

  return detailed.map((d) => ({
    id: d.id,
    message: parseRawGmailMessage(d.message),
  }));
}

export async function sendGmailMessage(
  accessToken: string,
  payload: {
    to: string;
    cc?: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
    references?: string;
  }
): Promise<{ id: string; threadId: string }> {
  const raw = buildRawMimeEmail(payload);
  return gmailFetch<{ id: string; threadId: string }>(accessToken, '/messages/send', {
    method: 'POST',
    body: JSON.stringify({
      raw,
      ...(payload.threadId ? { threadId: payload.threadId } : {}),
    }),
  });
}

export async function createGmailDraft(
  accessToken: string,
  payload: {
    to: string;
    cc?: string;
    subject: string;
    body: string;
    threadId?: string;
  }
): Promise<{ id: string }> {
  const raw = buildRawMimeEmail(payload);
  return gmailFetch<{ id: string }>(accessToken, '/drafts', {
    method: 'POST',
    body: JSON.stringify({
      message: {
        raw,
        ...(payload.threadId ? { threadId: payload.threadId } : {}),
      },
    }),
  });
}

export async function sendGmailDraft(
  accessToken: string,
  draftId: string
): Promise<{ id: string; threadId: string }> {
  return gmailFetch<{ id: string; threadId: string }>(accessToken, '/drafts/send', {
    method: 'POST',
    body: JSON.stringify({ id: draftId }),
  });
}

export async function deleteGmailDraft(accessToken: string, draftId: string): Promise<void> {
  await gmailFetch<void>(accessToken, `/drafts/${encodeURIComponent(draftId)}`, {
    method: 'DELETE',
  });
}

export async function modifyGmailMessageLabels(
  accessToken: string,
  messageId: string,
  addLabelIds: string[],
  removeLabelIds: string[]
): Promise<GmailMessage> {
  const raw = await gmailFetch<RawGmailMessage>(
    accessToken,
    `/messages/${encodeURIComponent(messageId)}/modify`,
    {
      method: 'POST',
      body: JSON.stringify({ addLabelIds, removeLabelIds }),
    }
  );
  return parseRawGmailMessage(raw);
}

export async function trashGmailMessage(
  accessToken: string,
  messageId: string
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
  });
}

export async function untrashGmailMessage(
  accessToken: string,
  messageId: string
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/untrash`, {
    method: 'POST',
  });
}

export async function deleteGmailMessagePermanently(
  accessToken: string,
  messageId: string
): Promise<void> {
  await gmailFetch<void>(accessToken, `/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
}

export async function getVacationSettings(
  accessToken: string
): Promise<GmailVacationSettings> {
  return gmailFetch<GmailVacationSettings>(accessToken, '/settings/vacation');
}

export async function updateVacationSettings(
  accessToken: string,
  settings: GmailVacationSettings
): Promise<GmailVacationSettings> {
  return gmailFetch<GmailVacationSettings>(accessToken, '/settings/vacation', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
