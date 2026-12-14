import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Image, Linking, ScrollView, Share, Text, View } from 'react-native';
import { Colors, FontFamily, V101Images } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { BreadcrumbBar, KvRow, PrimaryButton, SerifDisplay, V101Card, openExternalWhatsApp } from '../../../src/components/v101/V101UI';
import { exportTables } from '../../../src/lib/exportTables';
import { estimateTable } from '../../../src/v101/estimate';
import { useV101Store } from '../../../src/v101/store';

export default function Estimate() {
  const { id, share } = useLocalSearchParams<{ id:string; share?:string }>();
  const lead = useV101Store(s=>s.leads.find(l=>l.id===id));
  const [customer, setCustomer] = useState(share==='1');
  if (!lead) return <V101Header title="Lead not found" showBack />;
  const table = estimateTable(lead);
  const message = [table.title,...table.rows.map(r=>r.join(' · ')),table.columns.join(' · ')].join('\n');
  const fail = () => Alert.alert('Sharing unavailable','Choose another app or save a PDF.');
  const back = () => customer && share!=='1' ? setCustomer(false) : router.back();
  return <View style={{flex:1,backgroundColor:Colors.background}}>
    <V101Header title={customer?'Share':'Estimate · '+id} showBack onBack={back} showAvatar={false} showBell={false}/>
    <ScrollView contentContainerStyle={{padding:14,gap:12}}>
      <BreadcrumbBar parts={['Leads',id,customer?'Share':'Estimate']}/>
      <V101Card>
        {customer ? <Image source={V101Images.brandLogo} style={{width:92,height:74,marginBottom:10}} resizeMode="contain"/> : null}
        <Text style={{fontFamily:FontFamily.bold,color:Colors.text}}>{table.title}</Text>
        <Text style={{color:Colors.textMuted,marginVertical:8}}>{[lead.equip,lead.city,lead.state].filter(Boolean).join(' · ')}</Text>
        {!customer && <SerifDisplay prefix="How the " emphasis={lead.seg==='retail'?'estimate':'saving'} suffix=" is built" />}
        {table.rows.map(([label,value],i)=><KvRow key={i} label={String(label)} value={String(value)} mono last={i===table.rows.length-1}/>)}
        {customer && <Text style={{color:Colors.textMuted,marginTop:12}}>Prepared by {lead.owner} · Clear Energy · indicative, subject to site survey</Text>}
      </V101Card>
      {!customer && <V101Card highlight>
        <KvRow label="Priority score" value={lead.score+' / 100 · '+lead.band} last/>
        <View style={{height:6,backgroundColor:Colors.border,borderRadius:5}}>
          <View style={{height:6,borderRadius:5,width:`${Math.min(100,Math.max(0,lead.score))}%`,backgroundColor:Colors.primary}}/>
        </View>
      </V101Card>}
      {customer ? <>
        <View style={{flexDirection:'row',gap:8}}>
          <PrimaryButton style={{flex:1}} label="WhatsApp" onPress={()=>openExternalWhatsApp(lead.phone,message)}/>
          <PrimaryButton style={{flex:1}} label="Email" variant="outline" onPress={()=>void Linking.openURL('mailto:'+encodeURIComponent(lead.email||'')+'?subject='+encodeURIComponent(table.title)+'&body='+encodeURIComponent(message)).catch(fail)}/>
        </View>
        <View style={{flexDirection:'row',gap:8}}>
          <PrimaryButton style={{flex:1}} label="Save PDF" variant="outline" onPress={()=>void exportTables([table],'pdf')}/>
          <PrimaryButton style={{flex:1}} label="More" variant="outline" onPress={()=>void Share.share({message}).catch(fail)}/>
        </View>
      </> : <PrimaryButton label="Share estimate" onPress={()=>setCustomer(true)}/>}
    </ScrollView>
  </View>;
}
