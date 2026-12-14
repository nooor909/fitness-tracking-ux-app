import { createContext, useContext } from 'react';
export const Preferences = createContext({
  large: false,
  contrast: false,
  imperial: false,
});
export const usePreferences = () => useContext(Preferences);
export function weightLabel(kg: number, imperial: boolean) {
  return imperial ? (kg * 2.20462262).toFixed(1) + ' lb' : Number(kg).toFixed(1) + ' kg';
}
