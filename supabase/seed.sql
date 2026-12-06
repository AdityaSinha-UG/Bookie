-- supabase/seed.sql
-- Demo data for Bookie. Run AFTER schema.sql (or just: npm run reset).
-- Booking dates are relative to today, so the "weekend" is always this Saturday + Sunday.

-- Helper: this weekend's Saturday (today if it's Saturday, yesterday if it's Sunday).
create or replace function pg_temp.sat() returns date language sql as $$
  select case
    when extract(isodow from current_date) = 7 then current_date - 1
    else current_date + (6 - extract(isodow from current_date)::int)
  end
$$;

-- =============================================================================
-- >>> TEAM TEST PHONE NUMBERS — EDIT THESE <<<
-- Digits only, with country code, no "+" (e.g. 919876543210).
-- These must be phones you added as recipients in Meta's WhatsApp "API Setup".
-- Rahul is the "welcome back" returning customer, so put the demo phone there.
-- =============================================================================
insert into customers (id, phone, name, language, preferences, memory_summary, created_at) values
  ('c0000000-0000-0000-0000-000000000001', '919000000001', 'Rahul Sharma', 'hinglish',
   '{"favourite_activity": "rafting", "preferred_slot": "10:00", "usual_group_size": 4}',
   'Returning customer. Has done Ganga rafting (10:00 slot, Shivpuri) twice with 3 friends and bungee once. Prefers morning slots, chats in Hinglish, always asks about GoPro videos.',
   now() - interval '90 days'),
  ('c0000000-0000-0000-0000-000000000002', '919000000002', 'Priya Mehta',  'en',       '{}', null, now() - interval '10 days'),
  ('c0000000-0000-0000-0000-000000000003', '919000000003', 'Arjun Nair',   'en',       '{}', null, now() - interval '6 days'),
  ('c0000000-0000-0000-0000-000000000004', '919000000004', 'Sneha Iyer',   'hi',       '{}', null, now() - interval '4 days'),
  ('c0000000-0000-0000-0000-000000000005', '919000000005', 'Vikram Singh', 'hinglish', '{}', null, now() - interval '2 days');
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Operators: 2 approved, 1 pending (for the admin approval demo)
-- -----------------------------------------------------------------------------
-- Demo logins (password for all three: bookie123)
--   bookings@skyhighrishikesh.in  /  hello@ghumotreks.in  /  dive@coraldiversgoa.in (pending)
insert into operators (id, company_name, brand, description, phone, email, city, address, certificate_url, status, guidelines_text, password_hash, created_at) values
  ('a0000000-0000-0000-0000-000000000001', 'Sky High Rishikesh', 'bucketlistt',
   'Rishikesh''s favourite adventure crew since 2014: tandem skydiving, India''s highest bungee platform and Grade III-IV Ganga rafting.',
   '919810000001', 'bookings@skyhighrishikesh.in', 'Rishikesh', 'Badrinath Road, Tapovan, Rishikesh, Uttarakhand 249192',
   null, 'approved',
   'Report 30 minutes before your slot at the Tapovan base office. Carry a government photo ID. Wear sports shoes, no slippers. No alcohol 12 hours before any activity. Free GoPro video for skydiving; GoPro for rafting and bungee is ₹500 extra. Pick-up from Laxman Jhula is free for groups of 6+.',
   'scrypt$b00k1e5eed5a1t00$8891c39c2ec0b6c3135508fd5a237d6d8b7a826e4861bd4f91343b1172e7a7ed',
   now() - interval '200 days'),
  ('a0000000-0000-0000-0000-000000000002', 'Ghumo Treks Manali', 'okghumo',
   'Local Himachali guides for paragliding at Solang, day treks and riverside camping in the Kullu valley.',
   '919810000002', 'hello@ghumotreks.in', 'Manali', 'Solang Valley Road, Burwa, Manali, Himachal Pradesh 175103',
   null, 'approved',
   'Meet at the Solang Valley ropeway parking. Paragliding depends on wind; if the pilot calls it off for weather you get a free reschedule or full refund. Carry a warm jacket even in summer. Camping includes dinner, breakfast and a bonfire; tents are twin-sharing.',
   'scrypt$b00k1e5eed5a1t00$8891c39c2ec0b6c3135508fd5a237d6d8b7a826e4861bd4f91343b1172e7a7ed',
   now() - interval '150 days'),
  ('a0000000-0000-0000-0000-000000000003', 'Coral Divers Goa', 'bucketlistt',
   'PADI-certified dive centre offering Discover Scuba at Grande Island.',
   '919810000003', 'dive@coraldiversgoa.in', 'Goa', 'Sinquerim Beach Road, Candolim, Goa 403515',
   null, 'pending',
   'Non-swimmers welcome for Discover Scuba. No diving within 24 hours of a flight.',
   'scrypt$b00k1e5eed5a1t00$8891c39c2ec0b6c3135508fd5a237d6d8b7a826e4861bd4f91343b1172e7a7ed',
   now() - interval '1 hour');

