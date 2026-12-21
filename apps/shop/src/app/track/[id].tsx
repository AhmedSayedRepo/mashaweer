import { callPhone } from '@mashaweer/mobile';
import { router, useLocalSearchParams } from 'expo-router';
import { useTrackedOrder } from '../../lib/track';
import { TrackOrder } from '../../screens/TrackOrder';

export default function Track() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { order, error } = useTrackedOrder(id);
  return (
    <TrackOrder
      order={order}
      failed={error}
      onBack={() => router.back()}
      onCallCourier={() => order?.courier_phone && callPhone(order.courier_phone)}
    />
  );
}
