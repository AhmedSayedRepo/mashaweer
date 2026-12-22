import { describe, expect, it } from 'vitest';
import { parseCsv, parseCustomersCsv, searchCustomers, fillFromCustomer } from './customers';

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, CRLF and a BOM', () => {
    expect(parseCsv('\uFEFFa,"b, c","say ""hi"""\r\n1,2,3\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });
  it('detects semicolons and tabs', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('parseCustomersCsv', () => {
  it('reads Arabic headers in any order', () => {
    const { customers, skipped } = parseCustomersCsv('العنوان,الاسم,الموبايل\nشارع 9,منى,01234567890\nx,y,123\n');
    expect(customers).toEqual([{ phone: '+201234567890', name: 'منى', address: 'شارع 9' }]);
    expect(skipped).toBe(1);
  });
  it('reads English headers and Arabic digits', () => {
    const { customers } = parseCustomersCsv('Customer Name,Phone,Address\nAli,٠١١١١١١١١١١,Street 5');
    expect(customers[0]!).toEqual({ phone: '+201111111111', name: 'Ali', address: 'Street 5' });
  });
  it('finds the phone column without headers', () => {
    const { customers } = parseCustomersCsv('منى,01234567890,شارع 9\nعلي,01111111111,شارع 5');
    expect(customers.map((c) => c.name)).toEqual(['منى', 'علي']);
    expect(customers[1]!.address).toBe('شارع 5');
  });
  it('keeps the last row for a repeated phone', () => {
    const { customers } = parseCustomersCsv('name,phone\nA,01234567890\nB,+201234567890');
    expect(customers).toEqual([{ phone: '+201234567890', name: 'B', address: '' }]);
  });
  it('returns nothing for a file with no phone numbers', () => {
    expect(parseCustomersCsv('a,b\nc,d').customers).toEqual([]);
  });
});

describe('searchCustomers', () => {
  const list = [
    { phone: '+201234567890', name: 'منى', address: 'شارع 9' },
    { phone: '+201111111111', name: 'Ali', address: 'Street 5' },
  ];
  it('matches local or international digits', () => {
    expect(searchCustomers(list, '0123')).toHaveLength(1);
    expect(searchCustomers(list, '+20111')[0]!.name).toBe('Ali');
    expect(searchCustomers(list, '٠١١١')[0]!.name).toBe('Ali');
  });
  it('matches names and addresses', () => {
    expect(searchCustomers(list, 'من')[0]!.phone).toBe('+201234567890');
    expect(searchCustomers(list, 'street')[0]!.name).toBe('Ali');
  });
  it('returns nothing for an empty query', () => {
    expect(searchCustomers(list, ' ')).toEqual([]);
  });
});

describe('fillFromCustomer', () => {
  const none = { name: '', address: '', pin: null };
  const mona = { name: 'منى', address: 'شارع 9', pin: { lat: 29.98, lng: 31.09 } };
  const ali = { name: 'علي', address: 'شارع 5', pin: null };
  it('fills an empty order', () => {
    expect(fillFromCustomer(none, null, mona)).toEqual(mona);
  });
  it('takes the last customer out when the number changes', () => {
    expect(fillFromCustomer({ ...mona, pin: { ...mona.pin } }, mona, null)).toEqual(none);
    expect(fillFromCustomer(mona, mona, ali)).toEqual(ali);
  });
  it('keeps what the shop typed, and then not the pin of the saved address', () => {
    expect(fillFromCustomer({ ...none, address: 'شارع 20' }, null, mona)).toEqual({ name: 'منى', address: 'شارع 20', pin: null });
    expect(fillFromCustomer({ ...mona, address: 'شارع 9، الدور 3' }, mona, null)).toEqual({ ...none, address: 'شارع 9، الدور 3' });
  });
  it('replaces it when the shop chose the customer', () => {
    expect(fillFromCustomer({ ...none, address: 'شا' }, null, mona, true)).toEqual(mona);
  });
});
