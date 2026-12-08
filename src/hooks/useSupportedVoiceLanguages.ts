import { useEffect, useState } from 'react';
import {
  getSupportedVoiceLanguages,
  subscribeToVoiceChanges,
  type SupportedVoiceLanguages,
} from '../services/voiceEngine';

interface VoiceLanguageState extends SupportedVoiceLanguages {
  loading: boolean;
  errorMessage: string | null;
}

const EMPTY_STATE: VoiceLanguageState = {
  languages: [],
  unavailableLanguages: [],
  warningMessage: null,
  loading: true,
  errorMessage: null,
};

export function useSupportedVoiceLanguages(preferredLanguage: string): VoiceLanguageState {
  const [state, setState] = useState<VoiceLanguageState>(EMPTY_STATE);

  useEffect(() => {
    let active = true;
    let requestId = 0;
    setState({ ...EMPTY_STATE });

    const refresh = async () => {
      const currentRequestId = ++requestId;
      try {
        const result = await getSupportedVoiceLanguages(preferredLanguage);
        if (active && currentRequestId === requestId) {
          setState({ ...result, loading: false, errorMessage: null });
        }
      } catch (error) {
        if (active && currentRequestId === requestId) {
          setState({
            languages: [],
            unavailableLanguages: [],
            warningMessage: null,
            loading: false,
            errorMessage: error instanceof Error ? error.message : 'Could not check supported voice languages.',
          });
        }
      }
    };

    const unsubscribe = subscribeToVoiceChanges(() => void refresh());
    void refresh();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [preferredLanguage]);

  return state;
}
