-- Einkaufsliste: „Briefkasten“ für Alexa (und später andere Sprachgeräte)
-- Einmal im Supabase SQL Editor ausführen (New query → einfügen → Run).
-- Setzt supabase.sql voraus.
--
-- Jede Familie bekommt einen geheimen Sprach-Schlüssel (voice_token). Wer ihn kennt,
-- darf Artikel auf die erste Liste der Familie setzen und die Liste vorlesen – sonst nichts.

-- ---------- geheimer Schlüssel pro Familie ----------
alter table public.households
  add column voice_token text unique
  default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''));

-- ---------- Grundform wie in der App: Tomate = Tomaten, Apfel = Äpfel, Ei = Eier ----------
create function public.item_key(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare s text; w text; pre text; e text;
begin
  s := lower(trim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')));
  s := replace(translate(s, 'äöü', 'aou'), 'ß', 'ss');
  w := regexp_replace(s, '^.* ', '');
  pre := left(s, length(s) - length(w));
  if w = 'ei' then w := 'eier';
  else
    foreach e in array array['en', 'er', 'e', 'n', 's'] loop
      if right(w, length(e)) = e and length(w) - length(e) >= 4 then
        w := left(w, length(w) - length(e)); exit;
      end if;
    end loop;
  end if;
  return pre || w;
end $$;

-- ---------- Artikel einwerfen ----------
-- p_items: [{"name": "Milch", "qty": "2×"}, {"name": "Brot", "qty": ""}]
-- Neue Artikel bekommen die Kategorie 'auto'; die App sortiert sie beim nächsten Abgleich ein.
create function public.voice_add(p_token text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  h uuid; l uuid; lname text; it jsonb; nm text; q text; ex public.items;
  added int := 0; merged int := 0; names text[] := '{}';
begin
  if p_token is null or length(p_token) < 32 then raise exception 'unbekannter Schlüssel'; end if;
  select id into h from public.households where voice_token = p_token;
  if h is null then raise exception 'unbekannter Schlüssel'; end if;

  select id, name into l, lname from public.lists where household_id = h order by created_at limit 1;
  if l is null then
    insert into public.lists (household_id, name) values (h, 'Wocheneinkauf') returning id, name into l, lname;
  end if;

  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    nm := left(trim(coalesce(it->>'name', '')), 80);
    q  := left(trim(coalesce(it->>'qty', '')), 20);
    if length(nm) < 2 then continue; end if;

    select * into ex from public.items
      where list_id = l and not done and public.item_key(name) = public.item_key(nm) limit 1;
    if found then
      -- steht schon drauf: Stückzahlen addieren wie in der App, sonst neue Menge übernehmen
      if q <> '' then
        if q ~ '^\d+×$' and (ex.qty = '' or ex.qty ~ '^\d+×$') then
          update public.items set qty = (coalesce(nullif(split_part(ex.qty, '×', 1), '')::int, 1) + split_part(q, '×', 1)::int) || '×'
            where id = ex.id;
        else
          update public.items set qty = q where id = ex.id;
        end if;
      end if;
      merged := merged + 1;
    else
      select * into ex from public.items
        where list_id = l and done and public.item_key(name) = public.item_key(nm) limit 1;
      if found then
        -- war abgehakt: wieder drauf
        update public.items set done = false, done_at = null, qty = case when q <> '' then q else ex.qty end where id = ex.id;
      else
        insert into public.items (list_id, household_id, name, qty, cat) values (l, h, nm, q, 'auto');
      end if;
      added := added + 1;
    end if;
    names := names || (case when q <> '' then q || ' ' || nm else nm end);
  end loop;

  return jsonb_build_object('list', lname, 'added', added, 'merged', merged, 'items', to_jsonb(names));
end $$;

-- ---------- Liste vorlesen ----------
create function public.voice_list(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h uuid; l uuid; lname text;
begin
  if p_token is null or length(p_token) < 32 then raise exception 'unbekannter Schlüssel'; end if;
  select id into h from public.households where voice_token = p_token;
  if h is null then raise exception 'unbekannter Schlüssel'; end if;
  select id, name into l, lname from public.lists where household_id = h order by created_at limit 1;
  return jsonb_build_object('list', lname, 'items', coalesce((
    select jsonb_agg(case when qty <> '' then qty || ' ' || name else name end order by created_at)
    from public.items where list_id = l and not done), '[]'::jsonb));
end $$;

revoke execute on function public.voice_add(text, jsonb) from public;
revoke execute on function public.voice_list(text)       from public;
grant  execute on function public.voice_add(text, jsonb) to anon, authenticated;
grant  execute on function public.voice_list(text)       to anon, authenticated;
grant  execute on function public.item_key(text)         to anon, authenticated;
