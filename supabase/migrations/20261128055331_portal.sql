create schema if not exists maktab_private;
revoke all on schema maktab_private from public;
grant usage on schema maktab_private to authenticated;
create table public.maktab_accounts (
 id uuid primary key references auth.users on delete cascade,
 login text not null unique check(login ~ '^[a-z0-9][a-z0-9_.-]{2,47}$'),
 role text not null default 'viewer' check(role in ('admin','viewer')),
 active boolean not null default true, must_change boolean not null default true,
 valid_after timestamptz not null default '-infinity'
);
create table public.maktab_schools(id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 180), archived boolean not null default false);
create table public.maktab_years(id uuid primary key default gen_random_uuid(), name text unique not null check(name ~ '^[0-9]{4}/[0-9]{4}$' and right(name,4)::int=left(name,4)::int+1), archived boolean not null default false);
create table public.maktab_classes(id uuid primary key default gen_random_uuid(), school_id uuid references public.maktab_schools not null, year_id uuid references public.maktab_years not null, name text not null check(name ~ '^([1-9]|1[01])-[A-Z]$'), archived boolean not null default false, unique(school_id,year_id,name));
create table public.maktab_students(id uuid primary key default gen_random_uuid(), class_id uuid references public.maktab_classes not null, name text not null check(length(trim(name)) between 1 and 180), archived boolean not null default false);
create table public.maktab_profiles(id uuid primary key references public.maktab_students, full_name text not null check(length(trim(full_name)) between 1 and 220), birthday date, note text not null default '' check(length(note)<=4000));
create table public.maktab_achievements(id uuid primary key default gen_random_uuid(), student_id uuid not null references public.maktab_students, name text not null check(length(trim(name)) between 1 and 200), category text not null check(category in ('Fan olimpiadasi','Sport','San’at','Boshqa')), level text not null check(level in ('Maktab','Tuman','Viloyat','Respublika','Xalqaro')), result text not null check(length(trim(result)) between 1 and 160), day date not null, description text not null default '' check(length(description)<=3000), published boolean not null default false);
create table public.maktab_certificates(id uuid primary key references public.maktab_achievements, path text unique not null, visible boolean not null default false);
create table public.maktab_permissions(id uuid primary key default gen_random_uuid(), user_id uuid not null references public.maktab_accounts on delete cascade, school_id uuid references public.maktab_schools, class_id uuid references public.maktab_classes, check(num_nonnulls(school_id,class_id)=1), unique(user_id,school_id), unique(user_id,class_id));
create table public.maktab_audit(id uuid primary key default gen_random_uuid(), at timestamptz not null default clock_timestamp(), actor uuid, who text not null, entity text not null, target uuid not null, action text not null);
create index maktab_classes_year on public.maktab_classes(year_id);
create index maktab_students_list on public.maktab_students(class_id,name,id);
create index maktab_achievements_list on public.maktab_achievements(student_id,day desc);
create index maktab_audit_time on public.maktab_audit(at desc);
create index maktab_permissions_class on public.maktab_permissions(class_id);
create index maktab_permissions_school on public.maktab_permissions(school_id);

-- Reload live account state on each statement. A reset also expires older Auth sessions.
create function maktab_private.session_ok(a public.maktab_accounts) returns boolean language sql stable security definer set search_path='' as $$
 select a.active and (a.valid_after='-infinity' or exists(select 1 from auth.sessions s where s.id=nullif(auth.jwt()->>'session_id','')::uuid and s.user_id=a.id and s.created_at>=a.valid_after))
