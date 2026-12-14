import type { ComponentType } from 'react';
declare const NativeScreens: ComponentType<{
  actions?: Record<string, () => void>;
  start: number;
  showList: boolean;
  exit: () => void;
  openModule?: (screen: number) => void;
}>;
export default NativeScreens;
