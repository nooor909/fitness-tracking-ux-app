import { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { Choices } from '../pages/client/ClientOnboarding';
import { bookingDetails, paymentMethods } from '../services/paymentSimulation';
import type { Slot, Workspace } from '../services/workspace';
import { Text } from './AppText';
import { Action, colors, Notice } from './EntryLayout';
import { Card } from './WorkflowControls';

export function SessionCheckout({ work, slot, instructor, topic, close }: {
  work: Workspace;
  slot: Slot;
  instructor: string;
  topic: string;
  close: () => void;
}) {
  const [method, choose] = useState('');
  const [failed, setFailed] = useState(false);
  const paid = slot.fee > 0;
  const start = new Date(slot.starts_at);
  const end = new Date(slot.ends_at);
  const time = (date: Date) => date.toLocaleTimeString(undefined, {hour:'numeric', minute:'2-digit'});
  const total = slot.fee.toFixed(2) + ' EGP';
  const booking = bookingDetails(slot, topic, method);
  async function confirm() {
    if (!booking || work.busy) return;
    setFailed(false);
    const ok = await work.run('book', booking, 'Appointment requested. Waiting for instructor confirmation.');
    if (ok) close();
    else setFailed(true);
  }
  return <Modal visible transparent animationType="fade" onRequestClose={() => { if (!work.busy) close(); }}>
    <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.72)', padding:20, justifyContent:'center'}}>
      <ScrollView style={{flexGrow:0, maxHeight:'90%', width:'100%', maxWidth:480, alignSelf:'center'}}>
        <Card title={topic}>
          <Text style={{fontWeight:'700'}}>{instructor}</Text>
          <Text>{start.toLocaleDateString(undefined, {weekday:'long', month:'short', day:'numeric', year:'numeric'})}</Text>
          <Text>{time(start)} – {start.toDateString() !== end.toDateString() ? end.toLocaleDateString() + ' ' : ''}{time(end)}</Text>
          <Text style={{fontSize:21, fontWeight:'700', color:colors.teal}}>{paid ? 'Total · ' + total : 'Free session'}</Text>
          {paid && <>
            <Text>Payment method · Simulation only</Text>
            <Choices options={paymentMethods} value={method} onChange={v => {if (!work.busy) choose(v);}} />
          </>}
          {failed && <Notice>{work.message}</Notice>}
          <Action title={work.busy ? 'Confirming…' : paid ? 'Confirm payment' : 'Confirm booking'}
            disabled={!booking || work.busy} onPress={confirm} />
          <Action secondary title="Cancel" disabled={work.busy} onPress={close} />
        </Card>
      </ScrollView>
    </View>
  </Modal>;
}
