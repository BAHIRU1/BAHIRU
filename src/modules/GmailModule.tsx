import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Check,
  FileEdit,
  Inbox,
  LogOut,
  Mail,
  MailOpen,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings,
  Star,
  Tag,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { useERP } from '../context/ERPContext';
import { t } from '../i18n/translations';
import { ModuleHeader } from '../components/UIPrimitives';
import {
  clearCachedAccessToken,
  getAccessToken,
  googleSignIn,
  initGoogleAuth,
  logoutGoogle,
} from '../services/googleAuth';
import {
  createGmailDraft,
  createGmailLabel,
  deleteGmailDraft,
  deleteGmailMessagePermanently,
  getGmailProfile,
  getVacationSettings,
  GmailAuthError,
  GmailDraft,
  GmailLabel,
  GmailMessage,
  GmailProfile,
  GmailVacationSettings,
  listGmailDrafts,
  listGmailLabels,
  listGmailMessages,
  modifyGmailMessageLabels,
  sendGmailDraft,
  sendGmailMessage,
  trashGmailMessage,
  untrashGmailMessage,
  updateVacationSettings,
} from '../services/gmailService';

interface PendingConfirmation {
  title: string;
  description: string;
  details: string[];
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

function GoogleSignInButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="gsi-material-button"
    >
      <div className="gsi-material-button-state" />
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            className="block"
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </div>
        <span className="gsi-material-button-contents">Sign in with Google</span>
        <span className="hidden">Sign in with Google</span>
      </div>
    </button>
  );
}

const SYSTEM_LABEL_MAP: Record<string, { am: string; en: string }> = {
  INBOX: { am: 'ገቢ መልዕክቶች (Inbox)', en: 'Inbox' },
  STARRED: { am: 'ኮከብ የተደረጉ (Starred)', en: 'Starred' },
  SENT: { am: 'የተላኩ (Sent)', en: 'Sent' },
  DRAFT: { am: 'ረቂቆች (Drafts)', en: 'Drafts' },
  TRASH: { am: 'መጣያ (Trash)', en: 'Trash' },
};

