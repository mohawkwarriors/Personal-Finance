import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500/90 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-white shadow-xl shadow-amber-950/20 border border-amber-400/20 animate-bounce">
      <WifiOff className="w-3.5 h-3.5 animate-pulse" />
      <span>Offline Mode — Using cached data</span>
    </div>
  );
};
