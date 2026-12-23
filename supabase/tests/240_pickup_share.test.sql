begin;
select plan(8);
select tests.seed_world();

-- Records what would be pushed, instead of sending it.
create table tests.pushed (title text, body text, data jsonb);
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$ insert into tests.pushed values (p_title, p_body, p_data) $$;

create function tests.pick_up(p_name text) returns void language plpgsql as $$
begin
  truncate tests.pushed;
  update public.orders set status = 'accepted', courier_id = tests.id('c1'), accepted_at = now() where id = tests.id(p_name);
  update public.orders set status = 'picked_up', picked_up_at = now() where id = tests.id(p_name);
  update public.orders set status = 'delivered', delivered_at = now() where id = tests.id(p_name);
end $$;

update public.app_settings set value = '1' where key = 'delivery_code_required';
insert into tests.ids values ('o1', tests.place_order());
select tests.pick_up('o1');
select is((select data ->> 'share' from tests.pushed where title = 'الأوردر خرج'), 'true', 'at pickup the shop is offered to send the message');
select ok((select body like '%دوس هنا تبعت للعميل كود التسليم%' from tests.pushed where title = 'الأوردر خرج'), 'and reads what a press does');
select is((select data ->> 'share' from tests.pushed where title = 'طيار قبل الأوردر'), 'true', 'and already when a courier accepts');
select ok((select body like '%جاي يستلم. دوس هنا تبعت للعميل كود التسليم%' from tests.pushed where title = 'طيار قبل الأوردر'), 'with the same words');
select ok((select not data ? 'share' from tests.pushed where title = 'اتسلّم'), 'the other notifications only open the app');

update public.app_settings set value = '0' where key = 'delivery_code_required';
insert into tests.ids values ('o2', tests.place_order());
select tests.pick_up('o2');
select ok((select body not like '%كود%' from tests.pushed where title = 'الأوردر خرج'), 'no word of a code when there is none');

insert into tests.ids values ('o3', tests.place_order());
delete from public.order_contacts where order_id = tests.id('o3');
select tests.pick_up('o3');
select is((select data ->> 'share' from tests.pushed where title = 'الأوردر خرج'), 'false', 'nobody to send to without a number');

select ok((select body not like '%دوس%' from tests.pushed where title = 'طيار قبل الأوردر'), 'and no offer in the words');

select * from finish();
rollback;
