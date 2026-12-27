-- The owner's choice changed: photos are kept for ten days, not a month.
update public.app_settings set value = '10' where key = 'receipt_keep_days';
