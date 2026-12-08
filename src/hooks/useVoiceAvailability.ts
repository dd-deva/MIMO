import { useEffect, useState } from 'react';
import {
  checkLanguageVoiceAvailability,
  subscribeToVoiceChanges,
  type VoiceAvailability,
} from '../services/voiceEngine';

export function useVoiceAvailability(bcp47Lang: string): VoiceAvailability {
  const [availability, setAvailability] = useState<VoiceAvailability>(() =>
    checkLanguageVoiceAvailability(bcp47Lang)
  );

  useEffect(() => {
    const refresh = () => {
      setAvailability(checkLanguageVoiceAvailability(bcp47Lang));
    };
    refresh();
    return subscribeToVoiceChanges(refresh);
  }, [bcp47Lang]);

  return availability;
}