$$;
create function maktab_private.ready(want_admin boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.maktab_accounts a where a.id=auth.uid() and maktab_private.session_ok(a) and not a.must_change and (not want_admin or a.role='admin'))
$$;
create function maktab_private.class_ok(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select maktab_private.ready() and exists(select from public.maktab_classes c join public.maktab_schools s on s.id=c.school_id join public.maktab_years y on y.id=c.year_id join public.maktab_permissions p on (p.class_id=c.id or p.school_id=c.school_id) where c.id=cid and p.user_id=auth.uid() and not(c.archived or s.archived or y.archived))
$$;
revoke all on all functions in schema maktab_private from public;
grant execute on function maktab_private.session_ok(public.maktab_accounts),maktab_private.ready(boolean),maktab_private.class_ok(uuid) to authenticated;
do $$ declare t text; begin
 foreach t in array array['accounts','schools','years','classes','students','profiles','achievements','permissions','certificates','audit'] loop
  execute format('alter table public.maktab_%I enable row level security',t);
  execute format('revoke all on public.maktab_%I from anon,authenticated,public',t);
  execute format('grant select on public.maktab_%I to authenticated',t);
  execute format('grant all on public.maktab_%I to service_role',t);
  execute format('create policy admin_read on public.maktab_%I for select to authenticated using ((select maktab_private.ready(true)))',t);
 end loop;
 foreach t in array array['schools','years','classes','students','profiles','achievements','permissions','certificates'] loop
  execute format('grant insert,update on public.maktab_%I to authenticated',t);
  execute format('create policy admin_insert on public.maktab_%I for insert to authenticated with check ((select maktab_private.ready(true)))',t);
  execute format('create policy admin_update on public.maktab_%I for update to authenticated using ((select maktab_private.ready(true))) with check ((select maktab_private.ready(true)))',t);
 end loop;
end $$;
grant update(active) on public.maktab_accounts to authenticated;
create policy account_toggle on public.maktab_accounts for update to authenticated using ((select maktab_private.ready(true)) and role='viewer') with check ((select maktab_private.ready(true)) and role='viewer');
grant delete on public.maktab_permissions to authenticated;
create policy revoke_permission on public.maktab_permissions for delete to authenticated using ((select maktab_private.ready(true)));
create policy self on public.maktab_accounts for select to authenticated using(id=auth.uid() and maktab_private.session_ok(maktab_accounts));
create policy own_permissions on public.maktab_permissions for select to authenticated using(user_id=auth.uid() and (select maktab_private.ready()));
create policy class_read on public.maktab_classes for select to authenticated using(maktab_private.class_ok(id));
create policy school_read on public.maktab_schools for select to authenticated using(not archived and (select maktab_private.ready()) and (exists(select from public.maktab_permissions p where p.school_id=maktab_schools.id and p.user_id=auth.uid()) or exists(select from public.maktab_classes c where c.school_id=maktab_schools.id)));
create policy year_read on public.maktab_years for select to authenticated using(not archived and exists(select from public.maktab_classes c where c.year_id=maktab_years.id));
create policy student_read on public.maktab_students for select to authenticated using(not archived and maktab_private.class_ok(class_id));
create policy achievement_read on public.maktab_achievements for select to authenticated using(published and exists(select from public.maktab_students s where s.id=maktab_achievements.student_id));
create policy certificate_read on public.maktab_certificates for select to authenticated using(visible and exists(select from public.maktab_achievements a where a.id=maktab_certificates.id));

create function maktab_private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare rid uuid; actor_id uuid; label text;
begin
 rid:=case when tg_op='DELETE' then old.id else new.id end;
 actor_id:=coalesce(auth.uid(),nullif(current_setting('portal.actor',true),'')::uuid);
 select login into label from public.maktab_accounts where id=actor_id;
 insert into public.maktab_audit(actor,who,entity,target,action) values(actor_id,coalesce(label,'Tizim'),substr(tg_table_name,8),rid,tg_op);
 return null;
end $$;
do $$ declare t text; begin
 foreach t in array array['accounts','schools','years','classes','students','profiles','achievements','permissions','certificates'] loop
 execute format('create trigger audit_row after insert or update or delete on public.maktab_%I for each row execute function maktab_private.audit_change()',t);
 end loop;
end $$;

-- Only Auth admin metadata can provision an account. Unassigned Auth users get no portal rows.
create function maktab_private.sync_auth() returns trigger language plpgsql security definer set search_path='' as $$
declare m jsonb:=new.raw_app_meta_data;
begin
 if new.email not like '%@login.maktab.invalid' or new.email is null then return new; end if;
 if m->>'portal_role' in ('admin','viewer') and not exists(select from public.maktab_accounts where id=new.id) then
  perform set_config('portal.actor',coalesce(m->>'portal_actor',''),true);
  insert into public.maktab_accounts(id,login,role) values(new.id,m->>'portal_login',m->>'portal_role');
 elsif tg_op='UPDATE' then
  if (m->>'portal_reset') is distinct from (old.raw_app_meta_data->>'portal_reset') then
   perform set_config('portal.actor',coalesce(m->>'portal_actor',''),true);
   update public.maktab_accounts set must_change=true,valid_after=clock_timestamp() where id=new.id;
  elsif new.encrypted_password is distinct from old.encrypted_password then
   perform set_config('portal.actor',new.id::text,true);
   update public.maktab_accounts set must_change=false where id=new.id;
  end if;
 end if;
 return new;
end $$;
create trigger maktab_portal_auth after insert or update on auth.users for each row execute function maktab_private.sync_auth();

-- One transaction for public identity, private profile and transfers.
create function public.maktab_save_student(record_id uuid, classroom uuid, display_name text, legal_name text, birth date, notes text) returns uuid language plpgsql security invoker set search_path='' as $$
declare rid uuid;
begin
 if not maktab_private.ready(true) then raise insufficient_privilege; end if;
 if record_id is null then
 insert into public.maktab_students(class_id,name) values(classroom,display_name) returning id into strict rid;
 else
 update public.maktab_students set class_id=classroom,name=display_name where id=record_id returning id into strict rid;
 end if;
 insert into public.maktab_profiles(id,full_name,birthday,note) values(rid,legal_name,birth,notes) on conflict(id) do update set full_name=excluded.full_name,birthday=excluded.birthday,note=excluded.note;
 return rid;
end $$;
revoke all on function public.maktab_save_student(uuid,uuid,text,text,date,text) from public,anon;
grant execute on function public.maktab_save_student(uuid,uuid,text,text,date,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('maktab-sertifikatlar','maktab-sertifikatlar',false,3145728,array['application/pdf','image/jpeg','image/png','image/webp']);
create policy maktab_portal_file_read on storage.objects for select to authenticated using(bucket_id='maktab-sertifikatlar' and exists(select from public.maktab_certificates c where c.path=name));
-- Uploads go through server-side signature and size validation, with fresh admin checks.

create table maktab_private.login_windows(key text primary key, since timestamptz not null, hits integer not null);
create function public.maktab_login_slot(bucket text, maximum integer) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer; begin
 delete from maktab_private.login_windows where since < now()-interval '1 day';
 insert into maktab_private.login_windows as w values(bucket,now(),1) on conflict(key) do update
 set hits=case when w.since<now()-interval '10 minutes' then 1 else w.hits+1 end,
 since=case when w.since<now()-interval '10 minutes' then now() else w.since end returning hits into n;
 return n<=maximum;
end $$;
revoke all on function public.maktab_login_slot(text,integer) from public,anon,authenticated;
grant execute on function public.maktab_login_slot(text,integer) to service_role;

create function public.maktab_save_achievement(record_id uuid, pupil uuid, title text, kind text, tier text, outcome text, event_date date, details text, live boolean, object_path text, share_file boolean) returns uuid language plpgsql security invoker set search_path='' as $$
declare rid uuid;
begin
 if not maktab_private.ready(true) then raise insufficient_privilege; end if;
 if record_id is null then
 insert into public.maktab_achievements(student_id,name,category,level,result,day,description,published) values(pupil,title,kind,tier,outcome,event_date,details,live) returning id into strict rid;
 else
 update public.maktab_achievements set student_id=pupil,name=title,category=kind,level=tier,result=outcome,day=event_date,description=details,published=live where id=record_id returning id into strict rid;
 end if;
 if object_path is not null then
 insert into public.maktab_certificates(id,path,visible) values(rid,object_path,share_file) on conflict(id) do update set path=excluded.path,visible=excluded.visible;
 else
 update public.maktab_certificates set visible=share_file where id=rid;
 end if;
 return rid;
end $$;
revoke all on function public.maktab_save_achievement(uuid,uuid,text,text,text,text,date,text,boolean,text,boolean) from public,anon;
grant execute on function public.maktab_save_achievement(uuid,uuid,text,text,text,text,date,text,boolean,text,boolean) to authenticated;

-- GoTrue can write its trusted app metadata after inserting the user, within the same transaction.
create function maktab_private.require_invite() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email like '%@login.maktab.invalid' and exists(select from auth.users u where u.id=new.id) and not exists(select from public.maktab_accounts a where a.id=new.id) then
   raise exception 'Sizga hali kirish huquqi berilmagan';
 end if;
 return null;
end $$;
create constraint trigger maktab_portal_invitation after insert on auth.users deferrable initially deferred for each row execute function maktab_private.require_invite();
revoke all on function maktab_private.require_invite(),maktab_private.sync_auth(),maktab_private.audit_change() from public;

create table maktab_private.bridge_keys(fingerprint text primary key check(fingerprint ~ '^[a-f0-9]{64}$'));
create table maktab_private.admin_invites(login text primary key, expires_at timestamptz not null);
create function public.maktab_bridge_ok(fingerprint text) returns boolean language sql security definer stable set search_path='' as $$
 select exists(select from maktab_private.bridge_keys k where k.fingerprint=$1)
$$;
create function public.maktab_consume_admin_invite(wanted text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from maktab_private.admin_invites where login=wanted and expires_at>now();
 return found;
end $$;
revoke all on function public.maktab_bridge_ok(text),public.maktab_consume_admin_invite(text) from public,anon,authenticated;
grant execute on function public.maktab_bridge_ok(text),public.maktab_consume_admin_invite(text) to service_role;
