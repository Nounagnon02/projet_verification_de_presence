import { View, Text } from 'react-native';

/**
 * Éléments de marque du design B : logo texte « UAC Présences » et carré
 * marine à coins jaunes (rappel du cadre de scan) en haut des écrans de
 * connexion.
 */
export function Logo() {
  return (
    <View className="items-start">
      <Text className="font-headline text-[26px] font-bold leading-[28px] text-[#011549]">UAC</Text>
      <Text className="mt-0.5 text-sm font-semibold text-[#006D43]">Présences</Text>
      <View className="mt-1 h-[3px] w-11 rounded-full bg-[#006D43]" />
    </View>
  );
}

const coin = 'absolute h-[18px] w-[18px] border-[#FCD116]';

export function CoinsQr() {
  return (
    <View pointerEvents="none" className="absolute right-0 top-0 h-[260px] w-[200px]">
      <View
        className="absolute h-[220px] w-[220px] rounded-[56px] bg-[#003366]"
        style={{ right: -60, top: -40, transform: [{ rotate: '18deg' }] }}
      />
      <View className="absolute h-16 w-16" style={{ right: 36, top: 64 }}>
        <View className={`${coin} left-0 top-0 rounded-tl-md border-l-4 border-t-4`} />
        <View className={`${coin} right-0 top-0 rounded-tr-md border-r-4 border-t-4`} />
        <View className={`${coin} bottom-0 left-0 rounded-bl-md border-b-4 border-l-4`} />
        <View className={`${coin} bottom-0 right-0 rounded-br-md border-b-4 border-r-4`} />
      </View>
    </View>
  );
}
