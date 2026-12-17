import { useColorScheme } from 'react-native';

import { dark, light, type Palette } from './tokens';

/** The current palette, following the system's light/dark setting. */
export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export function useIsDark(): boolean {
  return useColorScheme() === 'dark';
}
