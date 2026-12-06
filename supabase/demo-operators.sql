-- supabase/demo-operators.sql
-- 3 more demo operators, each with its OWN customers, bookings, chats and an inbox item.
-- Also gives Ghumo Treks its own customers (before, it shared some with Sky High).
-- Safe to run more than once (nothing is duplicated). `npm run reset` runs it automatically.
--
-- Logins (password for all: bookie123)
--   fly@birskyflyers.in       Bir Sky Flyers (Bir Billing)
--   surf@tidalwavesgoa.in     Tidal Waves Goa
--   dive@bluelagoonandaman.in Blue Lagoon Andaman

create or replace function pg_temp.sat() returns date language sql as $$
  select case
    when extract(isodow from current_date) = 7 then current_date - 1
    else current_date + (6 - extract(isodow from current_date)::int)
  end
$$;

-- ---------------------------------------------------------------------------
-- Operators
-- ---------------------------------------------------------------------------
insert into operators (id, company_name, brand, description, phone, email, city, address, status, guidelines_text, password_hash, created_at) values
  ('a0000000-0000-0000-0000-000000000004', 'Bir Sky Flyers', 'okghumo',
   'Paragliding from Billing, one of the world''s best take-off sites, plus camping in Rajgundha valley.',
   '919810000004', 'fly@birskyflyers.in', 'Bir', 'Chowgan, Bir, Kangra, Himachal Pradesh 176077', 'approved',
   'Meet at the Bir landing site office 45 minutes before your slot. Flights depend on wind; if the pilot cancels you get a free reschedule or a full refund. Video is ₹600 extra. Wear closed shoes and carry a jacket.',
   'scrypt$b00k1e5eed5a1t00$8891c39c2ec0b6c3135508fd5a237d6d8b7a826e4861bd4f91343b1172e7a7ed', now() - interval '120 days'),
  ('a0000000-0000-0000-0000-000000000005', 'Tidal Waves Goa', 'bucketlistt',
   'Surf school and water sports on the north Goa beaches.',
   '919810000005', 'surf@tidalwavesgoa.in', 'Goa', 'Arambol Beach Road, Arambol, Goa 403524', 'approved',
   'Report at the Arambol surf shack 20 minutes early. Boards, rash guards and life jackets included. No lessons in red-flag sea conditions; free reschedule if the lifeguard closes the beach.',
   'scrypt$b00k1e5eed5a1t00$8891c39c2ec0b6c3135508fd5a237d6d8b7a826e4861bd4f91343b1172e7a7ed', now() - interval '90 days'),
  ('a0000000-0000-0000-0000-000000000006', 'Blue Lagoon Andaman', 'bucketlistt',
   'PADI dive centre on Havelock (Swaraj Dweep) with sea walks at North Bay.',
   '919810000006', 'dive@bluelagoonandaman.in', 'Havelock', 'Beach No. 3, Swaraj Dweep, Andaman and Nicobar Islands 744211', 'approved',
   'Report at the Beach No. 3 dive shop 30 minutes early. No diving within 24 hours of a flight. Carry swimwear and a towel; underwater photos are ₹1,500 extra.',
   'scrypt$b00k1e5eed5a1t00$8891c39c2ec0b6c3135508fd5a237d6d8b7a826e4861bd4f91343b1172e7a7ed', now() - interval '60 days')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Activities + rules
-- ---------------------------------------------------------------------------
insert into activities (id, operator_id, name, type, location_name, lat, lng, price_per_person, duration_mins, slots_per_day, capacity_per_slot) values
  ('b0000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000004', 'Tandem Paragliding, Billing to Bir', 'paragliding', 'Billing, Bir', 32.0546, 76.7134, 2800, 30, '{"09:00","11:00","13:00"}', 10),
  ('b0000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000004', 'Rajgundha Valley Camping (1 night)', 'camping', 'Rajgundha, Bir', 32.1056, 76.7397, 2200, 1080, '{"15:00"}', 20),
  ('b0000000-0000-0000-0000-000000000010', 'a0000000-0000-0000-0000-000000000005', 'Surfing Lesson, Arambol (2 hrs)', 'other', 'Arambol Beach, Goa', 15.6869, 73.7046, 1800, 120, '{"07:00","09:00","16:00"}', 8),
  ('b0000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000005', 'Parasailing, Calangute', 'other', 'Calangute Beach, Goa', 15.5439, 73.7553, 1200, 20, '{"10:00","12:00","15:00"}', 12),
  ('b0000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000006', 'Scuba Dive, Havelock (2 dives)', 'scuba', 'Havelock, Andaman', 11.9761, 92.9876, 5500, 240, '{"08:00","11:00"}', 8),
  ('b0000000-0000-0000-0000-000000000013', 'a0000000-0000-0000-0000-000000000006', 'Sea Walk, North Bay', 'other', 'North Bay, Port Blair', 11.7059, 92.7537, 3500, 60, '{"09:00","11:00","13:00"}', 12)