export function GmailModule() {
  const { state, lang, showToast } = useERP();

  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<GmailProfile | null>(null);
  const [labels, setLabels] = useState<GmailLabel[]>([]);
  const [activeLabelId, setActiveLabelId] = useState<string>('INBOX');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');

  const [messages, setMessages] = useState<GmailMessage[]>([]);
  const [drafts, setDrafts] = useState<GmailDraft[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessage | null>(null);
  const [viewMode, setViewMode] = useState<'reader' | 'compose' | 'settings'>('reader');
  const [bodyRenderMode, setBodyRenderMode] = useState<'text' | 'html'>('text');

  const [isLoadingData, setIsLoadingData] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Compose & Reply State
  const [composeTo, setComposeTo] = useState('');
  const [composeCc, setComposeCc] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [replyMeta, setReplyMeta] = useState<{
    threadId?: string;
    inReplyTo?: string;
    references?: string;
  }>({});

  // Label creation
  const [newLabelName, setNewLabelName] = useState('');

  // Vacation settings
  const [vacation, setVacation] = useState<GmailVacationSettings>({
    enableAutoReply: false,
    responseSubject: '',
    responseBodyPlainText: '',
    restrictToContacts: false,
  });

  // Mandatory confirmation dialog state for all mutating/destructive operations
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [isExecutingAction, setIsExecutingAction] = useState(false);

  const handleAuthFailure = useCallback(() => {
    clearCachedAccessToken();
    setAccessToken(null);
    setNeedsAuth(true);
  }, []);

  const loadMailbox = useCallback(
    async (
      tokenOverride?: string,
      labelOverride?: string,
      queryOverride?: string
    ) => {
      const tok = tokenOverride ?? accessToken ?? (await getAccessToken());
      if (!tok) {
        setNeedsAuth(true);
        return;
      }

      const targetLabel = labelOverride ?? activeLabelId;
      const targetQuery = queryOverride ?? activeQuery;

      setIsLoadingData(true);
      setApiError(null);
      try {
        const [prof, lbls, msgs, drfts] = await Promise.all([
          getGmailProfile(tok),
          listGmailLabels(tok),
          listGmailMessages(tok, {
            labelId: targetLabel === 'DRAFT' ? undefined : targetLabel,
            query: targetQuery,
            maxResults: 20,
          }),
          listGmailDrafts(tok),
        ]);

        setProfile(prof);
        setLabels(lbls);
        setDrafts(drfts);
        setMessages(msgs);

        if (targetLabel === 'DRAFT') {
          setSelectedMessage(drfts[0]?.message ?? null);
        } else if (msgs.length > 0) {
          setSelectedMessage((prev) =>
            prev ? msgs.find((m) => m.id === prev.id) ?? msgs[0] : msgs[0]
          );
        } else {
          setSelectedMessage(null);
        }
      } catch (err) {
        if (err instanceof GmailAuthError) {
          handleAuthFailure();
          setAuthError(
            t(
              lang,
              'የGmail መዳረሻ ፈቃድ ጊዜው አልፏል — እባክዎ እንደገና በGoogle ይግቡ።',
              'Gmail session expired or missing permission. Please sign in with Google again.'
            )
          );
        } else {
          setApiError(err instanceof Error ? err.message : 'Failed to load Gmail');
        }
      } finally {
        setIsLoadingData(false);
      }
    },
    [accessToken, activeLabelId, activeQuery, handleAuthFailure, lang]
  );

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedUser, tok) => {
        setUser(signedUser);
        setAccessToken(tok);
        setNeedsAuth(false);
        void loadMailbox(tok);
      },
      (firebaseUser) => {
        setUser(firebaseUser);
        setAccessToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, [loadMailbox]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
      showToast(
        t(
          lang,
          `Gmail ተገናኝቷል: ${result.user.email ?? ''}`,
          `Connected Gmail: ${result.user.email ?? ''}`
        )
      );
      await loadMailbox(result.accessToken);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Sign-in failed. Check popup settings.';
      setAuthError(message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutGoogle();
    setUser(null);
    setAccessToken(null);
    setProfile(null);
    setMessages([]);
    setDrafts([]);
    setLabels([]);
    setSelectedMessage(null);
    setNeedsAuth(true);
    showToast(t(lang, 'ከGmail ወጥተዋል', 'Signed out from Gmail'));
  };

  const handleOpenSettings = async () => {
    const tok = accessToken ?? (await getAccessToken());
    if (!tok) {
      handleAuthFailure();
      return;
    }
    setViewMode('settings');
    try {
      const vac = await getVacationSettings(tok);
      setVacation(vac);
    } catch (err) {
      if (err instanceof GmailAuthError) {
        handleAuthFailure();
      } else {
        setApiError(err instanceof Error ? err.message : 'Failed to load settings');
      }
    }
  };

  const handleApplyHrTemplate = (templateId: string) => {
    if (templateId === 'ec2020') {
      const plan = (state.recruitQuotaPlans ?? []).find((p) => p.fiscalYearEc === 2020) ?? state.recruitQuotaPlans?.[0];
      setComposeSubject(
        plan
          ? `የ${plan.fiscalYearEc} ዓ.ም (ዙር ${plan.intakeRound}) የምልምል ቅጥር ዕቅድ መመሪያ (${plan.totalTarget.toLocaleString()})`
          : 'የ2020 ዓ.ም የምልምል ቅጥር ዕቅድ መመሪያ'
      );
      setComposeBody(
        plan
          ? `ሰላምታ፣\n\nበ${plan.fiscalYearEc} ዓ.ም (ዙር ${plan.intakeRound}) ብሔራዊ የምልምል ቅጥር ዕቅድ መሰረት ጠቅላላ ${plan.totalTarget.toLocaleString()} ምልምሎች በ14ቱም ክልሎችና ዞኖች ተመዝነው በ4ቱም ማሰልጠኛ ማዕከላት (ሁርሶ፣ ጦላይ፣ ብር ሸለቆ፣ ብላቴ) በስብጥር እንዲመደቡ መመሪያ ተላልፏል።\n\nከሰላምታ ጋር፣\nየኢፌዴሪ መከላከያ ሰራዊት የሰው ሃብት ዋና መምሪያ`
          : ''
      );
    } else if (templateId === 'roster') {
      setComposeSubject(
        t(
          lang,
          `የሰው ሃብት ዝግጁነት ሪፖርት (${state.personnel.length} አባላት)`,
          `ENDF HR Readiness Summary (${state.personnel.length} Personnel)`
        )
      );
      setComposeBody(
        `ሰላምታ፣\n\nበአሁኑ ወቅት በዋና መዝገብ የተመዘገቡ አባላት ብዛት ${state.personnel.length}፣ የስራ ክፍሎች ${state.orgUnits.length}፣ እና የእድገት/ዝውውር ጥያቄዎች ${state.promotions.length + state.transfers.length} መሆናቸውን እናሳውቃለን።\n\nየመከላከያ ሰው ሃብት ዋና መምሪያ`
      );
    }
  };

  const handleStartCompose = () => {
    setComposeTo('');
    setComposeCc('');
    setComposeSubject('');
    setComposeBody('');
    setReplyMeta({});
    setViewMode('compose');
  };

  const handleStartReply = (msg: GmailMessage) => {
    setComposeTo(msg.from);
    setComposeCc('');
    setComposeSubject(msg.subject.startsWith('Re:') ? msg.subject : `Re: ${msg.subject}`);
    setComposeBody(`\n\n--- ${msg.dateHeader || 'Original Message'} ---\n${msg.textBody.slice(0, 800)}`);
    setReplyMeta({
      threadId: msg.threadId,
      inReplyTo: msg.messageIdHeader || undefined,
      references: msg.messageIdHeader || undefined,
    });
    setViewMode('compose');
  };

  const runConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setIsExecutingAction(true);
    try {
      await pendingConfirm.onConfirm();
      setPendingConfirm(null);
    } catch (err) {
      if (err instanceof GmailAuthError) {
        setPendingConfirm(null);
        handleAuthFailure();
      } else {
        setApiError(err instanceof Error ? err.message : 'Action failed');
      }
    } finally {
      setIsExecutingAction(false);
    }
  };

  const requestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTo.trim() || !composeSubject.trim()) {
      setApiError(t(lang, 'እባክዎ የተቀባይ ኢሜይል እና ርዕስ ያስገቡ', 'Please provide recipient email and subject.'));
      return;
    }
    setPendingConfirm({
      title: t(lang, 'ኢሜይል መላክ ያረጋግጡ', 'Confirm Sending Email'),
      description: t(
        lang,
        'ይህንን ኢሜይል በተገናኘው የGmail አድራሻዎ ለመላክ እርግጠኛ ነዎት?',
        'Are you sure you want to send this email from your Gmail account?'
      ),
      details: [
        `${t(lang, 'ተቀባይ (To)', 'To')}: ${composeTo.trim()}`,
        ...(composeCc.trim() ? [`${t(lang, 'ቅጂ (Cc)', 'Cc')}: ${composeCc.trim()}`] : []),
        `${t(lang, 'ርዕስ (Subject)', 'Subject')}: ${composeSubject.trim()}`,
      ],
      confirmLabel: t(lang, 'አዎ፣ ላክ', 'Confirm & Send'),
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        await sendGmailMessage(tok, {
          to: composeTo.trim(),
          cc: composeCc.trim() || undefined,
          subject: composeSubject.trim(),
          body: composeBody,
          threadId: replyMeta.threadId,
          inReplyTo: replyMeta.inReplyTo,
          references: replyMeta.references,
        });
        showToast(t(lang, 'ኢሜይሉ በGmail ተልኳል', 'Email sent via Gmail'));
        setViewMode('reader');
        await loadMailbox(tok);
      },
    });
  };

  const requestSaveDraft = () => {
    if (!composeTo.trim() && !composeSubject.trim() && !composeBody.trim()) return;
    setPendingConfirm({
      title: t(lang, 'ረቂቅ (Draft) ማስቀመጥ ያረጋግጡ', 'Confirm Saving Draft'),
      description: t(
        lang,
        'ይህንን መልዕክት በGmail ረቂቆች (Drafts) ውስጥ ማስቀመጥ ይፈልጋሉ?',
        'Save this message to your Gmail Drafts folder?'
      ),
      details: [
        `${t(lang, 'ተቀባይ (To)', 'To')}: ${composeTo.trim() || '—'}`,
        `${t(lang, 'ርዕስ (Subject)', 'Subject')}: ${composeSubject.trim() || '(No Subject)'}`,
      ],
      confirmLabel: t(lang, 'ረቂቅ አስቀምጥ', 'Save Draft'),
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        await createGmailDraft(tok, {
          to: composeTo.trim(),
          cc: composeCc.trim() || undefined,
          subject: composeSubject.trim(),
          body: composeBody,
          threadId: replyMeta.threadId,
        });
        showToast(t(lang, 'ረቂቁ በGmail ተቀምጧል', 'Saved to Gmail Drafts'));
        await loadMailbox(tok);
      },
    });
  };

  const requestToggleRead = (msg: GmailMessage) => {
    const markAsRead = msg.isUnread;
    setPendingConfirm({
      title: markAsRead
        ? t(lang, 'መልዕክቱን እንደተነበበ ምልክት ያድርጉ', 'Mark Message as Read')
        : t(lang, 'መልዕክቱን እንዳልተነበበ ምልክት ያድርጉ', 'Mark Message as Unread'),
      description: t(
        lang,
        'የመልዕክቱን የንባብ ሁኔታ በGmail ላይ መቀየር ይፈልጋሉ?',
        'Update read status for this message in Gmail?'
      ),
      details: [`${msg.subject} (${msg.from})`],
      confirmLabel: t(lang, 'አረጋግጥ', 'Confirm'),
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        const updated = await modifyGmailMessageLabels(
          tok,
          msg.id,
          markAsRead ? [] : ['UNREAD'],
          markAsRead ? ['UNREAD'] : []
        );
        setSelectedMessage(updated);
        showToast(t(lang, 'ሁኔታው ተዘምኗል', 'Message status updated'));
        await loadMailbox(tok);
      },
    });
  };

  const requestToggleStar = (msg: GmailMessage) => {
    const addStar = !msg.isStarred;
    setPendingConfirm({
      title: addStar
        ? t(lang, 'ኮከብ ማድረግ ያረጋግጡ', 'Star Message')
        : t(lang, 'ኮከብ ማንሳት ያረጋግጡ', 'Remove Star'),
      description: t(
        lang,
        'በGmail ላይ የመልዕክቱን ኮከብ ሁኔታ መቀየር ይፈልጋሉ?',
        'Update star label on this Gmail message?'
      ),
      details: [`${msg.subject}`],
      confirmLabel: t(lang, 'አረጋግጥ', 'Confirm'),
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        const updated = await modifyGmailMessageLabels(
          tok,
          msg.id,
          addStar ? ['STARRED'] : [],
          addStar ? [] : ['STARRED']
        );
        setSelectedMessage(updated);
        await loadMailbox(tok);
      },
    });
  };

  const requestArchiveMessage = (msg: GmailMessage) => {
    setPendingConfirm({
      title: t(lang, 'መልዕክቱን ማህደር (Archive) ማድረግ ያረጋግጡ', 'Archive Message?'),
      description: t(
        lang,
        'ይህ መልዕክት ከInbox ተነስቶ ወደ All Mail ይቀመጣል።',
        'This will remove the message from your Inbox label (kept in All Mail).'
      ),
      details: [`${msg.subject} — ${msg.from}`],
      confirmLabel: t(lang, 'Archive አድርግ', 'Archive'),
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        await modifyGmailMessageLabels(tok, msg.id, [], ['INBOX']);
        showToast(t(lang, 'መልዕክቱ Archive ተደርጓል', 'Message archived'));
        await loadMailbox(tok);
      },
    });
  };

  const requestTrashOrRestore = (msg: GmailMessage) => {
    const isTrashed = msg.labelIds.includes('TRASH');
    setPendingConfirm({
      title: isTrashed
        ? t(lang, 'ከመጣያ (Trash) መመለስ ያረጋግጡ', 'Restore Message from Trash?')
        : t(lang, 'ወደ መጣያ (Trash) ማስወገድ ያረጋግጡ', 'Move Message to Trash?'),
      description: isTrashed
        ? t(lang, 'ይህንን መልዕክት ከመጣያ ወደ ገቢ መልዕክት መመለስ ይፈልጋሉ?', 'Restore this email out of Trash?')
        : t(lang, 'ይህ መልዕክት በGmail ወደ መጣያ (Trash) ይዘዋወራል።', 'This email will be moved to Gmail Trash.'),
      details: [`${msg.subject} — ${msg.from}`],
      confirmLabel: isTrashed ? t(lang, 'መልስ', 'Restore') : t(lang, 'ወደ መጣያ ላክ', 'Move to Trash'),
      destructive: !isTrashed,
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        if (isTrashed) {
          await untrashGmailMessage(tok, msg.id);
          showToast(t(lang, 'መልዕክቱ ተመልሷል', 'Message restored'));
        } else {
          await trashGmailMessage(tok, msg.id);
          showToast(t(lang, 'ወደ መጣያ ተልኳል', 'Moved to Trash'));
        }
        await loadMailbox(tok);
      },
    });
  };

  const requestPermanentDelete = (msg: GmailMessage) => {
    setPendingConfirm({
      title: t(lang, 'ለዘለቄታው መሰረዝ ያረጋግጡ', 'Permanently Delete Email?'),
      description: t(
        lang,
        'ይህ መልዕክት ከGmail ለዘለቄታው ይሰረዛል — ከተሰረዘ በኋላ መመለስ አይቻልም።',
        'This permanently deletes the message from Gmail and cannot be undone.'
      ),
      details: [`${msg.subject} — ${msg.from}`],
      confirmLabel: t(lang, 'ለዘለቄታው ሰርዝ', 'Delete Forever'),
      destructive: true,
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        await deleteGmailMessagePermanently(tok, msg.id);
        setSelectedMessage(null);
        showToast(t(lang, 'መልዕክቱ ለዘለቄታው ተሰርዟል', 'Email permanently deleted'));
        await loadMailbox(tok);
      },
    });
  };

  const requestSendOrDeleteDraft = (draft: GmailDraft, mode: 'send' | 'delete') => {
    setPendingConfirm({
      title:
        mode === 'send'
          ? t(lang, 'ረቂቅ ኢሜይል መላክ ያረጋግጡ', 'Send Saved Draft?')
          : t(lang, 'ረቂቅ መሰረዝ ያረጋግጡ', 'Delete Draft?'),
      description:
        mode === 'send'
          ? t(lang, 'ይህንን ረቂቅ አሁን መላክ ይፈልጋሉ?', 'Send this draft email now via Gmail?')
          : t(lang, 'ይህ ረቂቅ ከGmail ይሰረዛል።', 'Delete this draft permanently from Gmail?'),
      details: [
        `${t(lang, 'ተቀባይ', 'To')}: ${draft.message.to}`,
        `${t(lang, 'ርዕስ', 'Subject')}: ${draft.message.subject}`,
      ],
      confirmLabel:
        mode === 'send' ? t(lang, 'አዎ፣ ላክ', 'Send Draft') : t(lang, 'ረቂቅ ሰርዝ', 'Delete Draft'),
      destructive: mode === 'delete',
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        if (mode === 'send') {
          await sendGmailDraft(tok, draft.id);
          showToast(t(lang, 'ረቂቁ ተልኳል', 'Draft sent'));
        } else {
          await deleteGmailDraft(tok, draft.id);
          showToast(t(lang, 'ረቂቁ ተሰርዟል', 'Draft deleted'));
        }
        await loadMailbox(tok);
      },
    });
  };

  const requestCreateLabel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabelName.trim()) return;
    const labelText = newLabelName.trim();
    setPendingConfirm({
      title: t(lang, 'አዲስ የGmail ሌብል መፍጠር ያረጋግጡ', 'Create New Gmail Label?'),
      description: t(
        lang,
        'በGmail መለያዎ ውስጥ አዲስ የመለያ ሌብል (Label) ይፈጠራል።',
        'A new custom label will be added to your Gmail account.'
      ),
      details: [`${t(lang, 'የሌብል ስም', 'Label Name')}: ${labelText}`],
      confirmLabel: t(lang, 'ሌብል ፍጠር', 'Create Label'),
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        await createGmailLabel(tok, labelText);
        setNewLabelName('');
        showToast(t(lang, `ሌብል ተፈጥሯል: ${labelText}`, `Label created: ${labelText}`));
        await loadMailbox(tok);
      },
    });
  };

  const requestSaveVacationSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setPendingConfirm({
      title: t(lang, 'የGmail ራስ-ሰር ምላሽ ቅንብር መቀየር ያረጋግጡ', 'Update Gmail Auto-Reply Settings?'),
      description: t(
        lang,
        'በGmail መለያዎ ላይ የራስ-ሰር መልስ (Vacation Responder) ቅንብር ይዘምናል።',
        'This will update your live Gmail vacation auto-responder settings.'
      ),
      details: [
        `${t(lang, 'ሁኔታ', 'Auto-Reply')}: ${vacation.enableAutoReply ? 'ON' : 'OFF'}`,
        `${t(lang, 'ርዕስ', 'Subject')}: ${vacation.responseSubject || '—'}`,
      ],
      confirmLabel: t(lang, 'ቅንብር አስቀምጥ', 'Save Settings'),
      onConfirm: async () => {
        const tok = accessToken ?? (await getAccessToken());
        if (!tok) throw new GmailAuthError('No token', 401);
        const updated = await updateVacationSettings(tok, vacation);
        setVacation(updated);
        showToast(t(lang, 'የGmail ቅንብር ተዘምኗል', 'Gmail vacation settings saved'));
      },
    });
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="23"
        titleAm="ጂሜይል (Gmail) እና ኦፊሴላዊ የመልዕክት ማስተላለፊያ"
        titleEn="Gmail & Official Dispatch Workspace"
        subtitleAm="በግል ወይም በተቋም Gmail መለያዎ በመግባት ገቢ መልዕክቶችን ለማንበብ፣ ለመፈለግ፣ ረቂቆችን ለማዘጋጀት እና በማረጋገጫ ኦፊሴላዊ ኢሜይሎችን ለመላክ።"
        subtitleEn="Connect your Google account with permission to read, search, organize labels, manage drafts, and send official emails with confirmation."
        lang={lang}
        action={
          !needsAuth ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadMailbox()}
                disabled={isLoadingData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingData ? 'animate-spin' : ''}`} />
                <span>{t(lang, 'አድስ', 'Refresh')}</span>
              </button>
              <button
                type="button"
                onClick={handleStartCompose}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t(lang, 'አዲስ ኢሜይል', 'Compose')}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t(lang, 'ውጣ', 'Sign Out')}</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {needsAuth ? (
        <div className="border border-slate-200 bg-white p-8 max-w-2xl mx-auto space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-[#1B4332]/10 text-[#1B4332] shrink-0">
              <Mail className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t(
                  lang,
                  'Gmail መለያዎን ከሲስተሙ ጋር ያገናኙ',
                  'Connect Your Gmail Account'
                )}
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {t(
                  lang,
                  'በፈቃድዎ የGmail ገቢ መልዕክቶችን ለማንበብ፣ ረቂቆችን ለማስተዳደር፣ ሌብሎችን ለማደራጀት እና ኦፊሴላዊ መልዕክቶችን ለመላክ በGoogle ይግቡ። መልዕክት ከመላክዎ ወይም ከመሰረዝዎ በፊት ሁልጊዜ የማረጋገጫ መጠየቂያ ይቀርብልዎታል።',
                  'Sign in with Google to read, search, organize, draft, and send emails directly from this workspace with your permission. Every send, modify, or delete action asks for explicit confirmation.'
                )}
              </p>
            </div>
          </div>

          {user && (
            <div className="border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              {t(
                lang,
                `ቀደም ሲል በ ${user.email ?? 'Google'} ተገብቶ ነበር — የGmail መዳረሻ ፈቃድ ለማደስ ከታች ይጫኑ።`,
                `Signed in as ${user.email ?? 'Google user'} — click below to refresh your Gmail access session.`
              )}
            </div>
          )}

          {authError && (
            <div className="border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {authError}
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-4">
            <GoogleSignInButton onClick={() => void handleLogin()} disabled={isLoggingIn} />
            {isLoggingIn && (
              <span className="text-xs text-slate-500">
                {t(lang, 'በመገናኘት ላይ...', 'Connecting to Google...')}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Connected Profile Strip */}
          {profile && (
            <div className="border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="text-slate-500">{t(lang, 'የተገናኘ Gmail:', 'Connected Account:')} </span>
                  <span className="font-mono font-semibold text-[#1B4332]">{profile.emailAddress}</span>
                </div>
                <div className="font-mono tabular-nums text-slate-600">
                  {t(lang, 'ጠቅላላ መልዕክቶች', 'Messages')}:{' '}
                  <strong className="text-slate-900">{profile.messagesTotal.toLocaleString()}</strong>
                </div>
                <div className="font-mono tabular-nums text-slate-600">
                  {t(lang, 'ውይይቶች', 'Threads')}:{' '}
                  <strong className="text-slate-900">{profile.threadsTotal.toLocaleString()}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleOpenSettings()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-xs ${
                  viewMode === 'settings'
                    ? 'border-[#1B4332] bg-[#1B4332] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                <span>{t(lang, 'ራስ-ሰር ምላሽ ቅንብር', 'Auto-Reply Settings')}</span>
              </button>
            </div>
          )}

          {apiError && (
            <div className="border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800 flex items-center justify-between gap-2">
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => setApiError(null)}
                className="underline shrink-0"
              >
                {t(lang, 'ዝጋ', 'Dismiss')}
              </button>
            </div>
          )}

          {/* Main 3-Column Gmail Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 border border-slate-200 bg-white min-h-[560px]">
            {/* Col 1: Labels / Folders */}
            <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 p-3 space-y-4">
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  {t(lang, 'አቃፊዎች እና ሌብሎች', 'Folders & Labels')}
                </div>
                {labels.map((lbl) => {
                  const isActive = activeLabelId === lbl.id && viewMode !== 'settings';
                  const friendly = SYSTEM_LABEL_MAP[lbl.id];
                  return (
                    <button
                      key={lbl.id}
                      type="button"
                      onClick={() => {
                        setActiveLabelId(lbl.id);
                        setViewMode('reader');
                        void loadMailbox(undefined, lbl.id, activeQuery);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs text-left transition-colors ${
                        isActive
                          ? 'bg-[#1B4332] text-white font-medium'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {lbl.id === 'INBOX' ? (
                          <Inbox className="h-3.5 w-3.5 shrink-0" />
                        ) : lbl.id === 'STARRED' ? (
                          <Star className="h-3.5 w-3.5 shrink-0" />
                        ) : lbl.id === 'SENT' ? (
                          <Send className="h-3.5 w-3.5 shrink-0" />
                        ) : lbl.id === 'DRAFT' ? (
                          <FileEdit className="h-3.5 w-3.5 shrink-0" />
                        ) : lbl.id === 'TRASH' ? (
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Tag className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">
                          {friendly ? (lang === 'am' ? friendly.am : friendly.en) : lbl.name}
                        </span>
                      </span>
                      {(lbl.messagesUnread ?? 0) > 0 && (
                        <span className="font-mono text-[11px] tabular-nums shrink-0">
                          {lbl.messagesUnread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={requestCreateLabel} className="border-t border-slate-200 pt-3 space-y-2">
                <div className="text-[11px] font-medium text-slate-600">
                  {t(lang, 'አዲስ ሌብል ፍጠር', 'New Label')}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={newLabelName}
                    onChange={(e) => setNewLabelName(e.target.value)}
                    placeholder={t(lang, 'ለምሳሌ፡ HR-Orders', 'e.g. HR-Orders')}
                    className="flex-1 min-w-0 border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 bg-slate-800 text-white text-xs shrink-0"
                    title={t(lang, 'ሌብል ፍጠር', 'Create Label')}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            </div>

            {/* Col 2: Search & Message / Draft List */}
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setActiveQuery(searchInput);
                  void loadMailbox(undefined, activeLabelId, searchInput);
                }}
                className="p-3 border-b border-slate-200 flex gap-1.5"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={t(lang, 'በGmail ውስጥ ፈልግ (ከ/ርዕስ)...', 'Search Gmail messages...')}
                    className="w-full border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 border border-slate-300 bg-slate-50 text-xs font-medium hover:bg-slate-100 shrink-0"
                >
                  {t(lang, 'ፈልግ', 'Go')}
                </button>
              </form>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-200 max-h-[540px]">
                {activeLabelId === 'DRAFT' ? (
                  drafts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      {t(lang, 'ምንም ረቂቅ አልተገኘም', 'No drafts found')}
                    </div>
                  ) : (
                    drafts.map((dr) => {
                      const isSel = selectedMessage?.id === dr.message.id && viewMode === 'reader';
                      return (
                        <div
                          key={dr.id}
                          onClick={() => {
                            setSelectedMessage(dr.message);
                            setViewMode('reader');
                          }}
                          className={`p-3 cursor-pointer transition-colors space-y-1.5 ${
                            isSel ? 'bg-[#1B4332]/5' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-900 truncate">
                              {dr.message.to || t(lang, '(ተቀባይ የለም)', '(No recipient)')}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  requestSendOrDeleteDraft(dr, 'send');
                                }}
                                className="px-2 py-0.5 bg-[#1B4332] text-white text-[10px]"
                              >
                                {t(lang, 'ላክ', 'Send')}
                              </button>
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  requestSendOrDeleteDraft(dr, 'delete');
                                }}
                                className="p-1 border border-slate-200 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          <div className="text-xs text-slate-800 truncate">{dr.message.subject}</div>
                          <div className="text-[11px] text-slate-500 truncate">{dr.message.snippet}</div>
                        </div>
                      );
                    })
                  )
                ) : messages.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    {isLoadingData
                      ? t(lang, 'መልዕክቶች በመጫን ላይ...', 'Loading messages...')
                      : t(lang, 'ምንም መልዕክት አልተገኘም', 'No messages match this view')}
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isSel = selectedMessage?.id === msg.id && viewMode === 'reader';
                    return (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => {
                          setSelectedMessage(msg);
                          setViewMode('reader');
                        }}
                        className={`w-full text-left p-3.5 transition-colors block space-y-1 ${
                          isSel ? 'bg-[#1B4332]/5' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`truncate ${
                              msg.isUnread ? 'font-bold text-slate-950' : 'font-medium text-slate-700'
                            }`}
                          >
                            {msg.from}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                            {msg.internalDate
                              ? new Date(Number(msg.internalDate)).toLocaleDateString()
                              : ''}
                          </span>
                        </div>
                        <div
                          className={`text-xs truncate ${
                            msg.isUnread ? 'font-semibold text-slate-900' : 'text-slate-700'
                          }`}
                        >
                          {msg.subject}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{msg.snippet}</div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Col 3: Reader / Composer / Settings */}
            <div className="lg:col-span-5 p-5 flex flex-col">
              {viewMode === 'compose' ? (
                <form onSubmit={requestSendEmail} className="space-y-3.5 text-xs flex-1 flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                    <span className="text-sm font-semibold text-slate-900">
                      {replyMeta.threadId
                        ? t(lang, 'መልስ ጻፍ (Reply)', 'Reply to Message')
                        : t(lang, 'አዲስ የGmail መልዕክት', 'New Gmail Message')}
                    </span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleApplyHrTemplate(e.target.value);
                          e.target.value = '';
                        }
                      }}
                      className="border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
                    >
                      <option value="">
                        {t(lang, 'የHR ኦፊሴላዊ ናሙና ምረጥ...', 'Insert ENDF HR Template...')}
                      </option>
                      <option value="ec2020">
                        {t(lang, 'የ2020 ዓ.ም የምልምል ዕቅድ መመሪያ', 'EC 2020 Recruit Quota Dispatch')}
                      </option>
                      <option value="roster">
                        {t(lang, 'የሰው ሃብት ዝግጁነት ማጠቃለያ', 'HR Readiness Roster Summary')}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t(lang, 'ተቀባይ (To) *', 'To *')}
                    </label>
                    <input
                      type="email"
                      value={composeTo}
                      onChange={(e) => setComposeTo(e.target.value)}
                      placeholder="recipient@gmail.com"
                      required
                      className="w-full border border-slate-300 px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t(lang, 'ቅጂ (Cc)', 'Cc')}
                    </label>
                    <input
                      value={composeCc}
                      onChange={(e) => setComposeCc(e.target.value)}
                      placeholder="optional@domain.com"
                      className="w-full border border-slate-300 px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t(lang, 'ርዕስ (Subject) *', 'Subject *')}
                    </label>
                    <input
                      value={composeSubject}
                      onChange={(e) => setComposeSubject(e.target.value)}
                      required
                      placeholder={t(lang, 'የመልዕክቱ ርዕስ...', 'Message subject...')}
                      className="w-full border border-slate-300 px-3 py-2"
                    />
                  </div>

                  <div className="flex-1 flex flex-col">
                    <label className="block font-medium text-slate-700 mb-1">
                      {t(lang, 'መልዕክት (Body)', 'Message')}
                    </label>
                    <textarea
                      value={composeBody}
                      onChange={(e) => setComposeBody(e.target.value)}
                      rows={10}
                      className="w-full flex-1 border border-slate-300 px-3 py-2 font-sans text-xs leading-relaxed"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setViewMode('reader')}
                      className="px-3 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50"
                    >
                      {t(lang, 'ተው', 'Cancel')}
                    </button>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={requestSaveDraft}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      >
                        <FileEdit className="h-3.5 w-3.5" />
                        <span>{t(lang, 'ረቂቅ አስቀምጥ', 'Save Draft')}</span>
                      </button>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1B4332] text-white font-medium hover:bg-[#143326]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{t(lang, 'ላክ', 'Send Email')}</span>
                      </button>
                    </div>
                  </div>
                </form>
              ) : viewMode === 'settings' ? (
                <form onSubmit={requestSaveVacationSettings} className="space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <span className="text-sm font-semibold text-slate-900">
                      {t(lang, 'የGmail ራስ-ሰር ምላሽ (Vacation Responder)', 'Gmail Vacation Auto-Responder')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewMode('reader')}
                      className="text-xs text-slate-600 underline"
                    >
                      {t(lang, 'ወደ መልዕክቶች ተመለስ', 'Back to Messages')}
                    </button>
                  </div>

                  <label className="flex items-center gap-2 border border-slate-200 p-3 bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vacation.enableAutoReply}
                      onChange={(e) =>
                        setVacation({ ...vacation, enableAutoReply: e.target.checked })
                      }
                    />
                    <span className="font-medium text-slate-900">
                      {t(lang, 'ራስ-ሰር ምላሽ አንቃ (Enable Auto-Reply)', 'Enable Vacation Auto-Reply')}
                    </span>
                  </label>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t(lang, 'የምላሽ ርዕስ', 'Auto-Reply Subject')}
                    </label>
                    <input
                      value={vacation.responseSubject ?? ''}
                      onChange={(e) =>
                        setVacation({ ...vacation, responseSubject: e.target.value })
                      }
                      className="w-full border border-slate-300 px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t(lang, 'የምላሽ መልዕክት', 'Auto-Reply Plain Text')}
                    </label>
                    <textarea
                      rows={6}
                      value={vacation.responseBodyPlainText ?? ''}
                      onChange={(e) =>
                        setVacation({ ...vacation, responseBodyPlainText: e.target.value })
                      }
                      className="w-full border border-slate-300 px-3 py-2"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(vacation.restrictToContacts)}
                      onChange={(e) =>
                        setVacation({ ...vacation, restrictToContacts: e.target.checked })
                      }
                    />
                    <span>{t(lang, 'ለዕውቂያዎቼ ብቻ ላክ', 'Only send to my Contacts')}</span>
                  </label>

                  <div className="flex justify-end pt-2 border-t border-slate-200">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1B4332] text-white font-medium"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{t(lang, 'ቅንብር አስቀምጥ', 'Save Settings')}</span>
                    </button>
                  </div>
                </form>
              ) : selectedMessage ? (
                <div className="flex flex-col flex-1 space-y-4 text-xs">
                  {/* Action Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStartReply(selectedMessage)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#1B4332] text-white font-medium hover:bg-[#143326]"
                      >
                        <Reply className="h-3.5 w-3.5" />
                        <span>{t(lang, 'መልስ', 'Reply')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => requestToggleStar(selectedMessage)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        title={t(lang, 'ኮከብ', 'Star')}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            selectedMessage.isStarred ? 'fill-amber-500 text-amber-500' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestToggleRead(selectedMessage)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        title={
                          selectedMessage.isUnread
                            ? t(lang, 'እንደተነበበ ምልክት አድርግ', 'Mark Read')
                            : t(lang, 'እንዳልተነበበ ምልክት አድርግ', 'Mark Unread')
                        }
                      >
                        {selectedMessage.isUnread ? (
                          <MailOpen className="h-3.5 w-3.5" />
                        ) : (
                          <Mail className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {selectedMessage.labelIds.includes('INBOX') && (
                        <button
                          type="button"
                          onClick={() => requestArchiveMessage(selectedMessage)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          title={t(lang, 'Archive አድርግ', 'Archive')}
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requestTrashOrRestore(selectedMessage)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        title={
                          selectedMessage.labelIds.includes('TRASH')
                            ? t(lang, 'ከመጣያ መልስ', 'Restore')
                            : t(lang, 'ወደ መጣያ ላክ', 'Move to Trash')
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-amber-700" />
                      </button>
                      {selectedMessage.labelIds.includes('TRASH') && (
                        <button
                          type="button"
                          onClick={() => requestPermanentDelete(selectedMessage)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-300 bg-red-50 text-red-800 hover:bg-red-100"
                        >
                          <span>{t(lang, 'ለዘለቄታው ሰርዝ', 'Delete Forever')}</span>
                        </button>
                      )}
                    </div>

                    {selectedMessage.htmlBody && (
                      <div className="inline-flex border border-slate-300 bg-slate-100 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setBodyRenderMode('text')}
                          className={`px-2 py-0.5 ${
                            bodyRenderMode === 'text' ? 'bg-white text-slate-900 font-medium' : 'text-slate-600'
                          }`}
                        >
                          Text
                        </button>
                        <button
                          type="button"
                          onClick={() => setBodyRenderMode('html')}
                          className={`px-2 py-0.5 ${
                            bodyRenderMode === 'html' ? 'bg-white text-slate-900 font-medium' : 'text-slate-600'
                          }`}
                        >
                          HTML
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Email Metadata */}
                  <div className="space-y-1 border-b border-slate-200 pb-3">
                    <h3 className="text-sm font-semibold text-slate-950">{selectedMessage.subject}</h3>
                    <div className="text-slate-700">
                      <span className="text-slate-500">{t(lang, 'ከ (From):', 'From:')} </span>
                      <span className="font-medium">{selectedMessage.from}</span>
                    </div>
                    <div className="text-slate-600">
                      <span className="text-slate-500">{t(lang, 'ለ (To):', 'To:')} </span>
                      <span>{selectedMessage.to}</span>
                    </div>
                    {selectedMessage.dateHeader && (
                      <div className="text-[11px] font-mono text-slate-400">
                        {selectedMessage.dateHeader}
                      </div>
                    )}
                  </div>

                  {/* Email Body (Plain Text or Strictly Sandboxed HTML Iframe) */}
                  <div className="flex-1 overflow-y-auto">
                    {bodyRenderMode === 'html' && selectedMessage.htmlBody ? (
                      <iframe
                        sandbox=""
                        title="Sandboxed Email Preview"
                        srcDoc={selectedMessage.htmlBody}
                        className="w-full h-[360px] border border-slate-200 bg-white"
                      />
                    ) : (
                      <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed">
                        {selectedMessage.textBody || selectedMessage.snippet}
                      </pre>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center text-xs text-slate-500 space-y-2 py-12">
                  <Mail className="h-6 w-6 text-slate-300" />
                  <span>
                    {t(
                      lang,
                      'ለማንበብ ከግራ ዝርዝሩ መልዕክት ይምረጡ ወይም «አዲስ ኢሜይል» ይጻፉ።',
                      'Select a message from the list to read or click Compose to write a new email.'
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Confirmation Dialog Modal for all Gmail Mutations */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-300 max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className={`h-5 w-5 shrink-0 mt-0.5 ${
                  pendingConfirm.destructive ? 'text-red-700' : 'text-[#1B4332]'
                }`}
              />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{pendingConfirm.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>

            {pendingConfirm.details.length > 0 && (
              <div className="border border-slate-200 bg-slate-50 p-3 space-y-1 text-xs text-slate-800">
                {pendingConfirm.details.map((line, i) => (
                  <div key={i} className="break-words">
                    {line}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 text-xs">
              <button
                type="button"
                disabled={isExecutingAction}
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                {t(lang, 'ሰርዝ', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={isExecutingAction}
                onClick={() => void runConfirmedAction()}
                className={`px-4 py-2 text-white font-medium ${
                  pendingConfirm.destructive
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#1B4332] hover:bg-[#143326]'
                }`}
              >
                {isExecutingAction
                  ? t(lang, 'በማስፈጸም ላይ...', 'Processing...')
                  : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
