import { useOrderHistory } from '../../lib/history';
import { OrderHistory } from '../../screens/OrderHistory';

export default function Orders() {
  const { items, error, reload } = useOrderHistory();
  return <OrderHistory orders={items} failed={error} onRefresh={reload} />;
}