-- -----------------------------------------------------------------------------
-- Activities (real coordinates, INR prices)
-- -----------------------------------------------------------------------------
insert into activities (id, operator_id, name, type, location_name, lat, lng, price_per_person, duration_mins, slots_per_day, capacity_per_slot) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   'Tandem Skydive (10,000 ft)', 'skydiving', 'Rishikesh Drop Zone', 30.0869, 78.2676, 34999, 180, '{"07:00","10:00","13:00"}', 4),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001',
   'Bungee Jump (83 m)', 'bungee', 'Mohan Chatti, Rishikesh', 30.0335, 78.3666, 3700, 45, '{"08:00","10:00","12:00","15:00"}', 20),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001',
   'Ganga River Rafting (Shivpuri, 16 km)', 'rafting', 'Shivpuri, Rishikesh', 30.1336, 78.3943, 1500, 180, '{"07:00","10:00","14:00"}', 24),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002',
   'Solang Valley Paragliding', 'paragliding', 'Solang Valley, Manali', 32.3166, 77.1550, 3500, 30, '{"09:00","11:00","13:00","15:00"}', 8),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000002',
   'Jogini Waterfall Day Trek', 'trekking', 'Vashisht, Manali', 32.2547, 77.1886, 1200, 300, '{"08:00"}', 15),
  ('b0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000002',
   'Riverside Camping, Solang (1 night)', 'camping', 'Solang Valley, Manali', 32.3141, 77.1602, 2800, 1080, '{"16:00"}', 30),
  ('b0000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000003',
   'Discover Scuba, Grande Island', 'scuba', 'Grande Island, Goa', 15.3600, 73.7700, 4500, 240, '{"08:00","11:00"}', 10);

-- -----------------------------------------------------------------------------
-- Rules (enforced by code). Null = no limit.
-- -----------------------------------------------------------------------------
insert into activity_rules (activity_id, min_age, max_age, max_weight_kg, min_group, max_group,
  cancel_free_hours, reschedule_free_hours, reschedule_fee, refund_percent_after_window, max_wind_kmh, max_rain_mm, extra_notes) values
  ('b0000000-0000-0000-0000-000000000001', 18, 60, 100, 1, 6,  72, 48, 2000, 50, 20, 1,
   'Govt photo ID mandatory. Weight is checked at the drop zone; jumpers over 100 kg cannot fly. Free GoPro video included.'),
  ('b0000000-0000-0000-0000-000000000002', 12, 55, 110, 1, 20, 24, 24, 500,  50, 40, 10,
   'Minimum weight 40 kg. Under-18s need a parent''s signature on the waiver.'),
  ('b0000000-0000-0000-0000-000000000003', 14, 65, 120, 2, 24, 24, 12, 200,  50, 45, 15,
   'Life jackets and helmets provided. Cliff jumping included when the river is calm. Groups of 10+ get one raft to themselves.'),
  ('b0000000-0000-0000-0000-000000000004', 10, 65, 95,  1, 8,  24, 12, 300,  0,  25, 2,
   'Flights are 10-15 minutes in the air. Pilot has final say on weather.'),
  ('b0000000-0000-0000-0000-000000000005', 8,  65, null, 2, 15, 24, 12, 0,    50, 50, 20,
   'Moderate trek, about 6 km round trip. Guide and packed lunch included.'),
  ('b0000000-0000-0000-0000-000000000006', 5,  null, null, 1, 30, 48, 24, 0,  25, 40, 25,
   'Dinner, breakfast and bonfire included. Twin-sharing tents. Sleeping bags provided.'),
  ('b0000000-0000-0000-0000-000000000007', 10, 60, null, 1, 10, 24, 24, 500,  50, 30, 10,
   'No diving within 24 hours of a flight.');

