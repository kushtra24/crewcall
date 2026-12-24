-- Company address and billing address as separate, structured fields, so the coming Kunden page can
-- filter by city and sort by any part. The billing address is only stored when it differs.
alter table clients
  drop column billing_address,
  add column company_street text,
  add column company_zip text check (company_zip ~ '^[0-9]{4,5}$'),
  add column company_city text,
  add column billing_same_as_company boolean not null default true,
  add column billing_street text,
  add column billing_zip text check (billing_zip ~ '^[0-9]{4,5}$'),
  add column billing_city text,
  add constraint clients_billing_address_check
    check (billing_same_as_company or (billing_street is not null and billing_zip is not null and billing_city is not null));

create index clients_company_city_idx on clients (company_city);

-- Existing clients: take the company address from their first location ("Straße Nr., PLZ Ort").
update clients c set company_street = x.m[1], company_zip = x.m[2], company_city = x.m[3]
from (
  select distinct on (cv.client_id) cv.client_id, regexp_match(v.address, '^(.+),\s*([0-9]{4,5})\s+(.+)$') as m
  from client_venues cv join venues v on v.id = cv.venue_id
  order by cv.client_id, v.id
) x
where x.client_id = c.id and x.m is not null and c.company_street is null;