on conflict do nothing;

insert into activity_rules (activity_id, min_age, max_age, max_weight_kg, min_group, max_group,
  cancel_free_hours, reschedule_free_hours, reschedule_fee, refund_percent_after_window, max_wind_kmh, max_rain_mm, extra_notes) values
  ('b0000000-0000-0000-0000-000000000008', 10, 65, 100, 1, 10, 24, 12, 300, 50, 25, 2, 'Flight is 15-25 minutes. Pilot has the final say on weather.'),
  ('b0000000-0000-0000-0000-000000000009', 5, null, null, 1, 20, 48, 24, 0, 25, 40, 25, 'Dinner, breakfast and bonfire included. 3 km walk to the campsite.'),
  ('b0000000-0000-0000-0000-000000000010', 8, 60, null, 1, 8, 24, 12, 0, 50, 35, 10, 'Beginners welcome. Must be comfortable in water.'),
  ('b0000000-0000-0000-0000-000000000011', 8, 65, 110, 1, 2, 12, 6, 0, 50, 30, 5, 'Solo or tandem. Not available on red-flag days.'),
  ('b0000000-0000-0000-0000-000000000012', 12, 60, null, 1, 8, 24, 24, 500, 50, 30, 10, 'No diving within 24 hours of a flight. Non-swimmers OK for the first dive.'),
  ('b0000000-0000-0000-0000-000000000013', 7, 70, null, 1, 12, 24, 12, 0, 50, 30, 10, 'No swimming needed. Helmet with air supply provided.')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Customers: each operator gets its own people (phones 91910000xxxx so they never clash)
-- ---------------------------------------------------------------------------
insert into customers (id, phone, name, language, preferences, created_at) values
  -- Ghumo Treks Manali (joins Sneha Iyer)
  ('c0000000-0000-0000-0000-000000000006', '919100000006', 'Kabir Khanna',  'en',       '{"operators":["a0000000-0000-0000-0000-000000000002"]}', now() - interval '12 days'),
  ('c0000000-0000-0000-0000-000000000007', '919100000007', 'Meera Joshi',   'hinglish', '{"operators":["a0000000-0000-0000-0000-000000000002"]}', now() - interval '5 days'),
  -- Bir Sky Flyers
  ('c0000000-0000-0000-0000-000000000011', '919100000011', 'Aditya Rao',    'en',       '{"operators":["a0000000-0000-0000-0000-000000000004"]}', now() - interval '9 days'),
  ('c0000000-0000-0000-0000-000000000012', '919100000012', 'Tanya Kapoor',  'hinglish', '{"operators":["a0000000-0000-0000-0000-000000000004"]}', now() - interval '6 days'),
  ('c0000000-0000-0000-0000-000000000013', '919100000013', 'Rohan Verma',   'hinglish', '{"operators":["a0000000-0000-0000-0000-000000000004"]}', now() - interval '3 days'),
  -- Tidal Waves Goa
  ('c0000000-0000-0000-0000-000000000014', '919100000014', 'Zoya Sheikh',   'en',       '{"operators":["a0000000-0000-0000-0000-000000000005"]}', now() - interval '8 days'),
  ('c0000000-0000-0000-0000-000000000015', '919100000015', 'Karan Malhotra','hinglish', '{"operators":["a0000000-0000-0000-0000-000000000005"]}', now() - interval '4 days'),
  ('c0000000-0000-0000-0000-000000000016', '919100000016', 'Ananya Das',    'en',       '{"operators":["a0000000-0000-0000-0000-000000000005"]}', now() - interval '2 days'),
  -- Blue Lagoon Andaman
  ('c0000000-0000-0000-0000-000000000017', '919100000017', 'Ishaan Gupta',  'en',       '{"operators":["a0000000-0000-0000-0000-000000000006"]}', now() - interval '15 days'),
  ('c0000000-0000-0000-0000-000000000018', '919100000018', 'Nisha Pillai',  'en',       '{"operators":["a0000000-0000-0000-0000-000000000006"]}', now() - interval '7 days'),
  ('c0000000-0000-0000-0000-000000000019', '919100000019', 'Dev Bhatia',    'hinglish', '{"operators":["a0000000-0000-0000-0000-000000000006"]}', now() - interval '3 days')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Ghumo Treks: move its bookings off the Sky High customers onto its own people
