import { router } from 'expo-router';
import { useOrderHistory } from '../lib/history';
import { OrderHistory } from '../screens/OrderHistory';

export default function History() {
  const { items, error } = useOrderHistory();
  return <OrderHistory orders={items} failed={error} onBack={() => router.back()} />;
}
