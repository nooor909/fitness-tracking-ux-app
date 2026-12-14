import { Text as NativeText, StyleSheet, type TextProps } from 'react-native';
import { usePreferences } from '../services/preferences';
export function Text({style,...props}:TextProps) {
 const {large}=usePreferences();
 const base=StyleSheet.flatten([{color:'#F3F7FF',fontFamily:'Lato',fontSize:17,lineHeight:25},style]);
 return <NativeText {...props} style={[base,large&&{fontSize:(base?.fontSize??17)*1.2,lineHeight:(base?.lineHeight??25)*1.2}]}/>;
}
export const heading = { fontFamily: 'BebasNeue', fontSize: 34, lineHeight: 41 };

