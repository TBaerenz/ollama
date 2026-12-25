import React from 'react';
import { Cloud, CloudDownload, LogIn, RefreshCw, X } from 'lucide-react';
import { formatBytesCompact, type CloudSummary } from '../../services/supabaseCloud';

interface CloudSyncPromptBannerProps {
  isOpen: boolean;
  userEmail: string | null;
  isAuthorized: boolean | null;
  summary: CloudSummary | null;
  isBusy: boolean;
  onSignInGoogle: () => Promise<void>;
  onPullChatsOnly: () => Promise<void>;
  onSyncBothWays: () => Promise<void>;
  onDismiss: (dontAskAgain: boolean) => void;
  onOpenModal: () => void;
}

export const CloudSyncPromptBanner: React.FC<CloudSyncPromptBannerProps> = ({
  isOpen,
  userEmail,
  isAuthorized,
  summary,
  isBusy,
  onSignInGoogle,
  onPullChatsOnly,
  onSyncBothWays,
  onDismiss,
  onOpenModal,
}) => {
  if (!isOpen) return null;

  return (
    <div className="no-print fixed bottom-5 right-5 z-[95] w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#1D4E89]/30 bg-white p-4 shadow-2xl">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4E89]/10 text-[#1D4E89]">
            <Cloud className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#18202C]">Mit Cloud synchronisieren?</h3>
            <p className="text-[11px] text-slate-500">
              {userEmail ? userEmail : 'Supabase Google Login'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onDismiss(false)}
          title="Später erinnern"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!userEmail ? (
        <div className="mt-3 space-y-2.5 text-xs text-slate-600">
          <p className="leading-relaxed">
            Melde dich mit Google an, um deine platzsparenden JSON-Chats & Arbeitsblätter mit
            deinem lokalen Speicher abzugleichen.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onSignInGoogle()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B] disabled:opacity-60"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Mit Google anmelden</span>
            </button>
            <button
              type="button"
              onClick={() => onDismiss(false)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Später
            </button>
          </div>
        </div>
      ) : isAuthorized === false ? (
        <div className="mt-3 space-y-2 text-xs text-red-800">
          <p>Dieses Google-Konto steht nicht auf der Cloud-Freigabeliste.</p>
          <button
            type="button"
            onClick={onOpenModal}
            className="font-semibold text-[#1D4E89] hover:underline"
          >
            Cloud-Einstellungen öffnen
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-2.5 text-xs text-slate-600">
          <p className="leading-relaxed">
            {summary
              ? `In der Cloud liegen ${summary.chatCount} Chats & ${summary.worksheetCount} Blätter (${formatBytesCompact(summary.totalBytes)} JSON).`
              : 'Möchtest du deinen lokalen Speicher jetzt mit Supabase abgleichen?'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onPullChatsOnly()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1D4E89]/40 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1D4E89] hover:bg-[#1D4E89]/5 disabled:opacity-60"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              <span>Nur Chats</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onSyncBothWays()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1D4E89] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              <span>Voll-Sync</span>
            </button>
          </div>
          <div className="flex items-center justify-between pt-0.5 text-[11px]">
            <button
              type="button"
              onClick={onOpenModal}
              className="font-medium text-slate-500 hover:text-[#1D4E89]"
            >
              Details & Zugriffsliste
            </button>
            <button
              type="button"
              onClick={() => onDismiss(true)}
              className="text-slate-400 hover:text-slate-600"
            >
              Nicht mehr fragen
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
