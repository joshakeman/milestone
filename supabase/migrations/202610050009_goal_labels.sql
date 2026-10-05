-- Built-in daily goals can be renamed (and, as before, re-targeted or turned
-- off) from a given date, like custom goals.
alter table public.daily_order_versions
  add column label text check (label is null or length(label) between 1 and 80);
