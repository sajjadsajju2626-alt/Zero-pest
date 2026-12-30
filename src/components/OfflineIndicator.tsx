import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Language } from '../types';
import { t } from '../lib/i18n';

export const OfflineIndicator: React.FC<{ lang: Language }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 bg-[#1C241E] text-[#FAF8F4] px-4 py-2 text-xs font-medium border border-[#B69352]/40"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#B69352]" aria-hidden="true" />
      <span>{t(lang).offlineNotice}</span>
    </div>
  );
};