-- ---------------------------------------------------------------------------
update bookings set customer_id = 'c0000000-0000-0000-0000-000000000006'
  where activity_id = 'b0000000-0000-0000-0000-000000000006'
    and customer_id in ('c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000005');
update bookings set customer_id = 'c0000000-0000-0000-0000-000000000007'
  where activity_id = 'b0000000-0000-0000-0000-000000000004' and customer_id = 'c0000000-0000-0000-0000-000000000003';
update inbox_tasks set customer_id = 'c0000000-0000-0000-0000-000000000007',
       details = 'Forecast gusts of 34 km/h at 09:00 (limit 25 km/h). Customer Meera Joshi was sent the reschedule link.'
  where operator_id = 'a0000000-0000-0000-0000-000000000002' and type = 'weather' and customer_id = 'c0000000-0000-0000-0000-000000000003';
-- Sneha belongs to Ghumo: her old (cancelled) Sky High bungee goes to Arjun instead
update bookings set customer_id = 'c0000000-0000-0000-0000-000000000003'
  where activity_id = 'b0000000-0000-0000-0000-000000000002' and customer_id = 'c0000000-0000-0000-0000-000000000004';

-- ---------------------------------------------------------------------------
-- Bookings, chats and one inbox item per new operator (only added once)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from bookings where activity_id = 'b0000000-0000-0000-0000-000000000008') then
    return;
  end if;

  insert into bookings (customer_id, activity_id, date, slot, group_size, ages, total_amount, payment_status, status, created_at) values
    -- Bir Sky Flyers
    ('c0000000-0000-0000-0000-000000000011', 'b0000000-0000-0000-0000-000000000008', pg_temp.sat(),     '09:00', 2, '{26,25}',       5600,  'paid',    'confirmed', now() - interval '8 days'),
    ('c0000000-0000-0000-0000-000000000012', 'b0000000-0000-0000-0000-000000000008', pg_temp.sat() + 1, '11:00', 1, '{23}',          2800,  'partial', 'confirmed', now() - interval '5 days'),
    ('c0000000-0000-0000-0000-000000000013', 'b0000000-0000-0000-0000-000000000009', pg_temp.sat(),     '15:00', 6, '{21,22,21,23,22,21}', 13200, 'pending', 'confirmed', now() - interval '2 days'),
    ('c0000000-0000-0000-0000-000000000011', 'b0000000-0000-0000-0000-000000000009', current_date - 40, '15:00', 2, '{26,25}',       4400,  'paid',    'confirmed', now() - interval '45 days'),
    -- Tidal Waves Goa
    ('c0000000-0000-0000-0000-000000000014', 'b0000000-0000-0000-0000-000000000010', pg_temp.sat(),     '07:00', 2, '{27,28}',       3600,  'paid',    'confirmed', now() - interval '7 days'),
    ('c0000000-0000-0000-0000-000000000015', 'b0000000-0000-0000-0000-000000000011', pg_temp.sat() + 1, '12:00', 4, '{24,25,24,26}', 4800,  'pending', 'confirmed', now() - interval '3 days'),
    ('c0000000-0000-0000-0000-000000000016', 'b0000000-0000-0000-0000-000000000010', pg_temp.sat() + 1, '16:00', 1, '{22}',          1800,  'partial', 'confirmed', now() - interval '1 day'),
    -- Blue Lagoon Andaman
    ('c0000000-0000-0000-0000-000000000017', 'b0000000-0000-0000-0000-000000000012', pg_temp.sat(),     '08:00', 2, '{30,29}',       11000, 'paid',    'confirmed', now() - interval '14 days'),
    ('c0000000-0000-0000-0000-000000000018', 'b0000000-0000-0000-0000-000000000013', pg_temp.sat() + 1, '09:00', 3, '{34,33,8}',     10500, 'partial', 'confirmed', now() - interval '6 days'),
    ('c0000000-0000-0000-0000-000000000019', 'b0000000-0000-0000-0000-000000000012', pg_temp.sat() + 1, '11:00', 4, '{24,25,23,24}', 22000, 'pending', 'confirmed', now() - interval '2 days');

  insert into conversations (customer_id, role, content, created_at) values
    ('c0000000-0000-0000-0000-000000000013', 'user',      'Bhai 6 log hain, Rajgundha camping Saturday. Group rate kuch?', now() - interval '40 minutes'),
    ('c0000000-0000-0000-0000-000000000013', 'assistant', 'Squad of 6, nice! 🏕️ Group prices are the operator''s call, so I''ve asked Bir Sky Flyers. I''ll update you here soon.', now() - interval '39 minutes'),
    ('c0000000-0000-0000-0000-000000000012', 'user',      'Is the 11am flight on Sunday still on? Wind looks strong on the app', now() - interval '3 hours'),
    ('c0000000-0000-0000-0000-000000000012', 'assistant', 'Hi Tanya! Your 11:00 tandem flight on Sunday is confirmed. The pilot checks wind in the morning, and if it''s unsafe you get a free reschedule or a full refund 🙂', now() - interval '3 hours'),
    ('c0000000-0000-0000-0000-000000000015', 'user',      'Hey, 4 of us for parasailing Sunday 12. Can we pay at the beach?', now() - interval '50 minutes'),
    ('c0000000-0000-0000-0000-000000000015', 'assistant', 'Hi Karan! Your 4 parasailing seats for Sunday 12:00 are booked. Paying at the beach is up to the team, so I''ve asked Tidal Waves Goa. I''ll confirm here shortly.', now() - interval '49 minutes'),
    ('c0000000-0000-0000-0000-000000000014', 'user',      'Do we need to know swimming for the surf lesson?', now() - interval '1 day'),
    ('c0000000-0000-0000-0000-000000000014', 'assistant', 'You just need to be comfortable in water, Zoya. Boards, rash guards and life jackets are included 🏄', now() - interval '1 day'),
    ('c0000000-0000-0000-0000-000000000018', 'user',      'My son is 8, can he do the sea walk with us?', now() - interval '30 minutes'),
    ('c0000000-0000-0000-0000-000000000018', 'assistant', 'Yes! The North Bay sea walk is open from age 7 and no swimming is needed. Your 3 spots for Sunday 09:00 are confirmed 🐠', now() - interval '29 minutes'),
    ('c0000000-0000-0000-0000-000000000019', 'user',      'We land in Port Blair Sunday morning, can we still dive at 11?', now() - interval '15 minutes'),
    ('c0000000-0000-0000-0000-000000000019', 'assistant', 'Landing the same day is fine, Dev. Only flying out within 24 hours after diving is a problem. I''ve asked Blue Lagoon Andaman to double-check your ferry timing and they''ll reply here.', now() - interval '14 minutes');

  insert into inbox_tasks (operator_id, customer_id, booking_id, type, title, details, created_at)
  select 'a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000013', id, 'approval',
         '10% group discount for 6 people, Rajgundha camping',
         'Rohan Verma asks for a group rate for 6 people, Saturday 15:00 (₹13,200 total). Suggested: 10% off = ₹11,880.', now() - interval '39 minutes'
  from bookings where customer_id = 'c0000000-0000-0000-0000-000000000013' and activity_id = 'b0000000-0000-0000-0000-000000000009';

  insert into inbox_tasks (operator_id, customer_id, booking_id, type, title, details, created_at)
  select 'a0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000015', id, 'approval',
         'Pay at the beach for 4 people, parasailing',
         'Karan Malhotra wants to pay the ₹4,800 balance in cash at Calangute beach on Sunday 12:00.', now() - interval '49 minutes'
  from bookings where customer_id = 'c0000000-0000-0000-0000-000000000015';

  insert into inbox_tasks (operator_id, customer_id, booking_id, type, title, details, created_at)
  select 'a0000000-0000-0000-0000-000000000006', 'c0000000-0000-0000-0000-000000000019', id, 'flagged',
         'Same-day arrival before 11:00 dive',
         'Dev Bhatia lands in Port Blair on Sunday morning and wants the 11:00 Havelock dive. Check the ferry timing with him.', now() - interval '14 minutes'
  from bookings where customer_id = 'c0000000-0000-0000-0000-000000000019';

  insert into missed_calls (operator_id, customer_id, phone, created_at) values
    ('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000012', '919100000012', now() - interval '2 hours'),
    ('a0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000016', '919100000016', now() - interval '1 hour'),
    ('a0000000-0000-0000-0000-000000000006', 'c0000000-0000-0000-0000-000000000017', '919100000017', now() - interval '3 hours');
end $$;

notify pgrst, 'reload schema';