-- -----------------------------------------------------------------------------
-- Bookings: Rahul's past trips + 12 bookings this Saturday and Sunday.
-- Some have fixed link tokens so demo links are predictable: /b/<token>
-- -----------------------------------------------------------------------------
insert into bookings (customer_id, activity_id, date, slot, group_size, ages, total_amount, payment_status, status, link_token, created_at) values
  -- Rahul's history (past)
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000003', current_date - 63, '10:00', 4, '{27,26,28,27}', 6000, 'paid', 'confirmed', 'rahul-raft-1', now() - interval '70 days'),
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', current_date - 63, '15:00', 1, '{27}',          3700, 'paid', 'confirmed', 'rahul-bungee', now() - interval '70 days'),
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000003', current_date - 21, '10:00', 4, '{27,26,28,27}', 6000, 'paid', 'confirmed', 'rahul-raft-2', now() - interval '28 days'),

  -- Saturday
  ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000003', pg_temp.sat(),     '10:00', 2,  '{29,31}',                   3000,   'paid',    'confirmed', 'priya-raft',   now() - interval '5 days'),
  ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', pg_temp.sat(),     '07:00', 1,  '{24}',                      34999,  'paid',    'confirmed', 'arjun-sky',    now() - interval '6 days'),
  ('c0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000004', pg_temp.sat(),     '11:00', 2,  '{26,27}',                   7000,   'partial', 'confirmed', 'sneha-para',   now() - interval '4 days'),
  ('c0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000002', pg_temp.sat(),     '12:00', 3,  '{22,23,22}',                11100,  'pending', 'confirmed', default,        now() - interval '2 days'),
  ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000003', pg_temp.sat(),     '14:00', 6,  '{24,25,24,23,26,25}',       9000,   'partial', 'confirmed', default,        now() - interval '3 days'),
  ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000006', pg_temp.sat(),     '16:00', 2,  '{29,31}',                   5600,   'paid',    'confirmed', default,        now() - interval '8 days'),

  -- Sunday
  ('c0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000003', pg_temp.sat() + 1, '07:00', 12, '{21,22,22,23,21,24,22,23,22,21,25,22}', 18000, 'pending', 'confirmed', 'vikram-group', now() - interval '1 day'),
  ('c0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000005', pg_temp.sat() + 1, '08:00', 2,  '{26,27}',                   2400,   'paid',    'confirmed', default,        now() - interval '4 days'),
  ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000004', pg_temp.sat() + 1, '09:00', 1,  '{24}',                      3500,   'paid',    'rescheduled', default,      now() - interval '3 days'),
  ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', pg_temp.sat() + 1, '10:00', 1,  '{29}',                      34999,  'partial', 'confirmed', 'priya-sky',    now() - interval '7 days'),
  ('c0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000006', pg_temp.sat() + 1, '16:00', 4,  '{22,23,22,24}',             11200,  'pending', 'confirmed', default,        now() - interval '1 day'),
  ('c0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002', pg_temp.sat() + 1, '10:00', 1,  '{26}',                      3700,   'refunded','cancelled', default,        now() - interval '9 days');

-- A few missed calls Bookie already handled this morning (dashboard stat).
insert into missed_calls (operator_id, customer_id, phone, created_at) values
  ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', '919000000002', now() - interval '3 hours'),
  ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', '919000000003', now() - interval '2 hours'),
  ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000005', '919000000005', now() - interval '90 minutes'),
  ('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', '919000000004', now() - interval '1 hour');

-- -----------------------------------------------------------------------------
-- Inbox starter items so the dashboard isn't empty before the bot runs.
-- -----------------------------------------------------------------------------
-- 1) Discount approval: Vikram's group of 12
insert into conversations (customer_id, role, content, created_at) values
  ('c0000000-0000-0000-0000-000000000005', 'user',      'Bhai hum 12 log hain Sunday 7am rafting ke liye. Group discount milega kya?', now() - interval '25 minutes'),
  ('c0000000-0000-0000-0000-000000000005', 'assistant', 'Great group! 🙌 Discounts are the operator''s call, so I''ve asked Sky High Rishikesh. I''ll update you here shortly.', now() - interval '24 minutes');
insert into inbox_tasks (operator_id, customer_id, booking_id, type, title, details, created_at)
select 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000005', id, 'approval',
       '10% group discount for 12 people',
       'Vikram Singh asks for a group discount on Ganga Rafting, Sunday 07:00, 12 people (₹18,000 total). Suggested: 10% off = ₹16,200.',
       now() - interval '24 minutes'
from bookings where link_token = 'vikram-group';

-- 2) Flagged chat: an unhappy customer (Bookie handed over, so mode = human)
insert into conversations (customer_id, role, content, created_at) values
  ('c0000000-0000-0000-0000-000000000004', 'user',      'Mera paragliding slot 11 baje ka hai but your Manali office phone nobody is picking since morning. Very bad experience!!', now() - interval '12 minutes'),
  ('c0000000-0000-0000-0000-000000000004', 'assistant', 'I''m really sorry about that, Sneha 🙏 Your 11:00 Solang paragliding booking for 2 is confirmed. I''m connecting you to the operator now, they''ll reply right here.', now() - interval '11 minutes'),
  ('c0000000-0000-0000-0000-000000000004', 'user',      'And I paid only half, can I pay rest at the spot?', now() - interval '9 minutes');
insert into chat_state (customer_id, mode) values ('c0000000-0000-0000-0000-000000000004', 'human');
insert into inbox_tasks (operator_id, customer_id, booking_id, type, title, details, created_at)
select 'a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', id, 'flagged',
       'Upset customer: calls not answered',
       'Sneha Iyer is unhappy nobody picked up the Manali office phone. Also asks if the remaining balance can be paid at the spot.',
       now() - interval '11 minutes'
from bookings where link_token = 'sneha-para';

-- 3) Weather alert: wind at Solang above the paragliding limit
insert into inbox_tasks (operator_id, customer_id, booking_id, type, title, details, created_at)
select 'a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000003', id, 'weather',
       'High wind forecast: Solang paragliding, Sunday 09:00',
       'Forecast gusts of 34 km/h at 09:00 (limit 25 km/h). Customer Arjun Nair was sent the reschedule link.',
       now() - interval '5 minutes'
from bookings b where b.customer_id = 'c0000000-0000-0000-0000-000000000003'
  and b.activity_id = 'b0000000-0000-0000-0000-000000000004';
