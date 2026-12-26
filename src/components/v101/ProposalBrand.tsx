import React from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { Colors, FontFamily, V101Images } from '../theme';

export function ProposalBrand({ logo, onChange }: {
  logo?: string | null;
  onChange?: (value: string | null) => void;
}) {
  const source = logo === 'knr' ? V101Images.customerLogo : logo ? { uri: logo } : undefined;
  async function selectLogo() {
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (!result.canceled) onChange?.(result.assets[0].uri);
    } catch {
      Alert.alert('Unable to open photos', 'Please check photo access and try again.');
    }
  }
  if (!onChange && !source) return null;
  return <View style={s.row}>
    {source && <Image accessibilityLabel="Customer logo" source={source} style={s.logo} resizeMode="contain" />}
    {onChange && <>
      <Pressable accessibilityRole="button" onPress={selectLogo} style={s.button}>
        <Text style={s.label}>{source ? 'Change logo' : 'Add logo'}</Text>
      </Pressable>
      {source && <Pressable accessibilityRole="button" onPress={() => onChange(null)} style={s.button}>
        <Text style={[s.label,{color:Colors.red}]}>Remove</Text>
      </Pressable>}
    </>}
  </View>;
}

const sites = [
  ['Telangana Foods', V101Images.siteTelanganaFoods, 1038 / 778],
  ['Unibic Biscuits', V101Images.siteUnibic, 1217 / 544],
  ['Marino Industries', V101Images.siteMarino, 957 / 717],
  ['Tripura Bio-Tech', V101Images.siteTripura, 1394 / 586],
] as const;

export function SitePhotos() {
  const [open, setOpen] = React.useState(false);
  return (
    <View style={s.galleryBox}>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(v => !v)}
        style={s.galleryHdr}
      >
        <View style={{ flex: 1 }}>
          <Text style={s.galleryTitle}>Reference site photos included in Client PDF (4)</Text>
          <Text style={s.gallerySub}>
            Real Clear Energy LPG installations (Telangana Foods, Unibic, Marino, Tripura) embedded in the PDF.
          </Text>
        </View>
        <Text style={s.label}>{open ? 'Hide' : 'Show'}</Text>
      </Pressable>
      {open ? (
        <View style={{ gap: 12, marginTop: 10 }}>
          {sites.map(([name, source, aspectRatio]) => (
            <View key={name} style={{ gap: 4 }}>
              <Text style={s.caption}>{name}</Text>
              <Image
                accessibilityLabel={name}
                source={source}
                style={{ width: '100%', aspectRatio, borderRadius: 10 }}
                resizeMode="contain"
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: {flexDirection:'row', alignItems:'center', gap:10, flexWrap:'wrap'},
  logo: {width:100,height:48},
  button: {paddingHorizontal:10, minHeight:42, justifyContent:'center', borderRadius:10,
    backgroundColor:Colors.background, borderWidth:1, borderColor:Colors.border},
  label: {fontFamily:FontFamily.semibold, fontSize:12,color:Colors.primary},
  galleryBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.cream,
    padding: 12,
    marginTop: 4,
  },
  galleryHdr: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  galleryTitle: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text },
  gallerySub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  caption: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.textMuted },
});
